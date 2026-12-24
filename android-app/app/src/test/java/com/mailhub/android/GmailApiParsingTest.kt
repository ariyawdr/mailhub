package com.mailhub.android

import com.mailhub.android.data.ComposeDraft
import com.mailhub.android.data.GmailApiClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class GmailApiParsingTest {

    @Test
    fun roundTripsBase64UrlUtf8Persian() {
        val original = "سلام MailHub — تست پیام فارسی 123"
        val encoded = GmailApiClient.encodeBase64Url(original.toByteArray(Charsets.UTF_8))
        val decoded = String(GmailApiClient.decodeBase64Url(encoded), Charsets.UTF_8)
        assertEquals(original, decoded)
    }

    @Test
    fun parsesSenderHeaderVariants() {
        val (name1, email1) = GmailApiClient.parseSenderHeader("\"Ariya Dev\" <ariya@example.com>")
        assertEquals("Ariya Dev", name1)
        assertEquals("ariya@example.com", email1)

        val (name2, email2) = GmailApiClient.parseSenderHeader("info@company.com")
        assertEquals("info", name2)
        assertEquals("info@company.com", email2)
    }

    @Test
    fun buildsRfc2822MessageWithUtf8Subject() {
        val raw = GmailApiClient.buildRfc2822Message(
            fromEmail = "me@gmail.com",
            draft = ComposeDraft(
                to = "team@company.com",
                cc = "lead@company.com",
                subject = "پاسخ: گزارش روزانه",
                body = "سلام، فایل بررسی شد.",
                inReplyTo = "<abc@mail.gmail.com>"
            )
        )
        assertTrue(raw.contains("From: me@gmail.com"))
        assertTrue(raw.contains("To: team@company.com"))
        assertTrue(raw.contains("Cc: lead@company.com"))
        assertTrue(raw.contains("Subject: =?UTF-8?B?"))
        assertTrue(raw.contains("In-Reply-To: <abc@mail.gmail.com>"))
        assertTrue(raw.contains("سلام، فایل بررسی شد."))
    }
}
