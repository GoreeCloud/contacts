package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test

class CapturePrivacyTest {
    @Test fun defaultAllowsSignedInCapture() {
        assertFalse(CapturePrivacy.DEFAULT_BLOCK_CAPTURE)
        assertFalse(CapturePrivacy.shouldSecure(true,CapturePrivacy.DEFAULT_BLOCK_CAPTURE))
    }
    @Test fun signInIsAlwaysProtected() {
        assertTrue(CapturePrivacy.shouldSecure(false,false))
        assertTrue(CapturePrivacy.shouldSecure(false,true))
    }
    @Test fun signedInPreferenceCanBeChangedBothWays() {
        assertTrue(CapturePrivacy.shouldSecure(true,true))
        assertFalse(CapturePrivacy.shouldSecure(true,false))
        assertTrue(CapturePrivacy.shouldSecure(false,false))
    }
}
