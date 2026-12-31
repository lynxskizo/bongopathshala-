package com.bongopathshala.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.bongopathshala.app.focusshield.AppUpdaterPlugin;
import com.bongopathshala.app.focusshield.FocusShieldPlugin;
import com.bongopathshala.app.focusshield.GoogleAuthPlugin;
import com.getcapacitor.BridgeActivity;

import java.util.ArrayList;
import java.util.List;

/**
 * Main Capacitor entry point registering FocusShield and AppUpdater plugins,
 * locking WebView viewport/textZoom to 100% (matching Chrome PWA sizing),
 * requesting essential Android runtime permissions (Microphone for LynX AI / Viva,
 * Camera for OCR scan, Notifications for Alarms / Focus VPN), applying Android 15+
 * system bar & cutout insets, and loading any verified persisted OTA bundle.
 */
public class MainActivity extends BridgeActivity {

    private static final int REQ_RUNTIME_PERMISSIONS = 4201;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusShieldPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);
        GoogleAuthPlugin.captureIntent(this, getIntent());

        // If a newer verified OTA web bundle is stored on-device for this native build,
        // point Capacitor's local server to it immediately so updates persist across restarts.
        String activeOtaDir = AppUpdaterPlugin.resolveActiveOtaDir(this);
        if (activeOtaDir != null && this.bridge != null) {
            this.bridge.setServerBasePath(activeOtaDir);
        }

        // Lock WebView scale & text zoom so Android OS display/font scaling never blows up the UI
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.setInitialScale(0);
            webView.setHorizontalScrollBarEnabled(false);
            WebSettings settings = webView.getSettings();
            settings.setTextZoom(100);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setMediaPlaybackRequiresUserGesture(false);
        }

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.parseColor("#0b0c10"));
        getWindow().setNavigationBarColor(Color.parseColor("#0b0c10"));
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
                .setAppearanceLightStatusBars(false);

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(Color.parseColor("#0b0c10"));
            ViewCompat.setOnApplyWindowInsetsListener(content, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(content);
        }

        requestMissingRuntimePermissions();
    }

    private void requestMissingRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(
                    this,
                    needed.toArray(new String[0]),
                    REQ_RUNTIME_PERMISSIONS
            );
        }
    }
}
