package com.mailhub.android.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Local-only persistence:
 * - EncryptedSharedPreferences (AES-256-GCM via Android Keystore) for account credentials & OAuth tokens.
 * - Standard SharedPreferences for non-sensitive UI preferences (language, theme, notification toggle).
 * - Lightweight JSON cache files for fast inbox startup.
 */
class SecureStore(private val context: Context) {

    private val prefs: SharedPreferences =
        context.getSharedPreferences("mailhub_settings", Context.MODE_PRIVATE)

    private val secrets: SharedPreferences = createEncryptedPrefs(context)

    private fun createEncryptedPrefs(ctx: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(ctx)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                ctx,
                "mailhub_secure_accounts",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Exception) {
            // Fallback only if Keystore is unavailable/corrupted on exotic devices.
            ctx.getSharedPreferences("mailhub_accounts_fallback", Context.MODE_PRIVATE)
        }
    }

    var language: AppLanguage
        get() = AppLanguage.fromCode(prefs.getString("language", "fa"))
        set(value) = prefs.edit().putString("language", value.code).apply()

    var themeMode: ThemeMode
        get() = ThemeMode.fromCode(prefs.getString("theme_mode", "system"))
        set(value) = prefs.edit().putString("theme_mode", value.code).apply()

    var notificationsEnabled: Boolean
        get() = prefs.getBoolean("notifications_enabled", true)
        set(value) = prefs.edit().putBoolean("notifications_enabled", value).apply()

    var defaultOAuthClientId: String
        get() = prefs.getString("oauth_client_id", "").orEmpty()
        set(value) = prefs.edit().putString("oauth_client_id", value.trim()).apply()

    var activeAccountId: String?
        get() = prefs.getString("active_account_id", null)
        set(value) = prefs.edit().putString("active_account_id", value).apply()

    var onboardingDone: Boolean
        get() = prefs.getBoolean("onboarding_done_v1", false)
        set(value) = prefs.edit().putBoolean("onboarding_done_v1", value).apply()

    fun savePendingOAuth(state: String, codeVerifier: String, clientId: String) {
        secrets.edit()
            .putString("oauth_pending_state", state)
            .putString("oauth_pending_verifier", codeVerifier)
            .putString("oauth_pending_client_id", clientId)
            .apply()
    }

    fun consumePendingOAuth(): Triple<String, String, String>? {
        val state = secrets.getString("oauth_pending_state", null) ?: return null
        val verifier = secrets.getString("oauth_pending_verifier", null) ?: return null
        val clientId = secrets.getString("oauth_pending_client_id", null) ?: return null
        secrets.edit()
            .remove("oauth_pending_state")
            .remove("oauth_pending_verifier")
            .remove("oauth_pending_client_id")
            .apply()
        return Triple(state, verifier, clientId)
    }

    fun getAccounts(): List<AccountCredentials> {
        val raw = secrets.getString("accounts_json", null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    add(
                        AccountCredentials(
                            id = o.getString("id"),
                            email = o.getString("email"),
                            displayName = o.optString("displayName", o.getString("email")),
                            authMode = AuthMode.fromCode(o.optString("authMode")),
                            colorHex = o.optLong("colorHex", 0xFF1E5F7AL),
                            clientId = o.optString("clientId"),
                            accessToken = o.optString("accessToken"),
                            refreshToken = o.optString("refreshToken"),
                            expiresAtEpochSec = o.optLong("expiresAtEpochSec", 0L),
                            password = o.optString("password"),
                            imapHost = o.optString("imapHost", "imap.gmail.com"),
                            imapPort = o.optInt("imapPort", 993),
                            smtpHost = o.optString("smtpHost", "smtp.gmail.com"),
                            smtpPort = o.optInt("smtpPort", 465),
                            useSsl = o.optBoolean("useSsl", true)
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun upsertAccount(account: AccountCredentials) {
        val list = getAccounts().toMutableList()
        val idx = list.indexOfFirst { it.id == account.id || it.email.equals(account.email, ignoreCase = true) }
        if (idx >= 0) {
            list[idx] = account
        } else {
            list.add(account)
        }
        persistAccounts(list)
        if (activeAccountId == null) {
            activeAccountId = account.id
        }
    }

    fun removeAccount(accountId: String) {
        val list = getAccounts().filterNot { it.id == accountId }
        persistAccounts(list)
        clearAccountCache(accountId)
        if (activeAccountId == accountId) {
            activeAccountId = list.firstOrNull()?.id
        }
    }

    private fun persistAccounts(list: List<AccountCredentials>) {
        val arr = JSONArray()
        for (a in list) {
            arr.put(
                JSONObject().apply {
                    put("id", a.id)
                    put("email", a.email)
                    put("displayName", a.displayName)
                    put("authMode", a.authMode.code)
                    put("colorHex", a.colorHex)
                    put("clientId", a.clientId)
                    put("accessToken", a.accessToken)
                    put("refreshToken", a.refreshToken)
                    put("expiresAtEpochSec", a.expiresAtEpochSec)
                    put("password", a.password)
                    put("imapHost", a.imapHost)
                    put("imapPort", a.imapPort)
                    put("smtpHost", a.smtpHost)
                    put("smtpPort", a.smtpPort)
                    put("useSsl", a.useSsl)
                }
            )
        }
        secrets.edit().putString("accounts_json", arr.toString()).apply()
    }

    fun getLastNotifiedIds(accountId: String): Set<String> =
        prefs.getStringSet("seen_$accountId", emptySet())?.toSet() ?: emptySet()

    fun setLastNotifiedIds(accountId: String, ids: Set<String>) {
        val trimmed = ids.toList().take(100).toSet()
        prefs.edit().putStringSet("seen_$accountId", trimmed).apply()
    }

    fun cacheMessages(accountId: String, folderId: String, messages: List<MailSummary>) {
        try {
            val dir = File(context.filesDir, "mail_cache").apply { mkdirs() }
            val safeName = "${accountId}_${folderId}".replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val arr = JSONArray()
            for (m in messages.take(60)) {
                arr.put(
                    JSONObject().apply {
                        put("id", m.id)
                        put("threadId", m.threadId)
                        put("accountId", m.accountId)
                        put("folderId", m.folderId)
                        put("senderName", m.senderName)
                        put("senderEmail", m.senderEmail)
                        put("subject", m.subject)
                        put("snippet", m.snippet)
                        put("receivedAtMillis", m.receivedAtMillis)
                        put("isUnread", m.isUnread)
                        put("isStarred", m.isStarred)
                        put("hasAttachments", m.hasAttachments)
                        if (m.otpCode != null) put("otpCode", m.otpCode)
                        val linksArr = JSONArray()
                        for (l in m.actionLinks) {
                            linksArr.put(
                                JSONObject().apply {
                                    put("url", l.url)
                                    put("domain", l.domain)
                                    put("kind", l.kind.code)
                                    put("labelHint", l.labelHint)
                                }
                            )
                        }
                        put("actionLinks", linksArr)
                    }
                )
            }
            File(dir, "$safeName.json").writeText(arr.toString())
        } catch (_: Exception) {
            // Non-critical cache failure.
        }
    }

    fun loadCachedMessages(accountId: String, folderId: String): List<MailSummary> {
        return try {
            val dir = File(context.filesDir, "mail_cache")
            val safeName = "${accountId}_${folderId}".replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val file = File(dir, "$safeName.json")
            if (!file.exists()) return emptyList()
            val arr = JSONArray(file.readText())
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val linksArr = o.optJSONArray("actionLinks") ?: JSONArray()
                    val links = buildList {
                        for (j in 0 until linksArr.length()) {
                            val lo = linksArr.getJSONObject(j)
                            val kind = LinkKind.entries.firstOrNull { it.code == lo.optString("kind") }
                                ?: LinkKind.GENERAL
                            add(
                                ExtractedLink(
                                    url = lo.getString("url"),
                                    domain = lo.getString("domain"),
                                    kind = kind,
                                    labelHint = lo.optString("labelHint", lo.getString("domain"))
                                )
                            )
                        }
                    }
                    add(
                        MailSummary(
                            id = o.getString("id"),
                            threadId = o.optString("threadId", o.getString("id")),
                            accountId = o.optString("accountId", accountId),
                            folderId = o.optString("folderId", folderId),
                            senderName = o.optString("senderName"),
                            senderEmail = o.optString("senderEmail"),
                            subject = o.optString("subject"),
                            snippet = o.optString("snippet"),
                            receivedAtMillis = o.optLong("receivedAtMillis", 0L),
                            isUnread = o.optBoolean("isUnread", false),
                            isStarred = o.optBoolean("isStarred", false),
                            hasAttachments = o.optBoolean("hasAttachments", false),
                            otpCode = if (o.has("otpCode")) o.getString("otpCode") else null,
                            actionLinks = links
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun clearAccountCache(accountId: String) {
        val dir = File(context.filesDir, "mail_cache")
        dir.listFiles()?.filter { it.name.startsWith("${accountId}_") }?.forEach { it.delete() }
    }

    fun clearAllCache() {
        File(context.filesDir, "mail_cache").deleteRecursively()
    }
}
