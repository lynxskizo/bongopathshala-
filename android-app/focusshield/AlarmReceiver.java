package com.bongopathshala.app.focusshield;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;

/**
 * Exact closed-app routine alarm receiver triggered by Android AlarmManager.
 * Fires even when the app process is swiped away from recents.
 */
public class AlarmReceiver extends BroadcastReceiver {

    private static final String CHANNEL_ID = "bp_routine_alarm";

    @Override
    public void onReceive(Context context, Intent intent) {
        String title = intent != null && intent.getStringExtra("title") != null
                ? intent.getStringExtra("title")
                : "Routine Alarm";
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Uri soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Study Routine Alarms",
                    NotificationManager.IMPORTANCE_HIGH
            );
            channel.setSound(soundUri, attrs);
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title)
                .setContentText("Your scheduled study block is starting now!")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true);

        nm.notify(title.hashCode(), builder.build());
    }
}
