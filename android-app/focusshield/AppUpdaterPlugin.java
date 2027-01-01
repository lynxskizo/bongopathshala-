package com.bongopathshala.app.focusshield;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Real two-tier direct updater for Bongo Pathshala on Android:
 *  1) Instant OTA web bundle update (dist-ota.zip -> filesDir/ota/<version> -> bridge.setServerBasePath)
 *     Requires zero APK download, zero install prompt, and zero uninstall.
 *  2) In-place APK download & FileProvider update installer
 *     Downloads directly inside the app with live progress events and invokes Android's native Update
 *     dialog without uninstalling the existing app (preserving user data when signed consistently).
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    public static final String PREFS_NAME = "bp_app_updater";
    public static final String KEY_OTA_DIR = "ota_active_dir";
    public static final String KEY_OTA_VERSION = "ota_active_version";
    public static final String KEY_OTA_BASE_CODE = "ota_base_version_code";
    public static final String KEY_PENDING_APK_PATH = "pending_apk_path";
    public static final String KEY_PENDING_APK_VERSION = "pending_apk_version";

    private static final String DEFAULT_VERSION_API_URL =
            "https://bongo-pathshala.ai.studio/api/version";
    private static final String DEFAULT_RELEASE_META_URL =
            "https://github.com/lynxskizo/bongo-pathshala/releases/latest/download/version.json";

    private static final int CONNECT_TIMEOUT_MS = 10_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int MAX_REDIRECTS = 6;
    private static final long MAX_OTA_BYTES = 50L * 1024L * 1024L;
    private static final long MAX_APK_BYTES = 180L * 1024L * 1024L;

    private volatile boolean isBusy = false;

    public static long getInstalledVersionCode(Context ctx) {
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return 1L;
        }
    }

    public static String getInstalledVersionName(Context ctx) {
        try {
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "1.0.0";
        } catch (PackageManager.NameNotFoundException e) {
            return "1.0.0";
        }
    }

    /**
     * Returns the persisted OTA directory if it still exists and matches the currently installed
     * native APK versionCode. Automatically clears stale OTA bundles after a native APK upgrade.
     */
    public static String resolveActiveOtaDir(Context ctx) {
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String dirPath = prefs.getString(KEY_OTA_DIR, null);
        long baseCode = prefs.getLong(KEY_OTA_BASE_CODE, -1L);
        long currentCode = getInstalledVersionCode(ctx);

        if (dirPath == null || dirPath.isEmpty()) {
            return null;
        }
        if (baseCode != currentCode) {
            prefs.edit()
                    .remove(KEY_OTA_DIR)
                    .remove(KEY_OTA_VERSION)
                    .remove(KEY_OTA_BASE_CODE)
                    .apply();
            deleteRecursively(new File(ctx.getFilesDir(), "ota"));
            return null;
        }
        File dir = new File(dirPath);
        File indexHtml = new File(dir, "index.html");
        if (!dir.isDirectory() || !indexHtml.isFile()) {
            prefs.edit()
                    .remove(KEY_OTA_DIR)
                    .remove(KEY_OTA_VERSION)
                    .remove(KEY_OTA_BASE_CODE)
                    .apply();
            return null;
        }
        return dir.getAbsolutePath();
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long versionCode = getInstalledVersionCode(ctx);
        String versionName = getInstalledVersionName(ctx);
        String activeOtaDir = resolveActiveOtaDir(ctx);
        String activeOtaVersion = activeOtaDir != null ? prefs.getString(KEY_OTA_VERSION, versionName) : versionName;
        String pendingApk = prefs.getString(KEY_PENDING_APK_PATH, null);
        boolean hasPendingApk = pendingApk != null && new File(pendingApk).isFile();

        JSObject out = new JSObject();
        out.put("versionName", versionName);
        out.put("versionCode", versionCode);
        out.put("activeWebVersion", activeOtaVersion != null ? activeOtaVersion : versionName);
        out.put("usingOta", activeOtaDir != null);
        out.put("canRequestInstalls", canRequestInstalls(ctx));
        out.put("hasPendingApk", hasPendingApk);
        out.put("pendingApkVersion", hasPendingApk ? prefs.getString(KEY_PENDING_APK_VERSION, "") : "");
        call.resolve(out);
    }

    @PluginMethod
    public void checkForUpdate(PluginCall call) {
        String apiUrl = call.getString("versionApiUrl", DEFAULT_VERSION_API_URL);
        String releaseMetaUrl = call.getString("releaseMetaUrl", DEFAULT_RELEASE_META_URL);

        new Thread(() -> {
            try {
                Context ctx = getContext();
                long installedCode = getInstalledVersionCode(ctx);
                String installedName = getInstalledVersionName(ctx);
                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String activeOtaDir = resolveActiveOtaDir(ctx);
                String activeWebVersion = activeOtaDir != null
                        ? prefs.getString(KEY_OTA_VERSION, installedName)
                        : installedName;

                JSONObject serverMeta = fetchJsonSafe(apiUrl);
                String fallbackMetaUrl = (serverMeta != null && !serverMeta.optString("releaseMetaUrl", "").isEmpty())
                        ? serverMeta.optString("releaseMetaUrl")
                        : releaseMetaUrl;
                JSONObject releaseMeta = fetchJsonSafe(fallbackMetaUrl);

                if (serverMeta == null && releaseMeta == null) {
                    JSObject offline = new JSObject();
                    offline.put("available", false);
                    offline.put("offline", true);
                    offline.put("installedVersionName", installedName);
                    offline.put("installedVersionCode", installedCode);
                    offline.put("activeWebVersion", activeWebVersion);
                    call.resolve(offline);
                    return;
                }

                // Prefer releaseMeta for concrete build artifacts (GitHub Release version.json)
                // when available, and enrich display text from serverMeta.
                String remoteVersion = firstNonEmpty(
                        releaseMeta != null ? releaseMeta.optString("version", "") : "",
                        serverMeta != null ? serverMeta.optString("version", "") : "",
                        installedName
                );
                long remoteVersionCode = Math.max(
                        releaseMeta != null ? releaseMeta.optLong("versionCode", 0L) : 0L,
                        serverMeta != null ? serverMeta.optLong("versionCode", 0L) : 0L
                );
                long minNativeVersionCode = Math.max(
                        releaseMeta != null ? releaseMeta.optLong("minNativeVersionCode", 0L) : 0L,
                        serverMeta != null ? serverMeta.optLong("minNativeVersionCode", 0L) : 0L
                );

                String serverOtaUrl = serverMeta != null ? serverMeta.optString("otaUrl", "") : "";
                boolean serverHostsOta = serverOtaUrl.contains("/api/ota/");
                String otaUrl = serverHostsOta
                        ? serverOtaUrl
                        : firstNonEmpty(
                                releaseMeta != null ? releaseMeta.optString("otaUrl", "") : "",
                                serverOtaUrl
                        );
                String otaSha256 = serverHostsOta
                        ? (serverMeta != null ? serverMeta.optString("otaSha256", "") : "")
                        : firstNonEmpty(
                                releaseMeta != null ? releaseMeta.optString("otaSha256", "") : "",
                                serverMeta != null ? serverMeta.optString("otaSha256", "") : ""
                        );
                String apkUrl = firstNonEmpty(
                        releaseMeta != null ? releaseMeta.optString("apkUrl", "") : "",
                        serverMeta != null ? serverMeta.optString("apkUrl", "") : ""
                );
                String apkSha256 = firstNonEmpty(
                        releaseMeta != null ? releaseMeta.optString("apkSha256", "") : "",
                        serverMeta != null ? serverMeta.optString("apkSha256", "") : ""
                );

                String titleBn = firstNonEmpty(
                        serverMeta != null ? serverMeta.optString("titleBn", "") : "",
                        releaseMeta != null ? releaseMeta.optString("titleBn", "") : "",
                        "নতুন আপডেট প্রস্তুত!"
                );
                String titleEn = firstNonEmpty(
                        serverMeta != null ? serverMeta.optString("titleEn", "") : "",
                        releaseMeta != null ? releaseMeta.optString("titleEn", "") : "",
                        "A fresh update is ready!"
                );

                JSONArray highlightsBn = (serverMeta != null && serverMeta.has("highlightsBn"))
                        ? serverMeta.optJSONArray("highlightsBn")
                        : (releaseMeta != null ? releaseMeta.optJSONArray("highlightsBn") : null);
                JSONArray highlightsEn = (serverMeta != null && serverMeta.has("highlightsEn"))
                        ? serverMeta.optJSONArray("highlightsEn")
                        : (releaseMeta != null ? releaseMeta.optJSONArray("highlightsEn") : null);

                boolean needsNewApk = (minNativeVersionCode > 0 && minNativeVersionCode > installedCode)
                        || (minNativeVersionCode == 0 && remoteVersionCode > installedCode);
                boolean hasNewOta = isValidHttpsUrl(otaUrl)
                        && !remoteVersion.equals(activeWebVersion)
                        && (minNativeVersionCode == 0 || installedCode >= minNativeVersionCode);

                // Prefer instant OTA whenever the installed native shell meets minNativeVersionCode.
                String updateType = "none";
                boolean available = false;
                if (needsNewApk && isValidHttpsUrl(apkUrl)) {
                    updateType = "apk";
                    available = true;
                } else if (hasNewOta) {
                    updateType = "ota";
                    available = true;
                } else if (!remoteVersion.equals(activeWebVersion) && isValidHttpsUrl(apkUrl)) {
                    updateType = "apk";
                    available = true;
                }

                String remoteApiBaseUrl = firstNonEmpty(
                        releaseMeta != null ? releaseMeta.optString("apiBaseUrl", "") : "",
                        serverMeta != null ? serverMeta.optString("apiBaseUrl", "") : ""
                );
                if (!isValidHttpsUrl(remoteApiBaseUrl)
                        || remoteApiBaseUrl.toLowerCase(Locale.US).contains("://ais-dev-")
                        || remoteApiBaseUrl.toLowerCase(Locale.US).contains("://ais-pre-")) {
                    remoteApiBaseUrl = "";
                }

                JSObject out = new JSObject();
                out.put("available", available);
                out.put("updateType", updateType);
                out.put("version", remoteVersion);
                out.put("versionCode", remoteVersionCode);
                out.put("installedVersionName", installedName);
                out.put("installedVersionCode", installedCode);
                out.put("activeWebVersion", activeWebVersion);
                out.put("otaUrl", otaUrl);
                out.put("otaSha256", otaSha256);
                out.put("apkUrl", apkUrl);
                out.put("apkSha256", apkSha256);
                out.put("titleBn", titleBn);
                out.put("titleEn", titleEn);
                if (!remoteApiBaseUrl.isEmpty()) {
                    out.put("apiBaseUrl", remoteApiBaseUrl);
                }
                if (highlightsBn != null) {
                    out.put("highlightsBn", highlightsBn);
                }
                if (highlightsEn != null) {
                    out.put("highlightsEn", highlightsEn);
                }
                out.put("canRequestInstalls", canRequestInstalls(ctx));
                call.resolve(out);
            } catch (Exception e) {
                call.reject("Update check failed: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndApplyOta(PluginCall call) {
        if (isBusy) {
            call.reject("Another update is already in progress.");
            return;
        }
        String otaUrl = call.getString("otaUrl", "");
        String version = call.getString("version", "");
        String expectedSha256 = call.getString("sha256", "");

        if (!isValidHttpsUrl(otaUrl)) {
            call.reject("Invalid OTA URL. HTTPS is required.");
            return;
        }
        String safeVersion = sanitizeSegment(version);
        if (safeVersion.isEmpty()) {
            call.reject("Invalid target version.");
            return;
        }

        isBusy = true;
        new Thread(() -> {
            File zipFile = null;
            File tmpExtractDir = null;
            try {
                Context ctx = getContext();
                File otaRoot = new File(ctx.getFilesDir(), "ota");
                if (!otaRoot.exists() && !otaRoot.mkdirs()) {
                    throw new IOException("Could not create OTA directory.");
                }

                zipFile = new File(ctx.getCacheDir(), "ota-" + safeVersion + ".zip");
                emitProgress("ota", "downloading", 0, 0, 0);
                downloadHttpsFile(otaUrl, zipFile, MAX_OTA_BYTES, "ota");

                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    emitProgress("ota", "verifying", 92, 0, 0);
                    verifySha256(zipFile, expectedSha256.trim());
                }

                emitProgress("ota", "extracting", 95, 0, 0);
                tmpExtractDir = new File(otaRoot, safeVersion + ".tmp");
                deleteRecursively(tmpExtractDir);
                if (!tmpExtractDir.mkdirs()) {
                    throw new IOException("Could not create temporary extraction folder.");
                }

                unzipSafely(zipFile, tmpExtractDir);

                File webRoot = findIndexHtmlRoot(tmpExtractDir);
                if (webRoot == null) {
                    throw new IOException("OTA bundle is missing index.html.");
                }

                File finalDir = new File(otaRoot, safeVersion);
                deleteRecursively(finalDir);
                if (!webRoot.renameTo(finalDir)) {
                    throw new IOException("Could not finalize OTA bundle directory.");
                }
                deleteRecursively(tmpExtractDir);
                tmpExtractDir = null;

                // Clean up older OTA directories to keep app storage slim
                File[] children = otaRoot.listFiles();
                if (children != null) {
                    for (File child : children) {
                        if (!child.getName().equals(safeVersion)) {
                            deleteRecursively(child);
                        }
                    }
                }

                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                        .putString(KEY_OTA_DIR, finalDir.getAbsolutePath())
                        .putString(KEY_OTA_VERSION, version)
                        .putLong(KEY_OTA_BASE_CODE, getInstalledVersionCode(ctx))
                        .apply();

                emitProgress("ota", "applying", 100, 0, 0);

                String targetPath = finalDir.getAbsolutePath();
                JSObject res = new JSObject();
                res.put("applied", true);
                res.put("version", version);
                call.resolve(res);

                Bridge bridge = getBridge();
                if (bridge != null && getActivity() != null) {
                    getActivity().runOnUiThread(() -> bridge.setServerBasePath(targetPath));
                }
            } catch (Exception e) {
                if (tmpExtractDir != null) {
                    deleteRecursively(tmpExtractDir);
                }
                emitProgress("ota", "error", 0, 0, 0);
                call.reject("OTA update failed: " + e.getMessage());
            } finally {
                if (zipFile != null && zipFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    zipFile.delete();
                }
                isBusy = false;
            }
        }).start();
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        if (isBusy) {
            call.reject("Another update is already in progress.");
            return;
        }
        String apkUrl = call.getString("apkUrl", "");
        String version = call.getString("version", "latest");
        String expectedSha256 = call.getString("sha256", "");

        if (!isValidHttpsUrl(apkUrl)) {
            call.reject("Invalid APK URL. HTTPS is required.");
            return;
        }

        isBusy = true;
        new Thread(() -> {
            try {
                Context ctx = getContext();
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("Could not create updates directory.");
                }
                File apkFile = new File(updatesDir, "BongoPathshala.apk");
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                emitProgress("apk", "downloading", 0, 0, 0);
                downloadHttpsFile(apkUrl, apkFile, MAX_APK_BYTES, "apk");

                if (apkFile.length() < 100_000L) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                    throw new IOException("Downloaded APK file is incomplete.");
                }

                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    emitProgress("apk", "verifying", 98, apkFile.length(), apkFile.length());
                    verifySha256(apkFile, expectedSha256.trim());
                }

                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit()
                        .putString(KEY_PENDING_APK_PATH, apkFile.getAbsolutePath())
                        .putString(KEY_PENDING_APK_VERSION, version)
                        .apply();

                emitProgress("apk", "ready", 100, apkFile.length(), apkFile.length());

                if (!canRequestInstalls(ctx)) {
                    openUnknownSourcesSettings(ctx);
                    JSObject res = new JSObject();
                    res.put("status", "permission_required");
                    res.put("apkReady", true);
                    call.resolve(res);
                    return;
                }

                launchApkInstaller(ctx, apkFile);
                JSObject res = new JSObject();
                res.put("status", "installer_launched");
                res.put("apkReady", true);
                call.resolve(res);
            } catch (Exception e) {
                emitProgress("apk", "error", 0, 0, 0);
                call.reject("APK update failed: " + e.getMessage());
            } finally {
                isBusy = false;
            }
        }).start();
    }

    @PluginMethod
    public void installPendingApk(PluginCall call) {
        try {
            Context ctx = getContext();
            SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String path = prefs.getString(KEY_PENDING_APK_PATH, null);
            if (path == null || path.isEmpty()) {
                JSObject out = new JSObject();
                out.put("status", "missing");
                call.resolve(out);
                return;
            }
            File apkFile = new File(path);
            if (!apkFile.isFile()) {
                JSObject out = new JSObject();
                out.put("status", "missing");
                call.resolve(out);
                return;
            }
            if (!canRequestInstalls(ctx)) {
                openUnknownSourcesSettings(ctx);
                JSObject out = new JSObject();
                out.put("status", "permission_required");
                call.resolve(out);
                return;
            }
            launchApkInstaller(ctx, apkFile);
            JSObject out = new JSObject();
            out.put("status", "installer_launched");
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Could not launch installer: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearOtaRollback(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .remove(KEY_OTA_DIR)
                .remove(KEY_OTA_VERSION)
                .remove(KEY_OTA_BASE_CODE)
                .apply();
        deleteRecursively(new File(ctx.getFilesDir(), "ota"));
        JSObject out = new JSObject();
        out.put("cleared", true);
        call.resolve(out);
        Bridge bridge = getBridge();
        if (bridge != null && getActivity() != null) {
            getActivity().runOnUiThread(() -> bridge.setServerBasePath("public"));
        }
    }

    private boolean canRequestInstalls(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return ctx.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void openUnknownSourcesSettings(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
    }

    private void launchApkInstaller(Context ctx, File apkFile) {
        Uri apkUri = FileProvider.getUriForFile(
                ctx,
                ctx.getPackageName() + ".fileprovider",
                apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
    }

    private JSONObject fetchJsonSafe(String urlStr) {
        if (!isValidHttpsUrl(urlStr)) return null;
        HttpURLConnection conn = null;
        try {
            conn = openHttpsWithRedirects(urlStr, "GET");
            if (conn.getResponseCode() != 200) return null;
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            );
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
                if (sb.length() > 200_000) break;
            }
            reader.close();
            return new JSONObject(sb.toString());
        } catch (Exception ignored) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private HttpURLConnection openHttpsWithRedirects(String initialUrl, String method) throws IOException {
        String current = initialUrl;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!isValidHttpsUrl(current)) {
                throw new SecurityException("Blocked non-HTTPS URL redirect.");
            }
            URL url = new URL(current);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod(method);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("User-Agent", "BongoPathshalaUpdater/1.0");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Redirect without Location header.");
                }
                if (location.contains("__cookie_check")) {
                    throw new IOException("Endpoint is behind private preview cookie gate.");
                }
                current = new URL(url, location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects while fetching update.");
    }

    private void downloadHttpsFile(String urlStr, File dest, long maxBytes, String kind) throws IOException {
        HttpURLConnection conn = openHttpsWithRedirects(urlStr, "GET");
        try {
            int code = conn.getResponseCode();
            if (code != HttpURLConnection.HTTP_OK) {
                if (code == HttpURLConnection.HTTP_NOT_FOUND) {
                    throw new IOException("HTTP 404 — Update file not found (GitHub repo may be private or server not yet published)");
                }
                throw new IOException("Download failed with HTTP " + code);
            }
            long total = conn.getContentLengthLong();
            if (total > maxBytes) {
                throw new IOException("Update file exceeds safe size limit.");
            }

            long downloaded = 0L;
            int lastPercent = -1;
            byte[] buf = new byte[16 * 1024];
            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(dest)) {
                int n;
                while ((n = in.read(buf)) != -1) {
                    downloaded += n;
                    if (downloaded > maxBytes) {
                        throw new IOException("Update download exceeded size limit.");
                    }
                    out.write(buf, 0, n);
                    if (total > 0) {
                        int pct = (int) Math.min(95L, (downloaded * 100L) / total);
                        if (pct != lastPercent) {
                            lastPercent = pct;
                            emitProgress(kind, "downloading", pct, downloaded, total);
                        }
                    } else if (downloaded % (256 * 1024) < n) {
                        emitProgress(kind, "downloading", -1, downloaded, -1);
                    }
                }
                out.flush();
            }
        } finally {
            conn.disconnect();
        }
    }

    private void verifySha256(File file, String expectedHex) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[16 * 1024];
        try (InputStream in = new FileInputStream(file)) {
            int n;
            while ((n = in.read(buf)) != -1) {
                digest.update(buf, 0, n);
            }
        }
        StringBuilder sb = new StringBuilder();
        for (byte b : digest.digest()) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        String actualHex = sb.toString();
        if (!actualHex.equalsIgnoreCase(expectedHex)) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            throw new SecurityException("Checksum verification failed for downloaded update.");
        }
    }

    private void unzipSafely(File zipFile, File destDir) throws IOException {
        String destCanonical = destDir.getCanonicalPath() + File.separator;
        long totalExtracted = 0L;
        int fileCount = 0;
        byte[] buf = new byte[16 * 1024];

        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                fileCount++;
                if (fileCount > 5000) {
                    throw new SecurityException("OTA archive contains too many entries.");
                }
                File target = new File(destDir, entry.getName());
                String targetCanonical = target.getCanonicalPath();
                if (!targetCanonical.startsWith(destCanonical) && !targetCanonical.equals(destDir.getCanonicalPath())) {
                    throw new SecurityException("Blocked unsafe path in OTA zip: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!target.isDirectory() && !target.mkdirs()) {
                        throw new IOException("Failed to create dir: " + target);
                    }
                } else {
                    File parent = target.getParentFile();
                    if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
                        throw new IOException("Failed to create parent dir: " + parent);
                    }
                    try (FileOutputStream fos = new FileOutputStream(target)) {
                        int n;
                        while ((n = zis.read(buf)) != -1) {
                            totalExtracted += n;
                            if (totalExtracted > 120L * 1024L * 1024L) {
                                throw new IOException("OTA archive extracted size exceeded limit.");
                            }
                            fos.write(buf, 0, n);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private File findIndexHtmlRoot(File extractedDir) {
        if (new File(extractedDir, "index.html").isFile()) {
            return extractedDir;
        }
        File[] children = extractedDir.listFiles();
        if (children != null) {
            for (File child : children) {
                if (child.isDirectory() && new File(child, "index.html").isFile()) {
                    return child;
                }
            }
        }
        return null;
    }

    private void emitProgress(String kind, String stage, int percent, long bytesDownloaded, long totalBytes) {
        JSObject data = new JSObject();
        data.put("kind", kind);
        data.put("stage", stage);
        data.put("percent", percent);
        data.put("bytesDownloaded", bytesDownloaded);
        data.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", data);
    }

    private static boolean isValidHttpsUrl(String url) {
        if (url == null) return false;
        String trimmed = url.trim().toLowerCase(Locale.US);
        return trimmed.startsWith("https://");
    }

    private static String firstNonEmpty(String... values) {
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) {
                return v.trim();
            }
        }
        return "";
    }

    private static String sanitizeSegment(String raw) {
        if (raw == null) return "";
        return raw.replaceAll("[^a-zA-Z0-9._-]", "");
    }

    private static void deleteRecursively(File f) {
        if (f == null || !f.exists()) return;
        File[] children = f.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }
}
