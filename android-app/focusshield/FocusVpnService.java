package com.bongopathshala.app.focusshield;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.VpnService;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import androidx.core.app.NotificationCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * Strict Android local VPN Service for Focus Shield app-blocking.
 * Traps BOTH IPv4 (0.0.0.0/0) and IPv6 (::/0) traffic for ONLY the selected
 * distraction packages inside a local sinkhole tunnel until `ends_at_ms` expires.
 * Refuses early ACTION_STOP requests while inside an active strict lock window.
 */
public class FocusVpnService extends VpnService {

    public static final String ACTION_START = "com.bongopathshala.FOCUS_VPN_START";
    public static final String ACTION_STOP = "com.bongopathshala.FOCUS_VPN_STOP";
    public static final String ACTION_AUTO_STOP = "com.bongopathshala.FOCUS_VPN_AUTO_STOP";
    public static final String EXTRA_PACKAGES = "blocked_packages";
    public static final String EXTRA_ENDS_AT_MS = "ends_at_ms";
    private static final int NOTIFICATION_ID = 4101;
    private static final int AUTO_STOP_REQ_CODE = 4199;
    private static final String CHANNEL_ID = "bp_focus_vpn";

    private ParcelFileDescriptor vpnInterface;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null && intent.getAction() != null ? intent.getAction() : ACTION_START;
        SharedPreferences prefs = getSharedPreferences(StudyCallScreeningService.PREFS_NAME, Context.MODE_PRIVATE);
        long savedEndsAt = prefs.getLong(StudyCallScreeningService.KEY_ENDS_AT_MS, 0L);

        if (ACTION_AUTO_STOP.equals(action) || ACTION_STOP.equals(action)) {
            if (savedEndsAt > System.currentTimeMillis()) {
                // Enforce strict lock: ignore stop requests until timeline truly finishes
                startForeground(NOTIFICATION_ID, buildNotification(savedEndsAt));
                return START_STICKY;
            }
            clearActiveState(prefs);
            stopVpn();
            return START_NOT_STICKY;
        }

        List<String> blockedPackages = intent != null
                ? intent.getStringArrayListExtra(EXTRA_PACKAGES)
                : null;
        long endsAtMs = intent != null ? intent.getLongExtra(EXTRA_ENDS_AT_MS, savedEndsAt) : savedEndsAt;

        if (blockedPackages == null || blockedPackages.isEmpty()) {
            blockedPackages = FocusShieldPlugin.readBlockedPackages(prefs);
        }

        if (blockedPackages.isEmpty() || endsAtMs <= System.currentTimeMillis()) {
            clearActiveState(prefs);
            stopVpn();
            return START_NOT_STICKY;
        }

        startForeground(NOTIFICATION_ID, buildNotification(endsAtMs));
        establishSinkholeTunnel(blockedPackages);
        scheduleAutoStop(endsAtMs);
        return START_STICKY;
    }

    private void establishSinkholeTunnel(List<String> packages) {
        try {
            if (vpnInterface != null) {
                vpnInterface.close();
                vpnInterface = null;
            }
            Builder builder = new Builder()
                    .setSession("BongoPathshalaFocusShield")
                    .addAddress("10.88.0.2", 32)
                    .addRoute("0.0.0.0", 0)
                    .addDnsServer("127.0.0.1");

            // Trap IPv6 too so apps cannot bypass the sinkhole on dual-stack BD mobile data/Wi-Fi
            try {
                builder.addAddress("fd00:10:88::2", 128);
                builder.addRoute("::", 0);
            } catch (Exception ignored) {
                // Older devices without IPv6 VPN support continue blocking IPv4 cleanly
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                builder.setMetered(false);
            }

            String selfPkg = getPackageName();
            int addedCount = 0;
            for (String pkg : packages) {
                if (pkg == null || pkg.isEmpty() || pkg.equals(selfPkg)) continue;
                try {
                    builder.addAllowedApplication(pkg);
                    addedCount++;
                } catch (Exception ignored) {
                    // Package not installed — skip safely
                }
            }
            if (addedCount == 0) {
                stopVpn();
                return;
            }
            vpnInterface = builder.establish();
        } catch (Exception e) {
            stopSelf();
        }
    }

    private void scheduleAutoStop(long endsAtMs) {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent stopIntent = new Intent(this, FocusVpnService.class);
            stopIntent.setAction(ACTION_AUTO_STOP);
            PendingIntent pi = PendingIntent.getService(
                    this,
                    AUTO_STOP_REQ_CODE,
                    stopIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs + 1000L, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAtMs + 1000L, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, endsAtMs + 1000L, pi);
            }
        } catch (Exception ignored) {
        }
    }

    private void clearActiveState(SharedPreferences prefs) {
        prefs.edit()
                .putBoolean(FocusShieldPlugin.KEY_VPN_ACTIVE, false)
                .putLong(StudyCallScreeningService.KEY_ENDS_AT_MS, 0L)
                .apply();
    }

    private Notification buildNotification(long endsAtMs) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        "Focus Shield Blocker",
                        NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("Active study lock blocking selected distracting apps.");
                nm.createNotificationChannel(ch);
            }
        }
        long remainingMin = Math.max(1L, (endsAtMs - System.currentTimeMillis()) / 60000L);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Focus Shield Strict Lock Active")
                .setContentText("Selected apps are locked · ~" + remainingMin + " min remaining")
                .setOngoing(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setSmallIcon(android.R.drawable.ic_lock_lock)
                .build();
    }

    private void stopVpn() {
        try {
            if (vpnInterface != null) {
                vpnInterface.close();
            }
        } catch (Exception ignored) {
        }
        vpnInterface = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        try {
            if (vpnInterface != null) {
                vpnInterface.close();
            }
        } catch (Exception ignored) {
        }
        vpnInterface = null;
        super.onDestroy();
    }
}
