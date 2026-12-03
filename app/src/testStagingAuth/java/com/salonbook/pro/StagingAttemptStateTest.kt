package com.salonbook.pro

import org.junit.Assert.*
import org.junit.Test

class StagingAttemptStateTest {
    @Test fun duplicateTapCannotStartSecondRequest() {
        val state = StagingAttemptState()
        val first = state.begin()!!
        assertNull(state.begin())
        assertTrue(state.complete(first))
        assertFalse(state.complete(first))
        assertNotNull(state.begin())
    }
    @Test fun cancelledResultCannotRestoreScreen() {
        val state = StagingAttemptState()
        val first = state.begin()!!
        state.cancel()
        assertFalse(state.complete(first))
        val next = state.begin()!!
        assertFalse(state.complete(first))
        assertTrue(state.complete(next))
    }
    @Test fun repeatedCancellationIsSafe() {
        val state = StagingAttemptState()
        val first = state.begin()!!
        state.cancel()
        state.cancel()
        assertFalse(state.complete(first))
        assertNotNull(state.begin())
    }
}
