package com.notemov.notmusic;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "notmusic_media_channel";
    public static final int NOTIFICATION_ID = 1001;
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_IS_PLAYING = "isPlaying";

    public static final String ACTION_PREV = "com.notemov.notmusic.ACTION_PREV";
    public static final String ACTION_TOGGLE = "com.notemov.notmusic.ACTION_TOGGLE";
    public static final String ACTION_NEXT = "com.notemov.notmusic.ACTION_NEXT";

    public interface PlaybackActionListener {
        void onAction(String jsCommand);
    }

    private static volatile PlaybackActionListener actionListener;

    public static void setActionListener(PlaybackActionListener listener) {
        actionListener = listener;
    }

    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private String currentTitle = "NotMusic";
    private String currentArtist = "Arka planda çalıyor";
    private boolean currentIsPlaying = true;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NotMusic::MediaWakeLock");
            wakeLock.setReferenceCounted(false);
        }
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String action = intent.getAction();
            PlaybackActionListener listener = actionListener;
            if (ACTION_PREV.equals(action)) {
                if (listener != null) listener.onAction("window._playPrevious && window._playPrevious()");
                return START_STICKY;
            } else if (ACTION_TOGGLE.equals(action)) {
                if (listener != null) listener.onAction("window._togglePlay && window._togglePlay()");
                return START_STICKY;
            } else if (ACTION_NEXT.equals(action)) {
                if (listener != null) listener.onAction("window._playNext && window._playNext()");
                return START_STICKY;
            }
        }

        if (intent != null) {
            if (intent.hasExtra(EXTRA_TITLE)) {
                currentTitle = intent.getStringExtra(EXTRA_TITLE);
            }
            if (intent.hasExtra(EXTRA_ARTIST)) {
                currentArtist = intent.getStringExtra(EXTRA_ARTIST);
            }
            if (intent.hasExtra(EXTRA_IS_PLAYING)) {
                currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, true);
            }
        }

        if (currentIsPlaying) {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(10 * 60 * 60 * 1000L);
            }
            requestMediaAudioFocus();
        } else {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        }

        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        return START_STICKY;
    }

    private PendingIntent createActionPendingIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getService(this, requestCode, intent, pendingFlags);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent openPendingIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        PendingIntent prevIntent = createActionPendingIntent(ACTION_PREV, 1);
        PendingIntent toggleIntent = createActionPendingIntent(ACTION_TOGGLE, 2);
        PendingIntent nextIntent = createActionPendingIntent(ACTION_NEXT, 3);

        int toggleIcon = currentIsPlaying
                ? android.R.drawable.ic_media_pause
                : android.R.drawable.ic_media_play;
        String toggleLabel = currentIsPlaying ? "Durdur" : "Oynat";

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(currentTitle != null && !currentTitle.isEmpty() ? currentTitle : "NotMusic")
                .setContentText(currentArtist != null && !currentArtist.isEmpty() ? currentArtist : "NotMusic")
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentIntent(openPendingIntent)
                .addAction(android.R.drawable.ic_media_previous, "Önceki", prevIntent)
                .addAction(toggleIcon, toggleLabel, toggleIntent)
                .addAction(android.R.drawable.ic_media_next, "Sonraki", nextIntent)
                .setOngoing(currentIsPlaying)
                .setSilent(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .build();
    }

    private void requestMediaAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                .build())
                        .setOnAudioFocusChangeListener(focusChange -> {})
                        .build();
            }
            audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "NotMusic Oynatıcı",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Arka planda kesintisiz müzik çalma ve bildirim kontrolleri");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        if (audioManager != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            } else {
                audioManager.abandonAudioFocus(null);
            }
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
