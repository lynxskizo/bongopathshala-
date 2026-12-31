package com.bongopathshala.app.focusshield;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.VpnService;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import androidx.core.app.NotificationCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * Real Android local VPN Service for strict Focus Shield app-blocking.
 * Traps ONLY selected distraction packages inside a local sinkhole tunnel
 * until `ends_at_ms` expires. Pure Java for zero-friction Capacitor builds.
 */
public class FocusVpnService extends VpnService {

    public static final String ACTION_START = "com.bongopathshala.FOCUS_VPN_START";
    public static final String ACTION_STOP = "com.bongopathshala.FOCUS_VPN_STOP";
    public static final String EXTRA_PACKAGES = "blocked_packages";
    public static final String EXTRA_ENDS_AT_MS = "ends_at_ms";
    private static final int NOTIFICATION_ID = 4101;
    private static final String CHANNEL_ID = "bp_focus_vpn";

    private ParcelFileDescriptor vpnInterface;

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null && intent.getAction() != null ? intent.getAction() : ACTION_START;
        if (ACTION_STOP.equals(action)) {
            stopVpn();
            return START_NOT_STICKY;
        }

        List<String> blockedPackages = intent != null
                ? intent.getStringArrayListExtra(EXTRA_PACKAGES)
                : new ArrayList<String>();
        long endsAtMs = intent != null ? intent.getLongExtra(EXTRA_ENDS_AT_MS, 0L) : 0L;

        if (blockedPackages == null || blockedPackages.isEmpty() || endsAtMs <= System.currentTimeMillis()) {
            stopVpn();
            return START_NOT_STICKY;
        }

        startForeground(NOTIFICATION_ID, buildNotification(endsAtMs));
        establishSinkholeTunnel(blockedPackages);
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

            String selfPkg = getPackageName();
            for (String pkg : packages) {
                if (pkg == null || pkg.isEmpty() || pkg.equals(selfPkg)) continue;
                try {
                    builder.addAllowedApplication(pkg);
                } catch (Exception ignored) {
                    // Package not installed — skip safely
                }
            }
            vpnInterface = builder.establish();
        } catch (Exception e) {
            stopSelf();
        }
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
                nm.createNotificationChannel(ch);
            }
        }
        long remainingMin = Math.max(1L, (endsAtMs - System.currentTimeMillis()) / 60000L);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("Focus Shield Active")
                .setContentText("Blocking selected apps · ~" + remainingMin + " min remaining")
                .setOngoing(true)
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
        stopVpn();
        super.onDestroy();
    }
}
