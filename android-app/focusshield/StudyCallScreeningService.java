package com.bongopathshala.app.focusshield;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.telecom.Call;
import android.telecom.CallScreeningService;

import androidx.annotation.RequiresApi;

import java.util.concurrent.ConcurrentHashMap;

/**
 * Real Android CallScreeningService that silences/rejects incoming calls during
 * an active Focus Shield session — EXCEPT emergency repeated callers who ring
 * at least 2 times within 3 minutes from the same number.
 */
@RequiresApi(api = Build.VERSION_CODES.N)
public class StudyCallScreeningService extends CallScreeningService {

    public static final String PREFS_NAME = "bp_focus_shield";
    public static final String KEY_ENDS_AT_MS = "ends_at_ms";
    public static final String KEY_BLOCK_CALLS = "block_calls";
    private static final long THREE_MINUTES_MS = 3L * 60L * 1000L;
    private static final ConcurrentHashMap<String, Long> RECENT_CALL_MAP = new ConcurrentHashMap<>();

    @Override
    public void onScreenCall(Call.Details callDetails) {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long endsAtMs = prefs.getLong(KEY_ENDS_AT_MS, 0L);
        boolean blockCalls = prefs.getBoolean(KEY_BLOCK_CALLS, false);

        if (!blockCalls || System.currentTimeMillis() >= endsAtMs) {
            respondToCall(callDetails, new CallResponse.Builder().build());
            return;
        }

        Uri handle = callDetails.getHandle();
        String number = handle != null && handle.getSchemeSpecificPart() != null
                ? handle.getSchemeSpecificPart().trim()
                : "";
        long now = System.currentTimeMillis();
        Long lastCallAt = number.isEmpty() ? null : RECENT_CALL_MAP.get(number);
        if (!number.isEmpty()) {
            RECENT_CALL_MAP.put(number, now);
        }

        boolean isRepeatedEmergency = lastCallAt != null && lastCallAt > 0L && (now - lastCallAt) <= THREE_MINUTES_MS;

        if (isRepeatedEmergency) {
            respondToCall(
                    callDetails,
                    new CallResponse.Builder()
                            .setDisallowCall(false)
                            .setSilenceCall(false)
                            .build()
            );
        } else {
            respondToCall(
                    callDetails,
                    new CallResponse.Builder()
                            .setDisallowCall(true)
                            .setRejectCall(true)
                            .setSkipCallLog(false)
                            .setSkipNotification(true)
                            .build()
            );
        }
    }
}
