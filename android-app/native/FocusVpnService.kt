package com.bongopathshala.app.native

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat

/**
 * Real Android local VPN Service for strict Focus Shield app-blocking.
 * Uses VpnService.Builder.addAllowedApplication(pkg) to trap ONLY selected
 * distraction apps inside a local sinkhole tunnel until `endsAtMs` expires.
 *
 * NOTE: Requires native Android APK build (Gradle / GitHub Actions).
 */
class FocusVpnService : VpnService() {

    private var vpnInterface: ParcelFileDescriptor? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: ACTION_START
        if (action == ACTION_STOP) {
            stopVpn()
            return START_NOT_STICKY
        }

        val blockedPackages = intent?.getStringArrayListExtra(EXTRA_PACKAGES) ?: arrayListOf()
        val endsAtMs = intent?.getLongExtra(EXTRA_ENDS_AT_MS, 0L) ?: 0L

        if (endsAtMs <= System.currentTimeMillis() || blockedPackages.isEmpty()) {
            stopVpn()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, buildNotification(endsAtMs))
        establishSinkholeTunnel(blockedPackages)
        return START_STICKY
    }

    private fun establishSinkholeTunnel(packages: List<String>) {
        try {
            vpnInterface?.close()
            val builder = Builder()
                .setSession("BongoPathshalaFocusShield")
                .addAddress("10.88.0.2", 32)
                .addRoute("0.0.0.0", 0)
                .addDnsServer("127.0.0.1")

            for (pkg in packages) {
                if (pkg == packageName) continue
                try {
                    builder.addAllowedApplication(pkg)
                } catch (_: Exception) {
                    // Package not installed — skip safely
                }
            }
            vpnInterface = builder.establish()
        } catch (_: Exception) {
            stopSelf()
        }
    }

    private fun buildNotification(endsAtMs: Long): Notification {
        val channelId = "bp_focus_vpn"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(
                channelId,
                "Focus Shield Blocker",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java)?.createNotificationChannel(ch)
        }
        val remainingMin = ((endsAtMs - System.currentTimeMillis()) / 60_000L).coerceAtLeast(1L)
        return NotificationCompat.Builder(this, channelId)
            .setContentTitle("Focus Shield Active")
            .setContentText("Blocking selected apps · ~$remainingMin min remaining")
            .setOngoing(true)
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .build()
    }

    private fun stopVpn() {
        try {
            vpnInterface?.close()
        } catch (_: Exception) {
        }
        vpnInterface = null
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        stopVpn()
        super.onDestroy()
    }

    companion object {
        const val ACTION_START = "com.bongopathshala.FOCUS_VPN_START"
        const val ACTION_STOP = "com.bongopathshala.FOCUS_VPN_STOP"
        const val EXTRA_PACKAGES = "blocked_packages"
        const val EXTRA_ENDS_AT_MS = "ends_at_ms"
        private const val NOTIFICATION_ID = 4101
    }
}
