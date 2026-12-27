package io.github.seasah_design.sahra;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.os.IBinder;
import android.os.PowerManager;

/** The phone is the server of the room, so Android must not put it to sleep while the room is open. */
public class RoomService extends Service {
    private static final String CHANNEL = "room";
    private static final long LONGEST = 8 * 60 * 60 * 1000L; // a forgotten room doesn't empty the battery
    private PowerManager.WakeLock cpu;
    private WifiManager.WifiLock wifi;

    @Override
    public void onCreate() {
        super.onCreate();
        getSystemService(NotificationManager.class).createNotificationChannel(
            new NotificationChannel(CHANNEL, getString(R.string.room_open), NotificationManager.IMPORTANCE_LOW));
        Intent back = new Intent(this, MainActivity.class);
        startForeground(1, new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_room)
            .setContentTitle(getString(R.string.room_open))
            .setContentText(getString(R.string.room_open_text))
            .setContentIntent(PendingIntent.getActivity(this, 0, back, PendingIntent.FLAG_IMMUTABLE))
            .setOngoing(true)
            .build());
        cpu = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "sahra:room");
        cpu.acquire(LONGEST);
        wifi = ((WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE))
            .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "sahra:room");
        wifi.acquire();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_NOT_STICKY; }

    /** Swiped away from the list of open apps: that closes the room. */
    @Override
    public void onTaskRemoved(Intent intent) {
        ((App) getApplication()).closePages();
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (cpu.isHeld()) cpu.release();
        if (wifi.isHeld()) wifi.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
