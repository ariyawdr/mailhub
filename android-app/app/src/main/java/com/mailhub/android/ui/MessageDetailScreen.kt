package com.mailhub.android.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.mailhub.android.R
import com.mailhub.android.data.AttachmentMeta
import com.mailhub.android.data.AuthMode
import com.mailhub.android.data.MailDetail

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MessageDetailScreen(
    detail: MailDetail,
    state: MailHubUiState,
    onBack: () -> Unit,
    onToggleStar: () -> Unit,
    onToggleRead: () -> Unit,
    onArchive: () -> Unit,
    onDelete: () -> Unit,
    onReply: () -> Unit,
    onDownloadAttachment: (AttachmentMeta) -> Unit,
    onCopyNotice: (String) -> Unit
) {
    val s = state.strings
    val context = LocalContext.current
    val msg = detail.summary
    var showHtml by remember(msg.id) { mutableStateOf(detail.htmlBody != null) }

    val bgHex = String.format("#%06X", 0xFFFFFF and MaterialTheme.colorScheme.surface.toArgb())
    val fgHex = String.format("#%06X", 0xFFFFFF and MaterialTheme.colorScheme.onSurface.toArgb())
    val linkHex = String.format("#%06X", 0xFFFFFF and MaterialTheme.colorScheme.primary.toArgb())

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 1.dp) {
                Row(
                    modifier = Modifier
                        .statusBarsPadding()
                        .fillMaxWidth()
                        .height(56.dp)
                        .padding(horizontal = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onBack) {
                        MatIcon(R.drawable.ic_arrow_back, contentDescription = s.back, mirrorInRtl = true)
                    }
                    Spacer(Modifier.weight(1f))
                    IconButton(onClick = onToggleRead) {
                        MatIcon(
                            if (msg.isUnread) R.drawable.ic_mark_read else R.drawable.ic_mark_unread,
                            contentDescription = if (msg.isUnread) s.markRead else s.markUnread
                        )
                    }
                    IconButton(onClick = onToggleStar) {
                        MatIcon(
                            if (msg.isStarred) R.drawable.ic_star_filled else R.drawable.ic_star_outline,
                            tint = if (msg.isStarred) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = onArchive) {
                        MatIcon(R.drawable.ic_archive, contentDescription = s.archive)
                    }
                    IconButton(onClick = onDelete) {
                        MatIcon(R.drawable.ic_delete, contentDescription = s.delete, tint = MaterialTheme.colorScheme.error)
                    }
                }
            }
        },
        bottomBar = {
            Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
                Row(
                    modifier = Modifier
                        .navigationBarsPadding()
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Button(
                        onClick = onReply,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1f).height(46.dp)
                    ) {
                        MatIcon(R.drawable.ic_reply, tint = MaterialTheme.colorScheme.onPrimary, size = 18.dp, mirrorInRtl = true)
                        Spacer(Modifier.width(8.dp))
                        Text(s.reply)
                    }
                    if (state.activeAccount?.authMode == AuthMode.GMAIL_OAUTH) {
                        OutlinedButton(
                            onClick = {
                                val url = "https://mail.google.com/mail/u/0/#all/${msg.threadId}"
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.height(46.dp)
                        ) {
                            MatIcon(R.drawable.ic_open_in_new, size = 18.dp, tint = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(
                msg.subject.ifBlank { s.noSubject },
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onBackground
            )

            Row(verticalAlignment = Alignment.CenterVertically) {
                SenderAvatar(msg.senderName, msg.senderEmail.ifBlank { msg.senderName }, size = 42.dp)
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        msg.senderName.ifBlank { msg.senderEmail },
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold)
                    )
                    Text(
                        msg.senderEmail,
                        style = MaterialTheme.typography.bodySmall.copy(textDirection = TextDirection.Ltr),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (detail.to.isNotBlank()) {
                        Text(
                            "${s.to}: ${detail.to}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Text(
                    formatRelativeTime(msg.receivedAtMillis, state.language, s),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            if (msg.otpCode != null) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        MatIcon(R.drawable.ic_key, tint = MaterialTheme.colorScheme.onPrimaryContainer, size = 22.dp)
                        Spacer(Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(s.otpHeading, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onPrimaryContainer)
                            Text(
                                msg.otpCode,
                                style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                        }
                        Button(
                            onClick = { copyToClipboard(context, s.otpHeading, msg.otpCode) { onCopyNotice("${s.copied}: ${msg.otpCode}") } },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            MatIcon(R.drawable.ic_copy, tint = MaterialTheme.colorScheme.onPrimary, size = 16.dp)
                            Spacer(Modifier.width(6.dp))
                            Text(s.copyCode)
                        }
                    }
                }
            }

            if (msg.actionLinks.isNotEmpty()) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(s.linksHeading, style = MaterialTheme.typography.titleSmall)
                        msg.actionLinks.forEach { link ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                MatIcon(R.drawable.ic_link, size = 16.dp, tint = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(8.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        link.domain,
                                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold)
                                    )
                                    Text(
                                        link.url,
                                        style = MaterialTheme.typography.labelSmall.copy(textDirection = TextDirection.Ltr),
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                IconButton(onClick = {
                                    copyToClipboard(context, s.copyLink, link.url) { onCopyNotice(s.copied) }
                                }) {
                                    MatIcon(R.drawable.ic_copy, size = 18.dp, tint = MaterialTheme.colorScheme.primary)
                                }
                                IconButton(onClick = {
                                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link.url))) }
                                }) {
                                    MatIcon(R.drawable.ic_open_in_new, size = 18.dp, tint = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                }
            }

            if (detail.htmlBody != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = showHtml, onClick = { showHtml = true }, label = { Text(s.htmlView) })
                    FilterChip(selected = !showHtml, onClick = { showHtml = false }, label = { Text(s.textView) })
                }
            }

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier.fillMaxWidth()
            ) {
                if (showHtml && detail.htmlBody != null) {
                    val wrapped = remember(detail.htmlBody, bgHex, fgHex, linkHex) {
                        """
                        <!doctype html>
                        <html>
                        <head>
                          <meta charset="utf-8" />
                          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                          <meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none';" />
                          <style>
                            html, body { background: $bgHex; color: $fgHex; font-family: sans-serif; font-size: 14px; line-height: 1.6; margin: 0; padding: 12px; word-wrap: break-word; overflow-wrap: anywhere; }
                            img { max-width: 100%; height: auto; border-radius: 6px; }
                            a { color: $linkHex; }
                            table { max-width: 100% !important; height: auto !important; }
                            pre, code { white-space: pre-wrap; }
                          </style>
                        </head>
                        <body dir="auto">${detail.htmlBody}</body>
                        </html>
                        """.trimIndent()
                    }
                    AndroidView(
                        factory = { ctx ->
                            WebView(ctx).apply {
                                settings.javaScriptEnabled = false
                                settings.allowFileAccess = false
                                settings.allowContentAccess = false
                                settings.cacheMode = WebSettings.LOAD_NO_CACHE
                                settings.loadWithOverviewMode = true
                                settings.useWideViewPort = true
                                webViewClient = object : WebViewClient() {
                                    override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                                        val url = request?.url?.toString().orEmpty()
                                        if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("mailto:")) {
                                            runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                                        }
                                        return true
                                    }
                                }
                            }
                        },
                        update = { webView ->
                            webView.loadDataWithBaseURL("about:blank", wrapped, "text/html", "UTF-8", null)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(420.dp)
                    )
                } else {
                    Text(
                        text = detail.textBody,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }

            if (detail.attachments.isNotEmpty()) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Text(s.attachmentsHeading, style = MaterialTheme.typography.titleSmall)
                detail.attachments.forEach { att ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            MatIcon(R.drawable.ic_attach, tint = MaterialTheme.colorScheme.primary, size = 20.dp)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(att.filename, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(formatBytes(att.sizeBytes), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            TextButton(onClick = { onDownloadAttachment(att) }) {
                                MatIcon(R.drawable.ic_download, size = 16.dp, tint = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(4.dp))
                                Text(s.download)
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
fun LoadingDetailOverlay() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background.copy(alpha = 0.7f)),
        contentAlignment = Alignment.Center
    ) {
        CircularProgressIndicator()
    }
}
