package com.bongopathshala.app.native

import android.content.Context
import android.telecom.Call
import android.telecom.CallScreeningService
import java.util.concurrent.ConcurrentHashMap

/**
 * Real Android CallScreeningService that silences/rejects incoming calls during
 * an active Focus Shield session — EXCEPT emergency repeated callers who ring
 * at least 2 times within 3 minutes from the same number!
 */
class StudyCallScreeningService : CallScreeningService() {

    override fun onScreenCall(callDetails: Call.Details) {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val endsAtMs = prefs.getLong(KEY_ENDS_AT_MS, 0L)
        val blockCalls = prefs.getBoolean(KEY_BLOCK_CALLS, false)

        if (!blockCalls || System.currentTimeMillis() >= endsAtMs) {
            respondToCall(callDetails, CallResponse.Builder().build())
            return
        }

        val number = callDetails.handle?.schemeSpecificPart?.trim().orEmpty()
        val now = System.currentTimeMillis()
        val lastCallAt = recentCallMap[number] ?: 0L
        recentCallMap[number] = now

        // Allow if the same caller calls again within 3 minutes (emergency repeat!)
        val isRepeatedEmergency = number.isNotEmpty() && lastCallAt > 0L && (now - lastCallAt) <= THREE_MINUTES_MS

        if (isRepeatedEmergency) {
            respondToCall(
                callDetails,
                CallResponse.Builder()
                    .setDisallowCall(false)
                    .setSilenceCall(false)
                    .build()
            )
        } else {
            respondToCall(
                callDetails,
                CallResponse.Builder()
                    .setDisallowCall(true)
                    .setRejectCall(true)
                    .setSkipCallLog(false)
                    .setSkipNotification(true)
                    .build()
            )
        }
    }

    companion object {
        const val PREFS_NAME = "bp_focus_shield"
        const val KEY_ENDS_AT_MS = "ends_at_ms"
        const val KEY_BLOCK_CALLS = "block_calls"
        private const val THREE_MINUTES_MS = 3 * 60 * 1000L
        private val recentCallMap = ConcurrentHashMap<String, Long>()
    }
}
