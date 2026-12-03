package com.salonbook.pro

// All calls occur on the UI thread. A cancelled request cannot restore visible state.
internal class StagingAttemptState {
    private var generation = 0L
    private var active = false
    fun begin(): Long? {
        if (active) return null
        active = true
        return ++generation
    }
    fun cancel() { generation++; active = false }
    fun complete(attempt: Long): Boolean {
        if (!active || attempt != generation) return false
        active = false
        return true
    }
}
