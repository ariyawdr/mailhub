package com.mailhub.android.data

enum class AppLanguage(val code: String, val isRtl: Boolean) {
    FA("fa", true),
    EN("en", false);

    companion object {
        fun fromCode(code: String?): AppLanguage =
            if (code == "en") EN else FA
    }
}

enum class ThemeMode(val code: String) {
    SYSTEM("system"),
    LIGHT("light"),
    DARK("dark");

    companion object {
        fun fromCode(code: String?): ThemeMode = when (code) {
            "light" -> LIGHT
            "dark" -> DARK
            else -> SYSTEM
        }
    }
}

enum class AuthMode(val code: String) {
    GMAIL_OAUTH("gmail_oauth"),
    IMAP_SMTP("imap_smtp");

    companion object {
        fun fromCode(code: String?): AuthMode =
            if (code == "gmail_oauth") GMAIL_OAUTH else IMAP_SMTP
    }
}

enum class LinkKind(val code: String) {
    LOGIN("login"),
    VERIFY("verify"),
    SIGNUP("signup"),
    RESET("reset"),
    GENERAL("general")
}

data class ExtractedLink(
    val url: String,
    val domain: String,
    val kind: LinkKind,
    val labelHint: String
)

data class AccountCredentials(
    val id: String,
    val email: String,
    val displayName: String,
    val authMode: AuthMode,
    val colorHex: Long,
    // Gmail OAuth 2.0
    val clientId: String = "",
    val accessToken: String = "",
    val refreshToken: String = "",
    val expiresAtEpochSec: Long = 0L,
    // IMAP / SMTP (Gmail App Password or custom work email)
    val password: String = "",
    val imapHost: String = "imap.gmail.com",
    val imapPort: Int = 993,
    val smtpHost: String = "smtp.gmail.com",
    val smtpPort: Int = 465,
    val useSsl: Boolean = true
)

data class MailLabel(
    val id: String,
    val name: String,
    val unreadCount: Int = 0,
    val totalCount: Int = 0,
    val isSystem: Boolean = false
)

data class AttachmentMeta(
    val id: String,
    val partNumber: Int = -1,
    val filename: String,
    val mimeType: String,
    val sizeBytes: Long
)

data class MailSummary(
    val id: String,
    val threadId: String,
    val accountId: String,
    val folderId: String,
    val senderName: String,
    val senderEmail: String,
    val subject: String,
    val snippet: String,
    val receivedAtMillis: Long,
    val isUnread: Boolean,
    val isStarred: Boolean,
    val hasAttachments: Boolean,
    val otpCode: String? = null,
    val actionLinks: List<ExtractedLink> = emptyList()
)

data class MailDetail(
    val summary: MailSummary,
    val to: String,
    val cc: String,
    val textBody: String,
    val htmlBody: String?,
    val labels: List<String>,
    val attachments: List<AttachmentMeta>,
    val messageIdHeader: String? = null,
    val referencesHeader: String? = null
)

data class MailPage(
    val messages: List<MailSummary>,
    val nextPageToken: String? = null
)

data class ComposeDraft(
    val to: String,
    val cc: String = "",
    val subject: String,
    val body: String,
    val inReplyTo: String? = null,
    val references: String? = null,
    val threadId: String? = null
)
