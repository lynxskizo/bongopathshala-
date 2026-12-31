package com.bongopathshala.app;

import android.os.Bundle;
import androidx.core.view.WindowCompat;
import com.bongopathshala.app.focusshield.FocusShieldPlugin;
import com.getcapacitor.BridgeActivity;

/**
 * Main Capacitor entry point registering the real native FocusShield plugin
 * and disabling edge-to-edge overlap so the Android status bar never hides
 * the app header.
 */
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FocusShieldPlugin.class);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
    }
}
