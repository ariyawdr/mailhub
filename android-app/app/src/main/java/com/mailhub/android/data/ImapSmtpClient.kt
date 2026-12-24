package com.mailhub.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.util.Properties
import javax.mail.Flags
import javax.mail.Folder
import javax.mail.Message
import javax.mail.MessagingException
import javax.mail.Multipart
import javax.mail.Part
import javax.mail.Session
import javax.mail.Store
import javax.mail.Transport
import javax.mail.UIDFolder
import javax.mail.internet.InternetAddress
import javax.mail.internet.MimeMessage
import javax.mail.internet.MimeUtility
import javax.mail.search.OrTerm
import javax.mail.search.SubjectTerm
import javax.mail.search.FromStringTerm
import javax.mail.search.BodyTerm

/**
 * Clean IMAPS / SMTPS client for Gmail (with App Password) and custom work mailboxes (info@company.com).
 * Zero Google Cloud Console configuration required.
 */
class ImapSmtpClient(private val account: AccountCredentials) {

    private fun imapSession(): Session {
        val props = Properties().apply {
            put("mail.store.protocol", "imaps")
            put("mail.imaps.host", account.imapHost)
            put("mail.imaps.port", account.imapPort.toString())
            put("mail.imaps.ssl.enable", account.useSsl.toString())
            put("mail.imaps.connectiontimeout", "15000")
            put("mail.imaps.timeout", "25000")
            put("mail.imaps.writetimeout", "25000")
            put("mail.mime.address.strict", "false")
        }
        return Session.getInstance(props)
    }

    private fun smtpSession(): Session {
        val useSsl = account.smtpPort == 465
        val props = Properties().apply {
            put("mail.transport.protocol", "smtp")
            put("mail.smtp.host", account.smtpHost)
            put("mail.smtp.port", account.smtpPort.toString())
            put("mail.smtp.auth", "true")
            put("mail.smtp.connectiontimeout", "15000")
            put("mail.smtp.timeout", "25000")
            if (useSsl) {
                put("mail.smtp.ssl.enable", "true")
            } else {
                put("mail.smtp.starttls.enable", "true")
            }
        }
        return Session.getInstance(props)
    }

    private inline fun <T> withStore(block: (Store) -> T): T {
        val store = imapSession().getStore("imaps")
        return try {
            store.connect(account.imapHost, account.imapPort, account.email, account.password)
            block(store)
        } finally {
            runCatching { store.close() }
        }
    }

    suspend fun verifyConnection(): String = withContext(Dispatchers.IO) {
        withStore { store ->
            val inbox = store.getFolder("INBOX")
            inbox.open(Folder.READ_ONLY)
            val count = inbox.messageCount
            inbox.close(false)
            "OK ($count messages)"
        }
    }

    suspend fun fetchLabels(): List<MailLabel> = withContext(Dispatchers.IO) {
        withStore { store ->
            val all = store.defaultFolder.list("*")
            val results = ArrayList<MailLabel>()
            for (f in all) {
                if ((f.type and Folder.HOLDS_MESSAGES) == 0) continue
                val unread = runCatching { f.unreadMessageCount }.getOrDefault(0)
                val total = runCatching { f.messageCount }.getOrDefault(0)
                val isSys = f.fullName.equals("INBOX", true) || f.fullName.startsWith("[Gmail]/")
                results.add(
                    MailLabel(
                        id = f.fullName,
                        name = f.fullName.removePrefix("[Gmail]/"),
                        unreadCount = unread.coerceAtLeast(0),
                        totalCount = total.coerceAtLeast(0),
                        isSystem = isSys
                    )
                )
            }
            val sys = results.filter { it.isSystem }.sortedBy {
                when {
                    it.id.equals("INBOX", true) -> 0
                    it.id.contains("Starred", true) -> 1
                    it.id.contains("Sent", true) -> 2
                    it.id.contains("Draft", true) -> 3
                    it.id.contains("All Mail", true) -> 4
                    it.id.contains("Spam", true) -> 5
                    it.id.contains("Trash", true) -> 6
                    else -> 7
                }
            }
            val custom = results.filterNot { it.isSystem }.sortedBy { it.name.lowercase() }
            sys + custom
        }
    }

    suspend fun fetchMessages(
        accountId: String,
        folderId: String,
        query: String = "",
        pageToken: String? = null,
        pageSize: Int = 25
    ): MailPage = withContext(Dispatchers.IO) {
        withStore { store ->
            val folder = store.getFolder(folderId.ifBlank { "INBOX" })
            if (!folder.exists()) return@withStore MailPage(emptyList(), null)
            folder.open(Folder.READ_ONLY)
            val uidFolder = folder as? UIDFolder
            try {
                val allMsgs: Array<Message> = if (query.isNotBlank()) {
                    val q = query.trim()
                    val term = OrTerm(arrayOf(SubjectTerm(q), FromStringTerm(q), BodyTerm(q)))
                    folder.search(term)
                } else {
                    val total = folder.messageCount
                    if (total <= 0) return@withStore MailPage(emptyList(), null)
                    val offset = pageToken?.toIntOrNull() ?: 0
                    val end = (total - offset).coerceAtLeast(1)
                    val start = (end - pageSize + 1).coerceAtLeast(1)
                    folder.getMessages(start, end)
                }

                val reversed = allMsgs.reversed()
                val items = reversed.take(pageSize).map { msg ->
                    val uid = uidFolder?.getUID(msg)?.toString() ?: msg.messageNumber.toString()
                    toSummary(accountId, folderId, uid, msg)
                }

                val nextToken = if (query.isBlank()) {
                    val offset = pageToken?.toIntOrNull() ?: 0
                    val newOffset = offset + pageSize
                    if (newOffset < folder.messageCount) newOffset.toString() else null
                } else {
                    null
                }
                MailPage(items, nextToken)
            } finally {
                runCatching { folder.close(false) }
            }
        }
    }

    suspend fun fetchMessageDetail(accountId: String, folderId: String, uidStr: String): MailDetail =
        withContext(Dispatchers.IO) {
            withStore { store ->
                val folder = store.getFolder(folderId.ifBlank { "INBOX" })
                folder.open(Folder.READ_ONLY)
                val uidFolder = folder as? UIDFolder
                try {
                    val msg = uidStr.toLongOrNull()?.let { uid ->
                        uidFolder?.getMessageByUID(uid)
                    } ?: folder.getMessage(uidStr.toIntOrNull() ?: 1)

                    val acc = PartAccumulator()
                    extractPart(msg, acc)
                    val plain = acc.text.joinToString("\n\n").trim()
                        .ifBlank { stripHtml(acc.html.joinToString("\n")) }
                    val html = acc.html.joinToString("\n").trim().ifBlank { null }
                    val summary = toSummary(accountId, folderId, uidStr, msg, bodyForSnippet = plain)
                    val to = msg.getRecipients(Message.RecipientType.TO)?.joinToString(", ") { decodeAddr(it.toString()) }.orEmpty()
                    val cc = msg.getRecipients(Message.RecipientType.CC)?.joinToString(", ") { decodeAddr(it.toString()) }.orEmpty()
                    val msgIdHeader = msg.getHeader("Message-ID")?.firstOrNull()
                    val refs = msg.getHeader("References")?.firstOrNull()

                    MailDetail(
                        summary = summary.copy(hasAttachments = acc.attachments.isNotEmpty()),
                        to = to,
                        cc = cc,
                        textBody = plain,
                        htmlBody = html,
                        labels = listOf(folder.name),
                        attachments = acc.attachments,
                        messageIdHeader = msgIdHeader,
                        referencesHeader = refs
                    )
                } finally {
                    runCatching { folder.close(false) }
                }
            }
        }

    suspend fun downloadAttachment(folderId: String, uidStr: String, partNumber: Int): ByteArray =
        withContext(Dispatchers.IO) {
            withStore { store ->
                val folder = store.getFolder(folderId.ifBlank { "INBOX" })
                folder.open(Folder.READ_ONLY)
                val uidFolder = folder as? UIDFolder
                try {
                    val msg = uidStr.toLongOrNull()?.let { uidFolder?.getMessageByUID(it) }
                        ?: folder.getMessage(uidStr.toInt())
                    val acc = PartAccumulator()
                    extractPart(msg, acc, collectBytes = true)
                    acc.attachmentBytes[partNumber] ?: throw IllegalStateException("Attachment not found")
                } finally {
                    runCatching { folder.close(false) }
                }
            }
        }

    suspend fun setRead(folderId: String, uidStr: String, read: Boolean) = withContext(Dispatchers.IO) {
        updateFlag(folderId, uidStr, Flags.Flag.SEEN, read)
    }

    suspend fun setStarred(folderId: String, uidStr: String, starred: Boolean) = withContext(Dispatchers.IO) {
        updateFlag(folderId, uidStr, Flags.Flag.FLAGGED, starred)
    }

    suspend fun deleteMessage(folderId: String, uidStr: String) = withContext(Dispatchers.IO) {
        withStore { store ->
            val folder = store.getFolder(folderId.ifBlank { "INBOX" })
            folder.open(Folder.READ_WRITE)
            val uidFolder = folder as? UIDFolder
            try {
                val msg = uidStr.toLongOrNull()?.let { uidFolder?.getMessageByUID(it) }
                    ?: return@withStore
                val trash = runCatching { store.getFolder("[Gmail]/Trash") }.getOrNull()
                if (trash != null && trash.exists() && !folderId.equals("[Gmail]/Trash", true)) {
                    folder.copyMessages(arrayOf(msg), trash)
                }
                msg.setFlag(Flags.Flag.DELETED, true)
                folder.expunge()
            } finally {
                runCatching { folder.close(true) }
            }
        }
    }

    suspend fun archiveMessage(folderId: String, uidStr: String) = withContext(Dispatchers.IO) {
        withStore { store ->
            val folder = store.getFolder(folderId.ifBlank { "INBOX" })
            folder.open(Folder.READ_WRITE)
            val uidFolder = folder as? UIDFolder
            try {
                val msg = uidStr.toLongOrNull()?.let { uidFolder?.getMessageByUID(it) }
                    ?: return@withStore
                val allMail = runCatching { store.getFolder("[Gmail]/All Mail") }.getOrNull()
                    ?: runCatching { store.getFolder("Archive") }.getOrNull()
                if (allMail != null && allMail.exists()) {
                    folder.copyMessages(arrayOf(msg), allMail)
                }
                msg.setFlag(Flags.Flag.DELETED, true)
                folder.expunge()
            } finally {
                runCatching { folder.close(true) }
            }
        }
    }

    suspend fun sendMessage(draft: ComposeDraft) = withContext(Dispatchers.IO) {
        val session = smtpSession()
        val message = MimeMessage(session).apply {
            setFrom(InternetAddress(account.email, account.displayName, "UTF-8"))
            setRecipients(Message.RecipientType.TO, InternetAddress.parse(draft.to.trim()))
            if (draft.cc.isNotBlank()) {
                setRecipients(Message.RecipientType.CC, InternetAddress.parse(draft.cc.trim()))
            }
            setSubject(draft.subject, "UTF-8")
            setText(draft.body, "UTF-8")
            if (!draft.inReplyTo.isNullOrBlank()) {
                setHeader("In-Reply-To", draft.inReplyTo)
            }
            if (!draft.references.isNullOrBlank()) {
                setHeader("References", draft.references)
            }
        }
        val transport: Transport = session.getTransport("smtp")
        try {
            transport.connect(account.smtpHost, account.smtpPort, account.email, account.password)
            transport.sendMessage(message, message.allRecipients)
        } finally {
            runCatching { transport.close() }
        }
    }

    private fun updateFlag(folderId: String, uidStr: String, flag: Flags.Flag, value: Boolean) {
        withStore { store ->
            val folder = store.getFolder(folderId.ifBlank { "INBOX" })
            folder.open(Folder.READ_WRITE)
            val uidFolder = folder as? UIDFolder
            try {
                val msg = uidStr.toLongOrNull()?.let { uidFolder?.getMessageByUID(it) }
                    ?: return@withStore
                msg.setFlag(flag, value)
            } finally {
                runCatching { folder.close(false) }
            }
        }
    }

    private fun toSummary(
        accountId: String,
        folderId: String,
        uid: String,
        msg: Message,
        bodyForSnippet: String = ""
    ): MailSummary {
        val fromAddr = runCatching { msg.from?.firstOrNull() }.getOrNull() as? InternetAddress
        val senderEmail = fromAddr?.address.orEmpty()
        val senderName = runCatching {
            fromAddr?.personal?.let { MimeUtility.decodeText(it) }
        }.getOrNull().orEmpty().ifBlank { senderEmail.substringBefore('@').ifBlank { "Unknown" } }
        val subject = runCatching { msg.subject?.let { MimeUtility.decodeText(it) } }.getOrNull()
            .orEmpty().ifBlank { "(No subject)" }
        val snippetSource = bodyForSnippet.ifBlank { runCatching { quickPreview(msg) }.getOrDefault("") }
        val snippet = snippetSource.replace(Regex("""\s+"""), " ").trim().take(180)
        val received = msg.receivedDate?.time ?: msg.sentDate?.time ?: System.currentTimeMillis()
        val isUnread = !msg.isSet(Flags.Flag.SEEN)
        val isStarred = msg.isSet(Flags.Flag.FLAGGED)
        val hasAttach = runCatching { hasAttachment(msg) }.getOrDefault(false)

        return MailSummary(
            id = uid,
            threadId = uid,
            accountId = accountId,
            folderId = folderId,
            senderName = senderName,
            senderEmail = senderEmail,
            subject = subject,
            snippet = snippet,
            receivedAtMillis = received,
            isUnread = isUnread,
            isStarred = isStarred,
            hasAttachments = hasAttach,
            otpCode = OtpLinkExtractor.extractOtp(subject, snippetSource),
            actionLinks = OtpLinkExtractor.extractLinks(subject, snippetSource)
        )
    }

    private fun quickPreview(part: Part): String {
        return try {
            when {
                part.isMimeType("text/plain") -> (part.content as? String).orEmpty().take(500)
                part.isMimeType("text/html") -> stripHtml((part.content as? String).orEmpty()).take(500)
                part.isMimeType("multipart/*") -> {
                    val mp = part.content as Multipart
                    for (i in 0 until mp.count) {
                        val txt = quickPreview(mp.getBodyPart(i))
                        if (txt.isNotBlank()) return txt
                    }
                    ""
                }
                else -> ""
            }
        } catch (_: MessagingException) {
            ""
        }
    }

    private fun hasAttachment(part: Part): Boolean {
        if (Part.ATTACHMENT.equals(part.disposition, ignoreCase = true) || !part.fileName.isNullOrBlank()) {
            return true
        }
        if (part.isMimeType("multipart/*")) {
            val mp = part.content as Multipart
            for (i in 0 until mp.count) {
                if (hasAttachment(mp.getBodyPart(i))) return true
            }
        }
        return false
    }

    private class PartAccumulator {
        val text = ArrayList<String>()
        val html = ArrayList<String>()
        val attachments = ArrayList<AttachmentMeta>()
        val attachmentBytes = HashMap<Int, ByteArray>()
        var nextPartIndex = 0
    }

    private fun extractPart(part: Part, acc: PartAccumulator, collectBytes: Boolean = false) {
        val fileName = runCatching { part.fileName?.let { MimeUtility.decodeText(it) } }.getOrNull()
        val isAttach = Part.ATTACHMENT.equals(part.disposition, true) || !fileName.isNullOrBlank()
        if (isAttach && !part.isMimeType("multipart/*")) {
            val idx = acc.nextPartIndex++
            val safeName = fileName?.ifBlank { "attachment_$idx" } ?: "attachment_$idx"
            acc.attachments.add(
                AttachmentMeta(
                    id = idx.toString(),
                    partNumber = idx,
                    filename = safeName,
                    mimeType = part.contentType?.substringBefore(';')?.trim().orEmpty().ifBlank { "application/octet-stream" },
                    sizeBytes = part.size.toLong().coerceAtLeast(0L)
                )
            )
            if (collectBytes) {
                val out = ByteArrayOutputStream()
                part.inputStream.use { it.copyTo(out) }
                acc.attachmentBytes[idx] = out.toByteArray()
            }
            return
        }

        when {
            part.isMimeType("text/plain") -> acc.text.add((part.content as? String).orEmpty())
            part.isMimeType("text/html") -> acc.html.add((part.content as? String).orEmpty())
            part.isMimeType("multipart/*") -> {
                val mp = part.content as Multipart
                for (i in 0 until mp.count) {
                    extractPart(mp.getBodyPart(i), acc, collectBytes)
                }
            }
        }
    }

    private fun stripHtml(html: String): String =
        html.replace(Regex("""<style[^>]*>.*?</style>""", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE)), " ")
            .replace(Regex("""<script[^>]*>.*?</script>""", setOf(RegexOption.DOT_MATCHES_ALL, RegexOption.IGNORE_CASE)), " ")
            .replace(Regex("""<[^>]+>"""), " ")
            .replace("&nbsp;", " ")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace(Regex("""\s+"""), " ")
            .trim()

    private fun decodeAddr(raw: String): String =
        runCatching { MimeUtility.decodeText(raw) }.getOrDefault(raw)
}
