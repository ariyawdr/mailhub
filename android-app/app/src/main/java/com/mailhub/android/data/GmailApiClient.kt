package com.mailhub.android.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Base64

/**
 * Lightweight Gmail REST API v1 client using stdlib HttpURLConnection + org.json (zero Retrofit/Gson bloat).
 */
class GmailApiClient(private val accessToken: String) {

    companion object {
        private const val BASE = "https://gmail.googleapis.com/gmail/v1/users/me"

        fun decodeBase64Url(encoded: String): ByteArray {
            if (encoded.isEmpty()) return ByteArray(0)
            val normalized = encoded.replace('-', '+').replace('_', '/')
            val padded = when (normalized.length % 4) {
                2 -> "$normalized=="
                3 -> "$normalized="
                else -> normalized
            }
            return Base64.getDecoder().decode(padded)
        }

        fun encodeBase64Url(bytes: ByteArray): String =
            Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

        fun buildRfc2822Message(fromEmail: String, draft: ComposeDraft): String {
            val encodedSubject = "=?UTF-8?B?${Base64.getEncoder().encodeToString(draft.subject.toByteArray(Charsets.UTF_8))}?="
            return buildString {
                append("From: ").append(fromEmail).append("\r\n")
                append("To: ").append(draft.to.trim()).append("\r\n")
                if (draft.cc.isNotBlank()) {
                    append("Cc: ").append(draft.cc.trim()).append("\r\n")
                }
                append("Subject: ").append(encodedSubject).append("\r\n")
                if (!draft.inReplyTo.isNullOrBlank()) {
                    append("In-Reply-To: ").append(draft.inReplyTo).append("\r\n")
                }
                if (!draft.references.isNullOrBlank()) {
                    append("References: ").append(draft.references).append("\r\n")
                }
                append("MIME-Version: 1.0\r\n")
                append("Content-Type: text/plain; charset=\"UTF-8\"\r\n")
                append("Content-Transfer-Encoding: 8bit\r\n")
                append("\r\n")
                append(draft.body)
            }
        }

        fun parseSenderHeader(raw: String): Pair<String, String> {
            val trimmed = raw.trim()
            val angleStart = trimmed.indexOf('<')
            val angleEnd = trimmed.indexOf('>')
            return if (angleStart >= 0 && angleEnd > angleStart) {
                val email = trimmed.substring(angleStart + 1, angleEnd).trim()
                val name = trimmed.substring(0, angleStart).trim().trim('"').ifBlank { email.substringBefore('@') }
                name to email
            } else {
                val email = trimmed.trim('"')
                email.substringBefore('@') to email
            }
        }

        fun htmlUnescape(text: String): String = text
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'")
            .replace("&#x27;", "'")
            .replace("&nbsp;", " ")
    }

    suspend fun fetchProfileEmail(): String = withContext(Dispatchers.IO) {
        val obj = JSONObject(request("GET", "$BASE/profile"))
        obj.getString("emailAddress").lowercase()
    }

    suspend fun fetchLabels(): List<MailLabel> = withContext(Dispatchers.IO) {
        val listJson = JSONObject(request("GET", "$BASE/labels"))
        val arr = listJson.optJSONArray("labels") ?: return@withContext emptyList()
        val systemOrder = listOf("INBOX", "STARRED", "SENT", "DRAFT", "IMPORTANT", "SPAM", "TRASH")
        val ids = buildList {
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val id = o.getString("id")
                val type = o.optString("type")
                if (id in systemOrder || type == "user") {
                    add(id to (type == "system"))
                }
            }
        }

        val labels = coroutineScope {
            ids.map { (id, isSys) ->
                async(Dispatchers.IO) {
                    runCatching {
                        val encId = URLEncoder.encode(id, "UTF-8")
                        val detail = JSONObject(request("GET", "$BASE/labels/$encId"))
                        MailLabel(
                            id = detail.getString("id"),
                            name = detail.optString("name", id),
                            unreadCount = detail.optInt("messagesUnread", 0),
                            totalCount = detail.optInt("messagesTotal", 0),
                            isSystem = isSys
                        )
                    }.getOrNull()
                }
            }.awaitAll().filterNotNull()
        }

        val sortedSys = systemOrder.mapNotNull { sysId -> labels.firstOrNull { it.id == sysId } }
        val custom = labels.filter { it.id !in systemOrder }.sortedBy { it.name.lowercase() }
        sortedSys + custom
    }

    suspend fun fetchMessages(
        accountId: String,
        labelId: String,
        query: String = "",
        pageToken: String? = null,
        maxResults: Int = 25
    ): MailPage = withContext(Dispatchers.IO) {
        val params = buildList {
            add("maxResults=$maxResults")
            if (labelId != "ALL" && query.isBlank()) {
                add("labelIds=${URLEncoder.encode(labelId, "UTF-8")}")
            }
            if (query.isNotBlank()) {
                add("q=${URLEncoder.encode(query.trim(), "UTF-8")}")
            }
            if (!pageToken.isNullOrBlank()) {
                add("pageToken=${URLEncoder.encode(pageToken, "UTF-8")}")
            }
        }.joinToString("&")

        val listObj = JSONObject(request("GET", "$BASE/messages?$params"))
        val arr = listObj.optJSONArray("messages") ?: return@withContext MailPage(emptyList(), null)
        val next = if (listObj.has("nextPageToken")) listObj.optString("nextPageToken").ifBlank { null } else null

        val summaries = coroutineScope {
            (0 until arr.length()).map { idx ->
                val msgId = arr.getJSONObject(idx).getString("id")
                async(Dispatchers.IO) {
                    runCatching {
                        val metaUrl = "$BASE/messages/$msgId?format=metadata" +
                            "&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date"
                        val msg = JSONObject(request("GET", metaUrl))
                        parseSummary(accountId, labelId, msg)
                    }.getOrNull()
                }
            }.awaitAll().filterNotNull()
        }

        MailPage(messages = summaries, nextPageToken = next)
    }

    suspend fun fetchMessageDetail(accountId: String, folderId: String, messageId: String): MailDetail =
        withContext(Dispatchers.IO) {
            val msg = JSONObject(request("GET", "$BASE/messages/$messageId?format=full"))
            val summary = parseSummary(accountId, folderId, msg)
            val payload = msg.optJSONObject("payload") ?: JSONObject()
            val headers = headerMap(payload.optJSONArray("headers"))
            val extracted = BodyAccumulator()
            walkParts(payload, extracted)

            val plain = extracted.textParts.joinToString("\n\n").trim()
                .ifBlank { summary.snippet }
            val html = extracted.htmlParts.joinToString("\n").trim().ifBlank { null }
            val otp = summary.otpCode ?: OtpLinkExtractor.extractOtp(summary.subject, summary.snippet, plain)
            val links = OtpLinkExtractor.extractLinks(summary.subject, summary.snippet, plain)
                .ifEmpty { summary.actionLinks }

            val labelArr = msg.optJSONArray("labelIds") ?: JSONArray()
            val labels = List(labelArr.length()) { labelArr.getString(it) }

            MailDetail(
                summary = summary.copy(
                    otpCode = otp,
                    actionLinks = links,
                    hasAttachments = extracted.attachments.isNotEmpty()
                ),
                to = headers["to"].orEmpty(),
                cc = headers["cc"].orEmpty(),
                textBody = plain,
                htmlBody = html,
                labels = labels,
                attachments = extracted.attachments,
                messageIdHeader = headers["message-id"],
                referencesHeader = headers["references"]
            )
        }

    suspend fun downloadAttachment(messageId: String, attachmentId: String): ByteArray =
        withContext(Dispatchers.IO) {
            val obj = JSONObject(request("GET", "$BASE/messages/$messageId/attachments/$attachmentId"))
            decodeBase64Url(obj.getString("data"))
        }

    suspend fun modifyLabels(messageId: String, addLabels: List<String>, removeLabels: List<String>) =
        withContext(Dispatchers.IO) {
            val body = JSONObject().apply {
                put("addLabelIds", JSONArray(addLabels))
                put("removeLabelIds", JSONArray(removeLabels))
            }.toString()
            request("POST", "$BASE/messages/$messageId/modify", body)
            Unit
        }

    suspend fun trashMessage(messageId: String) = withContext(Dispatchers.IO) {
        request("POST", "$BASE/messages/$messageId/trash", "{}")
        Unit
    }

    suspend fun sendMessage(fromEmail: String, draft: ComposeDraft) = withContext(Dispatchers.IO) {
        val raw = encodeBase64Url(buildRfc2822Message(fromEmail, draft).toByteArray(Charsets.UTF_8))
        val body = JSONObject().apply {
            put("raw", raw)
            if (!draft.threadId.isNullOrBlank()) {
                put("threadId", draft.threadId)
            }
        }.toString()
        request("POST", "$BASE/messages/send", body)
        Unit
    }

    private fun parseSummary(accountId: String, folderId: String, msg: JSONObject): MailSummary {
        val id = msg.getString("id")
        val threadId = msg.optString("threadId", id)
        val snippet = htmlUnescape(msg.optString("snippet", ""))
        val internalDate = msg.optLong("internalDate", System.currentTimeMillis())
        val labelArr = msg.optJSONArray("labelIds") ?: JSONArray()
        val labelSet = HashSet<String>()
        for (i in 0 until labelArr.length()) {
            labelSet.add(labelArr.getString(i))
        }
        val payload = msg.optJSONObject("payload")
        val headers = headerMap(payload?.optJSONArray("headers"))
        val (senderName, senderEmail) = parseSenderHeader(headers["from"].orEmpty())
        val subject = headers["subject"].orEmpty().ifBlank { "(No subject)" }
        val hasAttach = payload != null && hasAttachmentPart(payload)

        return MailSummary(
            id = id,
            threadId = threadId,
            accountId = accountId,
            folderId = folderId,
            senderName = senderName,
            senderEmail = senderEmail,
            subject = subject,
            snippet = snippet,
            receivedAtMillis = internalDate,
            isUnread = "UNREAD" in labelSet,
            isStarred = "STARRED" in labelSet,
            hasAttachments = hasAttach,
            otpCode = OtpLinkExtractor.extractOtp(subject, snippet),
            actionLinks = OtpLinkExtractor.extractLinks(subject, snippet)
        )
    }

    private fun headerMap(arr: JSONArray?): Map<String, String> {
        if (arr == null) return emptyMap()
        val map = HashMap<String, String>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            map[o.optString("name").lowercase()] = o.optString("value")
        }
        return map
    }

    private fun hasAttachmentPart(part: JSONObject): Boolean {
        if (part.optString("filename").isNotBlank()) return true
        val parts = part.optJSONArray("parts") ?: return false
        for (i in 0 until parts.length()) {
            if (hasAttachmentPart(parts.getJSONObject(i))) return true
        }
        return false
    }

    private class BodyAccumulator {
        val textParts = ArrayList<String>()
        val htmlParts = ArrayList<String>()
        val attachments = ArrayList<AttachmentMeta>()
    }

    private fun walkParts(part: JSONObject, acc: BodyAccumulator) {
        val mime = part.optString("mimeType").lowercase()
        val filename = part.optString("filename")
        val body = part.optJSONObject("body")

        if (filename.isNotBlank() && body != null && body.has("attachmentId")) {
            acc.attachments.add(
                AttachmentMeta(
                    id = body.getString("attachmentId"),
                    filename = filename,
                    mimeType = mime.ifBlank { "application/octet-stream" },
                    sizeBytes = body.optLong("size", 0L)
                )
            )
            return
        }

        val data = body?.optString("data").orEmpty()
        if (data.isNotBlank()) {
            val decoded = String(decodeBase64Url(data), Charsets.UTF_8)
            when {
                mime == "text/html" -> acc.htmlParts.add(decoded)
                mime == "text/plain" -> acc.textParts.add(decoded)
            }
        }

        val subParts = part.optJSONArray("parts") ?: return
        for (i in 0 until subParts.length()) {
            walkParts(subParts.getJSONObject(i), acc)
        }
    }

    private fun request(method: String, urlStr: String, jsonBody: String? = null): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15_000
            readTimeout = 25_000
            setRequestProperty("Authorization", "Bearer $accessToken")
            setRequestProperty("Accept", "application/json")
            if (jsonBody != null) {
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
            }
        }
        try {
            if (jsonBody != null) {
                conn.outputStream.use { it.write(jsonBody.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                throw IllegalStateException("Gmail API error ($code): $text")
            }
            return text
        } finally {
            conn.disconnect()
        }
    }
}
