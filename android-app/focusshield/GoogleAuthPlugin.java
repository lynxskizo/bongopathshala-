package com.bongopathshala.app.focusshield;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;

/**
 * Native Google Sign-In bridge using Android's system browser / Chrome Custom Tab.
 * Avoids Google's WebView disallowed_useragent block and Capacitor https://localhost
 * unauthorized-domain errors, with zero SHA-1 fingerprint mismatch risk.
 * Uses a PKCE codeVerifier + CSRF state persisted in SharedPreferences so sign-in
 * still succeeds even if Android terminates the backgrounded WebView during account selection.
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private static final String PREFS_NAME = "bp_google_auth_bridge";
    private static final String KEY_STATE = "pending_state";
    private static final String KEY_VERIFIER = "pending_verifier";
    private static final String KEY_CREATED_AT = "pending_created_at";
    private static final String KEY_CB_CODE = "cb_code";
    private static final String KEY_CB_STATE = "cb_state";
    private static final String KEY_CB_ERROR = "cb_error";
    private static final String KEY_CB_HAS = "cb_has";

    private static final long SESSION_TTL_MS = 10L * 60L * 1000L; // 10 minutes
    private static final String CALLBACK_SCHEME = "bongopathshala";
    private static final String CALLBACK_HOST = "auth-callback";

    // Chrome Custom Tab extras (works without requiring androidx.browser Gradle dependency)
    private static final String EXTRA_CUSTOM_TABS_SESSION = "android.support.customtabs.extra.SESSION";
    private static final String EXTRA_CUSTOM_TABS_TOOLBAR_COLOR = "android.support.customtabs.extra.TOOLBAR_COLOR";
    private static final String EXTRA_CUSTOM_TABS_TITLE_VISIBILITY = "android.support.customtabs.extra.TITLE_VISIBILITY";

    private static boolean isAllowedAuthUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isEmpty()) return false;
        try {
            Uri uri = Uri.parse(rawUrl);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) return false;
            if (!"https".equalsIgnoreCase(scheme)) return false;
            String lowerHost = host.toLowerCase(Locale.ROOT);
            if (lowerHost.startsWith("ais-dev-") || lowerHost.startsWith("ais-pre-")) {
                return false;
            }
            return lowerHost.equals("bongo-pathshala.ai.studio")
                    || lowerHost.endsWith(".ai.studio")
                    || lowerHost.endsWith(".run.app");
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Captures a deep-link callback intent in MainActivity.onCreate (process-death recovery).
     */
    public static void captureIntent(Context ctx, Intent intent) {
        if (ctx == null || intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!CALLBACK_SCHEME.equalsIgnoreCase(data.getScheme())) return;
        if (!CALLBACK_HOST.equalsIgnoreCase(data.getHost())) return;

        String code = data.getQueryParameter("code");
        String state = data.getQueryParameter("state");
        String error = data.getQueryParameter("error");

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_CB_HAS, true)
                .putString(KEY_CB_CODE, code != null ? code : "")
                .putString(KEY_CB_STATE, state != null ? state : "")
                .putString(KEY_CB_ERROR, error != null ? error : "")
                .apply();
    }

    private JSObject buildAndClearPendingCallback(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean hasCb = prefs.getBoolean(KEY_CB_HAS, false);
        if (!hasCb) {
            JSObject none = new JSObject();
            none.put("hasCallback", false);
            return none;
        }

        String cbCode = prefs.getString(KEY_CB_CODE, "");
        String cbState = prefs.getString(KEY_CB_STATE, "");
        String cbError = prefs.getString(KEY_CB_ERROR, "");
        String expectedState = prefs.getString(KEY_STATE, "");
        String verifier = prefs.getString(KEY_VERIFIER, "");
        long createdAt = prefs.getLong(KEY_CREATED_AT, 0L);

        // Always clear callback & session on consumption (single-use)
        prefs.edit().clear().apply();

        JSObject res = new JSObject();
        res.put("hasCallback", true);

        if (createdAt <= 0L || (System.currentTimeMillis() - createdAt) > SESSION_TTL_MS) {
            res.put("error", "expired");
            return res;
        }
        if (expectedState.isEmpty() || !expectedState.equals(cbState)) {
            res.put("error", "state_mismatch");
            return res;
        }
        if (!cbError.isEmpty()) {
            res.put("error", cbError);
            res.put("state", cbState);
            return res;
        }
        if (cbCode.isEmpty() || verifier.isEmpty()) {
            res.put("error", "missing_code");
            return res;
        }

        res.put("code", cbCode);
        res.put("state", cbState);
        res.put("codeVerifier", verifier);
        return res;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null) return;
        Uri data = intent.getData();
        if (data == null) return;
        if (!CALLBACK_SCHEME.equalsIgnoreCase(data.getScheme())) return;
        if (!CALLBACK_HOST.equalsIgnoreCase(data.getHost())) return;

        Context ctx = getContext();
        if (ctx == null) return;
        captureIntent(ctx, intent);
        // Clear intent data so rotation / resume never replays the callback
        intent.setData(null);

        JSObject payload = buildAndClearPendingCallback(ctx);
        if (payload.optBoolean("hasCallback", false)) {
            notifyListeners("authCallback", payload, true);
        }
    }

    @PluginMethod
    public void startSignIn(PluginCall call) {
        String authUrl = call.getString("authUrl", "");
        String state = call.getString("state", "");
        String codeVerifier = call.getString("codeVerifier", "");

        if (!isAllowedAuthUrl(authUrl) || state == null || state.length() < 16
                || codeVerifier == null || codeVerifier.length() < 32) {
            call.reject("Invalid sign-in parameters.");
            return;
        }

        Context ctx = getContext();
        Activity activity = getActivity();
        if (ctx == null || activity == null) {
            call.reject("Activity unavailable.");
            return;
        }

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .clear()
                .putString(KEY_STATE, state)
                .putString(KEY_VERIFIER, codeVerifier)
                .putLong(KEY_CREATED_AT, System.currentTimeMillis())
                .apply();

        Intent browserIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(authUrl));
        browserIntent.addCategory(Intent.CATEGORY_BROWSABLE);

        // Request Chrome Custom Tab styling when supported by default browser
        Bundle extras = new Bundle();
        extras.putBinder(EXTRA_CUSTOM_TABS_SESSION, null);
        browserIntent.putExtras(extras);
        browserIntent.putExtra(EXTRA_CUSTOM_TABS_TOOLBAR_COLOR, Color.parseColor("#0b0c10"));
        browserIntent.putExtra(EXTRA_CUSTOM_TABS_TITLE_VISIBILITY, 1);

        try {
            activity.startActivity(browserIntent);
            JSObject out = new JSObject();
            out.put("launched", true);
            call.resolve(out);
        } catch (ActivityNotFoundException e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(authUrl));
                fallback.addCategory(Intent.CATEGORY_BROWSABLE);
                activity.startActivity(fallback);
                JSObject out = new JSObject();
                out.put("launched", true);
                call.resolve(out);
            } catch (Exception ex) {
                prefs.edit().clear().apply();
                call.reject("No browser available to complete Google sign-in.");
            }
        }
    }

    @PluginMethod
    public void consumePendingCallback(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            JSObject none = new JSObject();
            none.put("hasCallback", false);
            call.resolve(none);
            return;
        }
        Activity activity = getActivity();
        if (activity != null && activity.getIntent() != null) {
            Uri data = activity.getIntent().getData();
            if (data != null
                    && CALLBACK_SCHEME.equalsIgnoreCase(data.getScheme())
                    && CALLBACK_HOST.equalsIgnoreCase(data.getHost())) {
                captureIntent(ctx, activity.getIntent());
                activity.getIntent().setData(null);
            }
        }
        call.resolve(buildAndClearPendingCallback(ctx));
    }

    @PluginMethod
    public void clearPendingSession(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().clear().apply();
        }
        JSObject out = new JSObject();
        out.put("cleared", true);
        call.resolve(out);
    }
}
