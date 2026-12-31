package com.bongopathshala.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.bongopathshala.app.focusshield.AppUpdaterPlugin;
import com.bongopathshala.app.focusshield.FocusShieldPlugin;
import com.getcapacitor.BridgeActivity;

/**
 * Main Capacitor entry point registering FocusShield and AppUpdater plugins,
 * applying Android 15+ system bar & cutout insets, and loading any verified
 * persisted OTA web bundle automatically on startup.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusShieldPlugin.class);
        registerPlugin(AppUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        // If a newer verified OTA web bundle is stored on-device for this native build,
        // point Capacitor's local server to it immediately so updates persist across restarts.
        String activeOtaDir = AppUpdaterPlugin.resolveActiveOtaDir(this);
        if (activeOtaDir != null && this.bridge != null) {
            this.bridge.setServerBasePath(activeOtaDir);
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
    }
}
