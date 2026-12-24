package com.mailhub.android

import com.mailhub.android.data.LinkKind
import com.mailhub.android.data.OtpLinkExtractor
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OtpLinkExtractorTest {

    @Test
    fun extractsEnglishOtpCode() {
        val code = OtpLinkExtractor.extractOtp(
            subject = "Your verification code",
            snippet = "Use security code: 482913 to finish signing in."
        )
        assertEquals("482913", code)
    }

    @Test
    fun extractsPersianOtpCodeWithPersianDigits() {
        val code = OtpLinkExtractor.extractOtp(
            subject = "کد ورود به حساب",
            snippet = "کد تأیید شما: ۷۳۹۱۲۴ می‌باشد."
        )
        assertEquals("739124", code)
    }

    @Test
    fun returnsNullWhenNoOtpPresent() {
        val code = OtpLinkExtractor.extractOtp(
            subject = "Meeting tomorrow",
            snippet = "Let us meet at 10 AM in room 302."
        )
        assertNull(code)
    }

    @Test
    fun classifiesActionLinksWithoutContextBleed() {
        val links = OtpLinkExtractor.extractLinks(
            subject = "Sign in",
            snippet = "Read docs at https://example.com/docs, login: https://app.example.com/auth/login?t=1"
        )
        val docs = links.first { it.url == "https://example.com/docs" }
        val login = links.first { it.url == "https://app.example.com/auth/login?t=1" }
        assertEquals(LinkKind.GENERAL, docs.kind)
        assertEquals(LinkKind.LOGIN, login.kind)
        assertEquals("login", login.labelHint)
        assertTrue(links.first().kind == LinkKind.LOGIN)
    }
}
