package com.mailhub.android.data

import java.util.UUID

/**
 * Unified mail repository routing requests to either Gmail REST API v1 (OAuth 2.0)
 * or IMAPS/SMTPS (Gmail App Password / custom work email).
 */
class MailRepository(private val store: SecureStore) {

    private val accountColors = listOf(
        0xFF1A73E8L, // Google Blue
        0xFF0F9D58L, // Emerald
        0xFFE37400L, // Amber
        0xFF9334E6L, // Purple
        0xFFD93025L  // Crimson
    )

    private fun pickColor(): Long {
        val count = store.getAccounts().size
        return accountColors[count % accountColors.size]
    }

    suspend fun ensureFreshAccount(account: AccountCredentials): AccountCredentials {
        if (account.authMode != AuthMode.GMAIL_OAUTH) return account
        val nowSec = System.currentTimeMillis() / 1000L
        if (account.accessToken.isNotBlank() && account.expiresAtEpochSec > nowSec + 30L) {
            return account
        }
        val refreshed = OAuthManager.refreshToken(account)
        val updated = account.copy(
            accessToken = refreshed.accessToken,
            refreshToken = refreshed.refreshToken ?: account.refreshToken,
            expiresAtEpochSec = refreshed.expiresAtEpochSec
        )
        store.upsertAccount(updated)
        return updated
    }

    suspend fun completeOAuthSignIn(code: String, state: String): AccountCredentials {
        val pending = store.consumePendingOAuth()
            ?: throw IllegalStateException("No pending OAuth sign-in request.")
        val (expectedState, codeVerifier, clientId) = pending
        if (state != expectedState) {
            throw IllegalStateException("OAuth state mismatch. Please try again.")
        }
        val tokens = OAuthManager.exchangeCode(clientId, code, codeVerifier)
        val api = GmailApiClient(tokens.accessToken)
        val email = api.fetchProfileEmail()
        val account = AccountCredentials(
            id = "oauth_${email.hashCode().toUInt()}",
            email = email,
            displayName = email.substringBefore('@'),
            authMode = AuthMode.GMAIL_OAUTH,
            colorHex = pickColor(),
            clientId = clientId,
            accessToken = tokens.accessToken,
            refreshToken = tokens.refreshToken.orEmpty(),
            expiresAtEpochSec = tokens.expiresAtEpochSec
        )
        store.upsertAccount(account)
        store.activeAccountId = account.id
        return account
    }

    suspend fun connectImapAccount(
        email: String,
        password: String,
        displayName: String,
        imapHost: String,
        imapPort: Int,
        smtpHost: String,
        smtpPort: Int
    ): AccountCredentials {
        val cleanEmail = email.trim().lowercase()
        val account = AccountCredentials(
            id = "imap_${UUID.randomUUID().toString().take(8)}",
            email = cleanEmail,
            displayName = displayName.trim().ifBlank { cleanEmail.substringBefore('@') },
            authMode = AuthMode.IMAP_SMTP,
            colorHex = pickColor(),
            password = password.replace(" ", "").trim(),
            imapHost = imapHost.trim(),
            imapPort = imapPort,
            smtpHost = smtpHost.trim(),
            smtpPort = smtpPort,
            useSsl = true
        )
        ImapSmtpClient(account).verifyConnection()
        store.upsertAccount(account)
        store.activeAccountId = account.id
        return account
    }

    suspend fun fetchLabels(account: AccountCredentials): List<MailLabel> {
        val fresh = ensureFreshAccount(account)
        return when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken).fetchLabels()
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).fetchLabels()
        }
    }

    suspend fun fetchMessages(
        account: AccountCredentials,
        labelId: String,
        query: String = "",
        pageToken: String? = null
    ): MailPage {
        val fresh = ensureFreshAccount(account)
        val page = when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken)
                .fetchMessages(fresh.id, labelId, query, pageToken)
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh)
                .fetchMessages(fresh.id, labelId, query, pageToken)
        }
        if (pageToken == null && query.isBlank()) {
            store.cacheMessages(fresh.id, labelId, page.messages)
        }
        return page
    }

    suspend fun fetchDetail(account: AccountCredentials, folderId: String, messageId: String): MailDetail {
        val fresh = ensureFreshAccount(account)
        return when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken)
                .fetchMessageDetail(fresh.id, folderId, messageId)
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh)
                .fetchMessageDetail(fresh.id, folderId, messageId)
        }
    }

    suspend fun downloadAttachment(
        account: AccountCredentials,
        folderId: String,
        messageId: String,
        attachment: AttachmentMeta
    ): ByteArray {
        val fresh = ensureFreshAccount(account)
        return when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken)
                .downloadAttachment(messageId, attachment.id)
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh)
                .downloadAttachment(folderId, messageId, attachment.partNumber)
        }
    }

    suspend fun setRead(account: AccountCredentials, folderId: String, messageId: String, read: Boolean) {
        val fresh = ensureFreshAccount(account)
        when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken).modifyLabels(
                messageId,
                addLabels = if (read) emptyList() else listOf("UNREAD"),
                removeLabels = if (read) listOf("UNREAD") else emptyList()
            )
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).setRead(folderId, messageId, read)
        }
    }

    suspend fun setStarred(account: AccountCredentials, folderId: String, messageId: String, starred: Boolean) {
        val fresh = ensureFreshAccount(account)
        when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken).modifyLabels(
                messageId,
                addLabels = if (starred) listOf("STARRED") else emptyList(),
                removeLabels = if (starred) emptyList() else listOf("STARRED")
            )
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).setStarred(folderId, messageId, starred)
        }
    }

    suspend fun archive(account: AccountCredentials, folderId: String, messageId: String) {
        val fresh = ensureFreshAccount(account)
        when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken)
                .modifyLabels(messageId, emptyList(), listOf("INBOX"))
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).archiveMessage(folderId, messageId)
        }
    }

    suspend fun delete(account: AccountCredentials, folderId: String, messageId: String) {
        val fresh = ensureFreshAccount(account)
        when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken).trashMessage(messageId)
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).deleteMessage(folderId, messageId)
        }
    }

    suspend fun send(account: AccountCredentials, draft: ComposeDraft) {
        val fresh = ensureFreshAccount(account)
        when (fresh.authMode) {
            AuthMode.GMAIL_OAUTH -> GmailApiClient(fresh.accessToken).sendMessage(fresh.email, draft)
            AuthMode.IMAP_SMTP -> ImapSmtpClient(fresh).sendMessage(draft)
        }
    }
}
