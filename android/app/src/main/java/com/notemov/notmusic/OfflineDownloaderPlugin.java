package com.notemov.notmusic;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Downloads audio straight to app storage on the native side.
 *
 * The old path fetched the audio in JS through CapacitorHttp, which hands binary
 * bodies back as text, so the saved blob was corrupt (or the request silently
 * failed) while the UI still said "downloaded". Here the bytes go directly to a
 * file, the file is checked, and only then is success reported.
 */
@CapacitorPlugin(name = "OfflineDownloader")
public class OfflineDownloaderPlugin extends Plugin {

    private static final long CHUNK_SIZE = 4L * 1024 * 1024; // small ranges avoid googlevideo throttling
    private static final long MIN_VALID_BYTES = 100L * 1024;
    private static final int MAX_RETRIES = 3;

    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    private File offlineDir() {
        File dir = new File(getContext().getFilesDir(), "offline");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private static String safeName(String raw) {
        String s = raw == null ? "" : raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (s.length() > 120) s = s.substring(0, 120);
        return s.isEmpty() ? "track" : s;
    }

    private static String extensionFor(String mime) {
        if (mime != null && mime.contains("webm")) return "webm";
        if (mime != null && mime.contains("mpeg")) return "mp3";
        return "m4a";
    }

    @PluginMethod
    public void download(PluginCall call) {
        final String url = call.getString("url");
        final String id = call.getString("id");
        if (url == null || id == null) {
            call.reject("url and id are required");
            return;
        }
        final String displayName = safeName(call.getString("displayName", id));
        final boolean exportPublic = call.getBoolean("exportPublic", true);
        final JSObject headers = call.getObject("headers", new JSObject());

        executor.execute(() -> {
            File tmp = new File(offlineDir(), safeName(id) + ".part");
            try {
                String mime = downloadToFile(url, headers, tmp);
                long size = tmp.length();
                if (size < MIN_VALID_BYTES) {
                    tmp.delete();
                    call.reject("Downloaded file is too small (" + size + " bytes)");
                    return;
                }
                File out = new File(offlineDir(), safeName(id) + "." + extensionFor(mime));
                if (out.exists()) out.delete();
                if (!tmp.renameTo(out)) {
                    tmp.delete();
                    call.reject("Could not finalize file");
                    return;
                }

                JSObject result = new JSObject();
                result.put("path", out.getAbsolutePath());
                result.put("size", out.length());
                result.put("mimeType", mime);

                if (exportPublic) {
                    try {
                        String publicUri = exportToMusic(out, displayName + "." + extensionFor(mime), mime);
                        if (publicUri != null) result.put("publicUri", publicUri);
                    } catch (Exception ignored) {
                        // Public copy is a bonus; the in-app download already succeeded.
                    }
                }
                call.resolve(result);
            } catch (Exception e) {
                tmp.delete();
                call.reject("Download failed: " + e.getMessage());
            }
        });
    }

    private HttpURLConnection open(String url, JSObject headers, String range) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        Iterator<String> keys = headers.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            String v = headers.optString(k, null);
            if (v != null) conn.setRequestProperty(k, v);
        }
        if (range != null) conn.setRequestProperty("Range", range);
        return conn;
    }

    /** Downloads in byte ranges; falls back to a single stream if the server ignores Range. */
    private String downloadToFile(String url, JSObject headers, File dest) throws IOException {
        String mime = null;
        long total = -1;
        long written = 0;

        try (OutputStream os = new FileOutputStream(dest, false)) {
            while (total < 0 || written < total) {
                long end = written + CHUNK_SIZE - 1;
                if (total > 0 && end >= total) end = total - 1;
                String range = "bytes=" + written + "-" + end;

                IOException last = null;
                boolean done = false;
                for (int attempt = 0; attempt < MAX_RETRIES && !done; attempt++) {
                    HttpURLConnection conn = null;
                    try {
                        conn = open(url, headers, range);
                        int code = conn.getResponseCode();
                        if (mime == null) mime = conn.getContentType();

                        if (code == 206) {
                            if (total < 0) total = parseTotal(conn.getHeaderField("Content-Range"));
                            long got = copy(conn.getInputStream(), os);
                            if (got <= 0) throw new IOException("Empty range response");
                            written += got;
                            done = true;
                        } else if (code == 200) {
                            // Server sent the whole body; restart file from zero.
                            if (written > 0) throw new IOException("Server dropped range support mid-download");
                            written = copy(conn.getInputStream(), os);
                            total = written;
                            done = true;
                        } else if (code == 416 && total > 0 && written >= total) {
                            done = true;
                        } else {
                            throw new IOException("HTTP " + code);
                        }
                    } catch (IOException e) {
                        last = e;
                    } finally {
                        if (conn != null) conn.disconnect();
                    }
                }
                if (!done) throw last != null ? last : new IOException("Download failed");
                if (total < 0) total = written; // no Content-Range: assume finished
            }
            os.flush();
        }

        if (mime != null && !mime.startsWith("audio/") && !mime.startsWith("video/")
                && !mime.startsWith("application/octet-stream")) {
            throw new IOException("Unexpected content type: " + mime);
        }
        return mime == null ? "audio/mp4" : mime.split(";")[0].trim();
    }

    private static long parseTotal(String contentRange) {
        // "bytes 0-4194303/5234567"
        if (contentRange == null) return -1;
        int slash = contentRange.lastIndexOf('/');
        if (slash < 0) return -1;
        try {
            return Long.parseLong(contentRange.substring(slash + 1).trim());
        } catch (NumberFormatException e) {
            return -1;
        }
    }

    private static long copy(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[64 * 1024];
        long n = 0;
        try (InputStream is = in) {
            int r;
            while ((r = is.read(buf)) != -1) {
                out.write(buf, 0, r);
                n += r;
            }
        }
        return n;
    }

    /** Copies the file into Music/NotMusic so it shows up in the phone's file manager. */
    private String exportToMusic(File src, String fileName, String mime) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = getContext().getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Audio.Media.DISPLAY_NAME, fileName);
            values.put(MediaStore.Audio.Media.MIME_TYPE, mime);
            values.put(MediaStore.Audio.Media.RELATIVE_PATH, Environment.DIRECTORY_MUSIC + "/NotMusic");
            values.put(MediaStore.Audio.Media.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) return null;
            try (InputStream in = new FileInputStream(src); OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("No output stream");
                copy(in, out);
            } catch (IOException e) {
                resolver.delete(uri, null, null);
                throw e;
            }
            values.clear();
            values.put(MediaStore.Audio.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            return uri.toString();
        }
        // Android 7-9: app-specific Music folder, no storage permission needed.
        File dir = new File(getContext().getExternalFilesDir(Environment.DIRECTORY_MUSIC), "NotMusic");
        if (!dir.exists()) dir.mkdirs();
        File dest = new File(dir, fileName);
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dest)) {
            copy(in, out);
        }
        return Uri.fromFile(dest).toString();
    }

    @PluginMethod
    public void exists(PluginCall call) {
        String path = call.getString("path");
        JSObject ret = new JSObject();
        File f = path == null ? null : new File(path);
        boolean ok = f != null && f.isFile() && f.length() >= MIN_VALID_BYTES;
        ret.put("exists", ok);
        ret.put("size", ok ? f.length() : 0);
        call.resolve(ret);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String path = call.getString("path");
        String publicUri = call.getString("publicUri");
        if (path != null) {
            File f = new File(path);
            if (f.getAbsolutePath().startsWith(offlineDir().getAbsolutePath())) f.delete();
        }
        if (publicUri != null) {
            try {
                Uri uri = Uri.parse(publicUri);
                if ("content".equals(uri.getScheme())) {
                    getContext().getContentResolver().delete(uri, null, null);
                } else if ("file".equals(uri.getScheme()) && uri.getPath() != null) {
                    new File(uri.getPath()).delete();
                }
            } catch (Exception ignored) {
                // The user may have already removed it from the file manager.
            }
        }
        call.resolve();
    }
}
