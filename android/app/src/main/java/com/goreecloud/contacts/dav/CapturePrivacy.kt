package com.goreecloud.contacts.dav

/** No contact data or credentials are persisted. This is an installation-local preference. */
object CapturePrivacy {
    const val PREFERENCES = "capture_privacy"
    const val BLOCK_CAPTURE = "block_capture"
    const val DEFAULT_BLOCK_CAPTURE = false

    /** Authentication always takes precedence over the user's capture preference. */
    fun shouldSecure(signedIn: Boolean, blockCapture: Boolean): Boolean =
        !signedIn || blockCapture
}
