package com.bongopathshala.app.focusshield;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.app.role.RoleManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.VpnService;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Capacitor Java bridge exposing real Android OS capabilities to the Bongo Pathshala UI:
 * - User-installed launchable apps list (for per-package Focus VPN blocking)
 * - Local sinkhole VPN start/stop via FocusVpnService
 * - Call Screening role request & toggle via StudyCallScreeningService (2x repeat caller bypass)
 * - Exact closed-app alarms via AlarmManager + AlarmReceiver
 */
@CapacitorPlugin(name = "FocusShield")
public class FocusShieldPlugin extends Plugin {

    public static final String KEY_VPN_ACTIVE = "vpn_active";
    public static final String KEY_BLOCKED_PACKAGES = "blocked_packages_csv";
    private ArrayList<String> pendingVpnPackages = new ArrayList<>();
    private long pendingVpnEndsAtMs = 0L;

    public static ArrayList<String> readBlockedPackages(SharedPreferences prefs) {
        ArrayList<String> list = new ArrayList<>();
        String raw = prefs.getString(KEY_BLOCKED_PACKAGES, "");
        if (raw == null || raw.trim().isEmpty()) return list;
        for (String part : raw.split(",")) {
            String p = part.trim();
            if (!p.isEmpty()) list.add(p);
        }
        return list;
    }

    private static String joinPackages(List<String> packages) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < packages.size(); i++) {
            String p = packages.get(i);
            if (p == null || p.trim().isEmpty()) continue;
            if (sb.length() > 0) sb.append(",");
            sb.append(p.trim());
        }
        return sb.toString();
    }

    @PluginMethod
    public void getInstalledApps(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            String selfPkg = getContext().getPackageName();

            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);

            List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
            Set<String> seen = new HashSet<>();
            List<AppEntry> entries = new ArrayList<>();

            for (ResolveInfo ri : resolved) {
                if (ri.activityInfo == null || ri.activityInfo.packageName == null) continue;
                String pkg = ri.activityInfo.packageName;
                if (pkg.equals(selfPkg) || seen.contains(pkg)) continue;
                seen.add(pkg);
                CharSequence rawLabel = ri.loadLabel(pm);
                String label = rawLabel != null ? rawLabel.toString().trim() : pkg;
                if (label.isEmpty()) label = pkg;
                entries.add(new AppEntry(label, pkg));
            }

            Collections.sort(entries, new Comparator<AppEntry>() {
                @Override
                public int compare(AppEntry a, AppEntry b) {
                    return a.label.compareToIgnoreCase(b.label);
                }
            });

            JSArray appsArray = new JSArray();
            for (AppEntry entry : entries) {
                JSObject obj = new JSObject();
                obj.put("label", entry.label);
                obj.put("packageName", entry.packageName);
                appsArray.put(obj);
            }

            JSObject result = new JSObject();
            result.put("apps", appsArray);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not read installed apps: " + e.getMessage());
        }
    }

    @PluginMethod
    public void startVpn(PluginCall call) {
        JSArray pkgArr = call.getArray("packages");
        long endsAtMs = call.getLong("endsAtMs", 0L);

        ArrayList<String> packages = new ArrayList<>();
        if (pkgArr != null) {
            for (int i = 0; i < pkgArr.length(); i++) {
                try {
                    String pkg = pkgArr.getString(i);
                    if (pkg != null && !pkg.trim().isEmpty()) {
                        packages.add(pkg.trim());
                    }
                } catch (JSONException ignored) {
                }
            }
        }

        if (packages.isEmpty() || endsAtMs <= System.currentTimeMillis()) {
            JSObject out = new JSObject();
            out.put("active", false);
            out.put("status", "invalid_args");
            call.resolve(out);
            return;
        }

        Intent prepareIntent = VpnService.prepare(getContext());
        if (prepareIntent != null) {
            pendingVpnPackages = packages;
            pendingVpnEndsAtMs = endsAtMs;
            startActivityForResult(call, prepareIntent, "handleVpnPermissionResult");
            return;
        }

        launchVpnService(packages, endsAtMs);
        JSObject out = new JSObject();
        out.put("active", true);
        out.put("status", "started");
        call.resolve(out);
    }

    @ActivityCallback
    private void handleVpnPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() == Activity.RESULT_OK) {
            launchVpnService(pendingVpnPackages, pendingVpnEndsAtMs);
            JSObject out = new JSObject();
            out.put("active", true);
            out.put("status", "started");
            call.resolve(out);
        } else {
            JSObject out = new JSObject();
            out.put("active", false);
            out.put("status", "permission_denied");
            call.resolve(out);
        }
        pendingVpnPackages = new ArrayList<>();
        pendingVpnEndsAtMs = 0L;
    }

    private void launchVpnService(ArrayList<String> packages, long endsAtMs) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(StudyCallScreeningService.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_VPN_ACTIVE, true)
                .putLong(StudyCallScreeningService.KEY_ENDS_AT_MS, endsAtMs)
                .putString(KEY_BLOCKED_PACKAGES, joinPackages(packages))
                .apply();

        Intent svcIntent = new Intent(ctx, FocusVpnService.class);
        svcIntent.setAction(FocusVpnService.ACTION_START);
        svcIntent.putStringArrayListExtra(FocusVpnService.EXTRA_PACKAGES, packages);
        svcIntent.putExtra(FocusVpnService.EXTRA_ENDS_AT_MS, endsAtMs);
        ContextCompat.startForegroundService(ctx, svcIntent);
    }

    @PluginMethod
    public void stopVpn(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(StudyCallScreeningService.PREFS_NAME, Context.MODE_PRIVATE);
        long endsAtMs = prefs.getLong(StudyCallScreeningService.KEY_ENDS_AT_MS, 0L);
        if (endsAtMs > System.currentTimeMillis()) {
            JSObject lockedOut = new JSObject();
            lockedOut.put("active", true);
            lockedOut.put("locked", true);
            lockedOut.put("endsAtMs", endsAtMs);
            call.resolve(lockedOut);
            return;
        }
        prefs.edit()
                .putBoolean(KEY_VPN_ACTIVE, false)
                .putLong(StudyCallScreeningService.KEY_ENDS_AT_MS, 0L)
                .apply();

        Intent svcIntent = new Intent(ctx, FocusVpnService.class);
        svcIntent.setAction(FocusVpnService.ACTION_STOP);
        try {
            ctx.startService(svcIntent);
        } catch (Exception ignored) {
        }

        JSObject out = new JSObject();
        out.put("active", false);
        out.put("locked", false);
        call.resolve(out);
    }

    @PluginMethod
    public void requestCallRole(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            RoleManager rm = (RoleManager) getContext().getSystemService(Context.ROLE_SERVICE);
            if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) {
                if (rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING)) {
                    JSObject out = new JSObject();
                    out.put("granted", true);
                    call.resolve(out);
                    return;
                }
                Intent roleIntent = rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING);
                startActivityForResult(call, roleIntent, "handleCallRoleResult");
                return;
            }
        }
        JSObject out = new JSObject();
        out.put("granted", false);
        call.resolve(out);
    }

    @ActivityCallback
    private void handleCallRoleResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        out.put("granted", result.getResultCode() == Activity.RESULT_OK);
        call.resolve(out);
    }

    @PluginMethod
    public void setCallBlocking(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        long endsAtMs = call.getLong("endsAtMs", 0L);

        SharedPreferences prefs = getContext().getSharedPreferences(
                StudyCallScreeningService.PREFS_NAME,
                Context.MODE_PRIVATE
        );
        prefs.edit()
                .putBoolean(StudyCallScreeningService.KEY_BLOCK_CALLS, enabled)
                .putLong(StudyCallScreeningService.KEY_ENDS_AT_MS, endsAtMs)
                .apply();

        JSObject out = new JSObject();
        out.put("enabled", enabled);
        call.resolve(out);
    }

    @PluginMethod
    public void scheduleExactAlarm(PluginCall call) {
        int id = call.getInt("id", 1);
        String title = call.getString("title", "Bongo Pathshala Study Alarm");
        long triggerAtMs = call.getLong("triggerAtMs", 0L);

        if (triggerAtMs <= System.currentTimeMillis()) {
            JSObject out = new JSObject();
            out.put("scheduled", false);
            call.resolve(out);
            return;
        }

        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) {
            JSObject out = new JSObject();
            out.put("scheduled", false);
            call.resolve(out);
            return;
        }

        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.putExtra("title", title);
        PendingIntent pi = PendingIntent.getBroadcast(
                ctx,
                id,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean exact = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                exact = false;
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException se) {
            am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            exact = false;
        }

        JSObject out = new JSObject();
        out.put("scheduled", true);
        out.put("exact", exact);
        call.resolve(out);
    }

    @PluginMethod
    public void cancelAlarm(PluginCall call) {
        int id = call.getInt("id", 1);
        Context ctx = getContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            Intent intent = new Intent(ctx, AlarmReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(
                    ctx,
                    id,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            am.cancel(pi);
        }
        JSObject out = new JSObject();
        out.put("cancelled", true);
        call.resolve(out);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(StudyCallScreeningService.PREFS_NAME, Context.MODE_PRIVATE);
        long endsAtMs = prefs.getLong(StudyCallScreeningService.KEY_ENDS_AT_MS, 0L);
        boolean activeWindow = endsAtMs > System.currentTimeMillis();
        boolean vpnActive = activeWindow && prefs.getBoolean(KEY_VPN_ACTIVE, false);
        boolean callBlocking = activeWindow && prefs.getBoolean(StudyCallScreeningService.KEY_BLOCK_CALLS, false);

        boolean callRoleHeld = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            RoleManager rm = (RoleManager) ctx.getSystemService(Context.ROLE_SERVICE);
            if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) {
                callRoleHeld = rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING);
            }
        }

        JSArray pkgArr = new JSArray();
        for (String pkg : readBlockedPackages(prefs)) {
            pkgArr.put(pkg);
        }

        JSObject out = new JSObject();
        out.put("vpnActive", vpnActive);
        out.put("callBlocking", callBlocking);
        out.put("callRoleHeld", callRoleHeld);
        out.put("endsAtMs", activeWindow ? endsAtMs : 0L);
        out.put("blockedPackages", pkgArr);
        call.resolve(out);
    }

    private static class AppEntry {
        final String label;
        final String packageName;

        AppEntry(String label, String packageName) {
            this.label = label;
            this.packageName = packageName;
        }
    }
}
