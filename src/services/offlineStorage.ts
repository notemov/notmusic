import { Capacitor, registerPlugin } from '@capacitor/core';
import { Track } from '../types';
import { resolveYouTubeId } from './api';

// Native downloader (android/.../OfflineDownloaderPlugin.java). Audio is written to
// disk on the Java side because CapacitorHttp's patched fetch() returns binary
// bodies as text, which corrupted every download made through JS.
interface OfflineDownloaderPlugin {
  download(opts: {
    /** Preferred: resolved natively with NewPipeExtractor. */
    videoId?: string;
    /** Fallback: a URL already resolved in JS. */
    url?: string;
    id: string;
    displayName?: string;
    headers?: Record<string, string>;
    exportPublic?: boolean;
  }): Promise<{ path: string; size: number; mimeType: string; publicUri?: string }>;
  exists(opts: { path: string }): Promise<{ exists: boolean; size: number }>;
  remove(opts: { path?: string; publicUri?: string }): Promise<void>;
}
const OfflineDownloader = registerPlugin<OfflineDownloaderPlugin>('OfflineDownloader');

let lastDownloadError: string | null = null;
/** Short reason for the most recent failed download (Android), for the error toast. */
export function getLastDownloadError(): string | null {
  return lastDownloadError;
}

const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export interface OfflineTrackItem {
  track: Track;
  filename?: string;
  audioUrl: string;
  downloadedAt: string;
  sizeBytes: number;
}

const DB_NAME = 'notmusic_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const blobUrlCache = new Map<string, string>();

interface StoredOfflineRecord {
  id: string;
  track: Track;
  /** Native file path (current format). */
  filePath?: string;
  /** Copy in Music/NotMusic, so delete can clean it up too. */
  publicUri?: string;
  /** Legacy format: older builds stored a (usually corrupt) Blob here. */
  blob?: Blob;
  sizeBytes: number;
  downloadedAt: string;
}

function recordAudioUrl(rec: StoredOfflineRecord): string | null {
  if (rec.filePath) return Capacitor.convertFileSrc(`file://${rec.filePath}`);
  if (rec.blob) return getOrCreateBlobUrl(rec.id, rec.blob);
  return null;
}

async function idbGetAll(db: IDBDatabase): Promise<StoredOfflineRecord[]> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result || []) as StoredOfflineRecord[]);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(db: IDBDatabase, id: string): Promise<StoredOfflineRecord | undefined> {
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
    req.onsuccess = () => resolve(req.result as StoredOfflineRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** A record only counts as downloaded if its file is really on disk. */
async function isRecordValid(rec: StoredOfflineRecord): Promise<boolean> {
  if (rec.filePath) {
    try {
      const { exists } = await OfflineDownloader.exists({ path: rec.filePath });
      return exists;
    } catch {
      return false;
    }
  }
  // Legacy blob records were written through the broken fetch path and don't play.
  return false;
}

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function getOrCreateBlobUrl(id: string, blob: Blob): string {
  const existing = blobUrlCache.get(id);
  if (existing) return existing;
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(id, url);
  return url;
}

interface ResolvedStream {
  url: string;
  headers?: Record<string, string>;
}

async function resolveNativeAudioDownloadUrl(track: Track): Promise<ResolvedStream | null> {
  let ytId = track.youtubeId;
  if (!ytId) {
    ytId = (await resolveYouTubeId(track.title, track.artist)) || undefined;
  }
  if (!ytId) return null;

  const innerTubeClients = [
    {
      ua: 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      context: {
        client: {
          clientName: 'ANDROID_VR',
          clientVersion: '1.60.19',
          androidSdkVersion: 32,
          osName: 'Android',
          osVersion: '12L',
          hl: 'en',
          gl: 'US',
        },
      },
    },
    {
      ua: 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X)',
      context: {
        client: {
          clientName: 'IOS',
          clientVersion: '19.29.1',
          deviceMake: 'Apple',
          deviceModel: 'iPhone16,2',
          osName: 'iPhone',
          osVersion: '17.5.1',
          hl: 'en',
          gl: 'US',
        },
      },
    },
  ];

  // 1. Try YouTube InnerTube clients for full-length direct audio stream (matching User-Agent on fetch!)
  for (const cfg of innerTubeClients) {
    try {
      const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': cfg.ua,
        },
        body: JSON.stringify({
          videoId: ytId,
          context: cfg.context,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const formats = data?.streamingData?.adaptiveFormats || [];
        const audioFormat =
          formats.find((f: any) => f.mimeType?.startsWith('audio/mp4') && f.url) ||
          formats.find((f: any) => f.mimeType?.startsWith('audio/') && f.url);
        if (audioFormat?.url) {
          return { url: audioFormat.url, headers: { 'User-Agent': cfg.ua } };
        }
      }
    } catch {}
  }

  // 2. Try Piped public audio stream APIs
  const pipedInstances = [
    'https://pipedapi.kavin.rocks',
    'https://api.piped.private.coffee',
  ];
  for (const base of pipedInstances) {
    try {
      const pr = await fetch(`${base}/streams/${ytId}`);
      if (pr.ok) {
        const pData = await pr.json();
        const streams = Array.isArray(pData?.audioStreams) ? pData.audioStreams : [];
        const best = streams.find((s: any) => s.mimeType?.includes('mp4') && s.url) || streams.find((s: any) => s.url);
        if (best?.url) return { url: best.url };
      }
    } catch {}
  }

  // 3. Try Invidious public APIs
  const invidiousInstances = [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
  ];
  for (const base of invidiousInstances) {
    try {
      const ir = await fetch(`${base}/api/v1/videos/${ytId}`);
      if (ir.ok) {
        const iData = await ir.json();
        const formats = Array.isArray(iData?.adaptiveFormats) ? iData.adaptiveFormats : [];
        const audio = formats.find((f: any) => f.type?.startsWith('audio/') && f.url);
        if (audio?.url) return { url: audio.url };
      }
    } catch {}
  }

  return null;
}

export async function saveOfflineTrack(track: Track): Promise<boolean> {
  if (isNative()) {
    try {
      lastDownloadError = null;
      let ytId = track.youtubeId;
      if (!ytId) ytId = (await resolveYouTubeId(track.title, track.artist)) || undefined;
      if (!ytId) {
        lastDownloadError = 'şarkı YouTube\'da bulunamadı';
        return false;
      }

      const base = {
        id: track.id,
        displayName: `${track.artist} - ${track.title}`,
        exportPublic: true,
      };
      let file: Awaited<ReturnType<OfflineDownloaderPlugin['download']>> | null = null;
      try {
        // Primary: native NewPipeExtractor resolves + downloads in one go.
        file = await OfflineDownloader.download({ ...base, videoId: ytId });
      } catch (err: any) {
        lastDownloadError = String(err?.message || err);
        console.warn('Native NewPipe download failed, trying JS resolvers:', err);
        const stream = await resolveNativeAudioDownloadUrl({ ...track, youtubeId: ytId });
        if (stream) {
          try {
            file = await OfflineDownloader.download({ ...base, url: stream.url, headers: stream.headers || {} });
          } catch (err2: any) {
            lastDownloadError = String(err2?.message || err2);
          }
        }
      }
      if (!file) return false;

      // Make sure the file is really there before telling the user it worked.
      const check = await OfflineDownloader.exists({ path: file.path });
      if (!check.exists) {
        lastDownloadError = 'dosya diske yazılamadı';
        return false;
      }
      lastDownloadError = null;

      const db = await openOfflineDB();
      const previous = await idbGet(db, track.id);
      if (previous?.publicUri && previous.publicUri !== file.publicUri) {
        OfflineDownloader.remove({ publicUri: previous.publicUri }).catch(() => {});
      }
      const record: StoredOfflineRecord = {
        id: track.id,
        track: { ...track },
        filePath: file.path,
        publicUri: file.publicUri,
        sizeBytes: check.size,
        downloadedAt: new Date().toISOString(),
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      const old = blobUrlCache.get(track.id);
      if (old) {
        URL.revokeObjectURL(old);
        blobUrlCache.delete(track.id);
      }
      return true;
    } catch (err: any) {
      console.error('Native offline download error:', err);
      lastDownloadError = String(err?.message || err);
      return false;
    }
  }

  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track }),
    });
    const data = await res.json();
    return !!data.success;
  } catch (err) {
    console.error('Failed to download track:', err);
    return false;
  }
}

export async function getOfflineTracks(): Promise<{ track: Track; downloadedAt: string; sizeBytes: number; audioUrl: string }[]> {
  if (isNative()) {
    try {
      const db = await openOfflineDB();
      const all = await idbGetAll(db);
      const checks = await Promise.all(all.map(isRecordValid));
      const records: StoredOfflineRecord[] = [];
      for (let i = 0; i < all.length; i++) {
        if (checks[i]) {
          records.push(all[i]);
        } else {
          // Missing/corrupt file: drop the entry so the list never shows a fake download.
          await idbDelete(db, all[i].id).catch(() => {});
          const stale = blobUrlCache.get(all[i].id);
          if (stale) {
            URL.revokeObjectURL(stale);
            blobUrlCache.delete(all[i].id);
          }
        }
      }
      return records
        .sort((a, b) => new Date(b.downloadedAt).getTime() - new Date(a.downloadedAt).getTime())
        .map(rec => {
          const audioUrl = recordAudioUrl(rec) as string;
          return {
            track: { ...rec.track, previewUrl: audioUrl },
            downloadedAt: rec.downloadedAt,
            sizeBytes: rec.sizeBytes,
            audioUrl,
          };
        });
    } catch (err) {
      console.error('Failed to read native downloads:', err);
      return [];
    }
  }

  try {
    const res = await fetch('/api/downloads');
    const data = await res.json();
    return data.downloads || [];
  } catch (err) {
    console.error('Failed to fetch downloads:', err);
    return [];
  }
}

export async function getOfflineAudioUrl(trackId: string): Promise<string | null> {
  if (isNative()) {
    try {
      const db = await openOfflineDB();
      const rec = await idbGet(db, trackId);
      if (!rec) return null;
      if (!(await isRecordValid(rec))) {
        await idbDelete(db, trackId).catch(() => {});
        return null;
      }
      return recordAudioUrl(rec);
    } catch {
      return null;
    }
  }

  try {
    const tracks = await getOfflineTracks();
    const match = tracks.find(item => item.track.id === trackId);
    return match ? match.audioUrl : null;
  } catch {
    return null;
  }
}

export async function isTrackDownloaded(trackId: string): Promise<boolean> {
  try {
    if (isNative()) {
      const url = await getOfflineAudioUrl(trackId);
      return !!url;
    }
    const tracks = await getOfflineTracks();
    return tracks.some(item => item.track.id === trackId);
  } catch {
    return false;
  }
}

export async function deleteOfflineTrack(trackId: string): Promise<boolean> {
  if (isNative()) {
    try {
      const existingUrl = blobUrlCache.get(trackId);
      if (existingUrl) {
        URL.revokeObjectURL(existingUrl);
        blobUrlCache.delete(trackId);
      }
      const db = await openOfflineDB();
      const rec = await idbGet(db, trackId);
      if (rec?.filePath || rec?.publicUri) {
        await OfflineDownloader.remove({ path: rec.filePath, publicUri: rec.publicUri }).catch(() => {});
      }
      await idbDelete(db, trackId);
      return true;
    } catch {
      return false;
    }
  }

  try {
    const res = await fetch(`/api/download/${encodeURIComponent(trackId)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    return !!data.success;
  } catch {
    return false;
  }
}
