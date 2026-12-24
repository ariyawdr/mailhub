package com.mailhub.android.data

import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.browser.customtabs.CustomTabsIntent
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

/**
 * Native Google OAuth 2.0 + PKCE (S256) manager using Chrome Custom Tabs (never embedded WebView).
 * Requires a Google Cloud Android OAuth Client ID with custom URI scheme enabled.
 */
object OAuthManager {

    const val REDIRECT_URI = "com.mailhub.android:/oauth2redirect"
    private const val AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth"
    private const val TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
    private const val SCOPES =
        "openid email profile https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.send"

    private val random = SecureRandom()

    data class TokenResponse(
        val accessToken: String,
        val refreshToken: String?,
        val expiresAtEpochSec: Long
    )

    fun startAuthorization(context: Context, store: SecureStore, clientId: String) {
        val cleanClientId = clientId.trim()
        require(cleanClientId.isNotEmpty()) { "OAuth Client ID is required." }

        val verifierBytes = ByteArray(32).also { random.nextBytes(it) }
        val codeVerifier = base64Url(verifierBytes)
        val challenge = base64Url(MessageDigest.getInstance("SHA-256").digest(codeVerifier.toByteArray()))
        val stateBytes = ByteArray(16).also { random.nextBytes(it) }
        val state = base64Url(stateBytes)

        store.defaultOAuthClientId = cleanClientId
        store.savePendingOAuth(state, codeVerifier, cleanClientId)

        val uri = Uri.parse(AUTH_ENDPOINT).buildUpon()
            .appendQueryParameter("client_id", cleanClientId)
            .appendQueryParameter("redirect_uri", REDIRECT_URI)
            .appendQueryParameter("response_type", "code")
            .appendQueryParameter("scope", SCOPES)
            .appendQueryParameter("access_type", "offline")
            .appendQueryParameter("prompt", "consent select_account")
            .appendQueryParameter("code_challenge", challenge)
            .appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("state", state)
            .build()

        CustomTabsIntent.Builder()
            .setShowTitle(true)
            .build()
            .launchUrl(context, uri)
    }

    suspend fun exchangeCode(
        clientId: String,
        code: String,
        codeVerifier: String
    ): TokenResponse = withContext(Dispatchers.IO) {
        val body = formEncode(
            mapOf(
                "client_id" to clientId,
                "code" to code,
                "code_verifier" to codeVerifier,
                "grant_type" to "authorization_code",
                "redirect_uri" to REDIRECT_URI
            )
        )
        postTokenRequest(body)
    }

    suspend fun refreshToken(account: AccountCredentials): TokenResponse = withContext(Dispatchers.IO) {
        require(account.refreshToken.isNotBlank()) { "Session expired; please sign in again." }
        val body = formEncode(
            mapOf(
                "client_id" to account.clientId,
                "refresh_token" to account.refreshToken,
                "grant_type" to "refresh_token"
            )
        )
        postTokenRequest(body)
    }

    private fun postTokenRequest(formBody: String): TokenResponse {
        val conn = (URL(TOKEN_ENDPOINT).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 20_000
            doOutput = true
            setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        }
        try {
            conn.outputStream.use { it.write(formBody.toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val err = runCatching {
                    JSONObject(text).optString("error_description")
                        .ifBlank { JSONObject(text).optString("error") }
                }.getOrDefault(text)
                throw IllegalStateException("OAuth error ($code): $err")
            }
            val json = JSONObject(text)
            val expiresIn = json.optLong("expires_in", 3600L)
            return TokenResponse(
                accessToken = json.getString("access_token"),
                refreshToken = if (json.has("refresh_token")) json.getString("refresh_token") else null,
                expiresAtEpochSec = (System.currentTimeMillis() / 1000L) + expiresIn - 60L
            )
        } finally {
            conn.disconnect()
        }
    }

    @Suppress("DEPRECATION")
    fun getSigningSha1(context: Context): String {
        return try {
            val sigBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val pkg = context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.GET_SIGNING_CERTIFICATES
                )
                pkg.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
            } else {
                val pkg = context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.GET_SIGNATURES
                )
                pkg.signatures?.firstOrNull()?.toByteArray()
            } ?: return "Unavailable"
            val digest = MessageDigest.getInstance("SHA-1").digest(sigBytes)
            digest.joinToString(":") { "%02X".format(it) }
        } catch (_: Exception) {
            "Unavailable"
        }
    }

    private fun base64Url(bytes: ByteArray): String =
        Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)

    private fun formEncode(params: Map<String, String>): String =
        params.entries.joinToString("&") { (k, v) ->
            "${URLEncoder.encode(k, "UTF-8")}=${URLEncoder.encode(v, "UTF-8")}"
        }
}
