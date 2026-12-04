package com.notemov.notmusic;

import org.schabi.newpipe.extractor.downloader.Downloader;
import org.schabi.newpipe.extractor.downloader.Request;
import org.schabi.newpipe.extractor.downloader.Response;
import org.schabi.newpipe.extractor.exceptions.ReCaptchaException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;

/** Minimal HttpURLConnection-based Downloader that NewPipeExtractor needs to talk to YouTube. */
final class NewPipeHttp extends Downloader {

    static final String USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:153.0) Gecko/20100101 Firefox/153.0";

    private static NewPipeHttp instance;

    static synchronized NewPipeHttp get() {
        if (instance == null) instance = new NewPipeHttp();
        return instance;
    }

    private NewPipeHttp() {}

    @Override
    public Response execute(final Request request) throws IOException, ReCaptchaException {
        HttpURLConnection conn = (HttpURLConnection) new URL(request.url()).openConnection();
        try {
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestMethod(request.httpMethod());
            conn.setRequestProperty("User-Agent", USER_AGENT);
            conn.setRequestProperty("Accept-Encoding", "gzip");

            Map<String, List<String>> headers = request.headers();
            if (headers != null) {
                for (Map.Entry<String, List<String>> h : headers.entrySet()) {
                    if (h.getValue() == null) continue;
                    conn.setRequestProperty(h.getKey(), null);
                    for (String v : h.getValue()) conn.addRequestProperty(h.getKey(), v);
                }
            }

            byte[] body = request.dataToSend();
            if (body != null) {
                conn.setDoOutput(true);
                conn.setFixedLengthStreamingMode(body.length);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(body);
                }
            }

            int code = conn.getResponseCode();
            if (code == 429) {
                throw new ReCaptchaException("YouTube rate limit (429)", request.url());
            }

            InputStream raw = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
            String text = "";
            if (raw != null) {
                InputStream in = "gzip".equalsIgnoreCase(conn.getContentEncoding())
                        ? new GZIPInputStream(raw) : raw;
                try (InputStream is = in; ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[16 * 1024];
                    int r;
                    while ((r = is.read(buf)) != -1) bos.write(buf, 0, r);
                    text = new String(bos.toByteArray(), StandardCharsets.UTF_8);
                }
            }

            Map<String, List<String>> respHeaders = new HashMap<>();
            for (Map.Entry<String, List<String>> e : conn.getHeaderFields().entrySet()) {
                if (e.getKey() != null) respHeaders.put(e.getKey(), e.getValue());
            }
            return new Response(code, conn.getResponseMessage(), respHeaders, text,
                    conn.getURL().toString());
        } finally {
            conn.disconnect();
        }
    }
}
