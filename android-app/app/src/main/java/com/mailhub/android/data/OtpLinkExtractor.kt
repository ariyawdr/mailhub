package com.mailhub.android.data

import java.net.URI

/**
 * Bilingual (English & Persian) OTP / verification code and safe HTTP/HTTPS action link extractor.
 * Mirrors packages/protocol/src/otp.ts rules with strict context boundaries.
 */
object OtpLinkExtractor {

    private val persianDigits = mapOf(
        '۰' to '0', '۱' to '1', '۲' to '2', '۳' to '3', '۴' to '4',
        '۵' to '5', '۶' to '6', '۷' to '7', '۸' to '8', '۹' to '9',
        '٠' to '0', '١' to '1', '٢' to '2', '٣' to '3', '٤' to '4',
        '٥' to '5', '٦' to '6', '٧' to '7', '٨' to '8', '٩' to '9'
    )

    private val otpPatterns = listOf(
        Regex(
            """(?i)(?:verification|verify|security|login|sign[- ]?in|sign[- ]?up|one[- ]?time|otp|passcode|auth(?:entication)?|confirmation|confirm|2fa)\s*(?:code|pin|password|token)?\s*(?:is|:|-|–)?\s*([0-9]{4,8}|[0-9]{3}[- ][0-9]{3})\b"""
        ),
        Regex(
            """(?:کد\s*(?:تایید|تأیید|ورود|ثبت[‌\s]?نام|امنیتی|یک[‌\s]?بار[‌\s]?مصرف|فعال[‌\s]?سازی)|رمز\s*(?:یک[‌\s]?بار[‌\s]?مصرف|پویا|موقت)|کد)\s*(?:شما|عبارت\s*است\s*از)?\s*[:\-–=]?\s*([0-9]{4,8}|[0-9]{3}[- ][0-9]{3})"""
        ),
        Regex(
            """(?i)\b([0-9]{4,8})\s+(?:is\s+your\s+(?:verification|security|login|sign[- ]?in|one[- ]?time)\s+code)"""
        )
    )

    private val urlRegex = Regex("""https?://[^\s<>"'\)\]]+""", RegexOption.IGNORE_CASE)

    private val loginKeywords = Regex("""(?i)\b(sign[-_ ]?in|log[-_ ]?in|magic[-_ ]?link|auth|sso|oauth|token)\b|ورود|لاگین""")
    private val verifyKeywords = Regex("""(?i)\b(verify|verification|confirm|activate|validate|otp|email[-_ ]?check)\b|تایید|تأیید|فعال""")
    private val signupKeywords = Regex("""(?i)\b(sign[-_ ]?up|register|join|invite|invitation|onboard|welcome)\b|ثبت[‌\s]?نام|عضویت|دعوت""")
    private val resetKeywords = Regex("""(?i)\b(reset|recover|forgot|password|unlock)\b|بازیابی|فراموشی|رمز""")

    private val excludedUrlTokens = Regex("""(?i)(unsubscribe|privacy|terms|twitter\.com|facebook\.com|instagram\.com|linkedin\.com/company|w3\.org|schema\.org|\.png$|\.jpg$|\.jpeg$|\.gif$|\.svg$|\.css$|\.js$)""")

    fun normalizeDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            sb.append(persianDigits[ch] ?: ch)
        }
        return sb.toString()
    }

    fun extractOtp(subject: String, snippet: String, body: String = ""): String? {
        val combined = normalizeDigits(listOf(subject, snippet, body).joinToString("\n"))
        for (pattern in otpPatterns) {
            val match = pattern.find(combined) ?: continue
            val raw = match.groupValues.getOrNull(1)?.replace(Regex("""[- ]"""), "") ?: continue
            if (raw.length in 4..8 && raw.all { it.isDigit() }) {
                return raw
            }
        }
        return null
    }

    fun extractLinks(subject: String, snippet: String, body: String = "", limit: Int = 5): List<ExtractedLink> {
        val combined = listOf(subject, snippet, body).joinToString("\n")
        val seen = LinkedHashSet<String>()
        val results = ArrayList<ExtractedLink>()

        for (match in urlRegex.findAll(combined)) {
            val cleanUrl = match.value.trimEnd('.', ',', ';', ':', ')', ']', '،', '؛', '!')
            if (cleanUrl.length < 12 || excludedUrlTokens.containsMatchIn(cleanUrl)) continue
            if (!seen.add(cleanUrl)) continue

            val domain = try {
                val uri = URI(cleanUrl)
                val scheme = uri.scheme?.lowercase() ?: continue
                if (scheme != "http" && scheme != "https") continue
                (uri.host ?: continue).removePrefix("www.")
            } catch (_: Exception) {
                continue
            }

            // Strictly scope context cue to the clause immediately preceding this URL after boundary chars.
            val beforeStart = (match.range.first - 60).coerceAtLeast(0)
            val prefixWindow = combined.substring(beforeStart, match.range.first)
            val boundaryIdx = prefixWindow.lastIndexOfAny(charArrayOf('\n', ',', ';', '،', '؛'))
            val localClause = if (boundaryIdx >= 0) prefixWindow.substring(boundaryIdx + 1) else prefixWindow
            val afterHttpIdx = localClause.lastIndexOf("http", ignoreCase = true)
            val immediateContext = if (afterHttpIdx >= 0) "" else localClause

            val kind = classifyLink(cleanUrl, immediateContext)
            val hint = when (kind) {
                LinkKind.LOGIN -> "login"
                LinkKind.VERIFY -> "verify"
                LinkKind.SIGNUP -> "signup"
                LinkKind.RESET -> "reset"
                LinkKind.GENERAL -> domain
            }
            results.add(ExtractedLink(url = cleanUrl, domain = domain, kind = kind, labelHint = hint))
            if (results.size >= limit) break
        }

        // Prioritize actionable links before generic links.
        return results.sortedBy {
            when (it.kind) {
                LinkKind.VERIFY -> 0
                LinkKind.LOGIN -> 1
                LinkKind.RESET -> 2
                LinkKind.SIGNUP -> 3
                LinkKind.GENERAL -> 4
            }
        }
    }

    private fun classifyLink(url: String, context: String): LinkKind {
        val urlPath = try {
            val uri = URI(url)
            "${uri.path ?: ""} ${uri.query ?: ""}"
        } catch (_: Exception) {
            url
        }
        return when {
            resetKeywords.containsMatchIn(urlPath) || resetKeywords.containsMatchIn(context) -> LinkKind.RESET
            verifyKeywords.containsMatchIn(urlPath) || verifyKeywords.containsMatchIn(context) -> LinkKind.VERIFY
            loginKeywords.containsMatchIn(urlPath) || loginKeywords.containsMatchIn(context) -> LinkKind.LOGIN
            signupKeywords.containsMatchIn(urlPath) || signupKeywords.containsMatchIn(context) -> LinkKind.SIGNUP
            else -> LinkKind.GENERAL
        }
    }
}
