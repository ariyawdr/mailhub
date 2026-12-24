package com.mailhub.android.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.mailhub.android.R
import com.mailhub.android.data.AppLanguage
import com.mailhub.android.data.ExtractedLink
import com.mailhub.android.data.LinkKind
import com.mailhub.android.data.MailLabel
import kotlin.math.abs

@Composable
fun MatIcon(
    @DrawableRes resId: Int,
    contentDescription: String? = null,
    modifier: Modifier = Modifier,
    tint: Color = MaterialTheme.colorScheme.onSurfaceVariant,
    size: Dp = 20.dp,
    mirrorInRtl: Boolean = false
) {
    val isRtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Icon(
        painter = painterResource(id = resId),
        contentDescription = contentDescription,
        tint = tint,
        modifier = modifier
            .size(size)
            .graphicsLayer {
                if (mirrorInRtl && isRtl) scaleX = -1f
            }
    )
}

private val avatarPalette = listOf(
    Color(0xFF1A73E8),
    Color(0xFF0F9D58),
    Color(0xFFD93025),
    Color(0xFFE37400),
    Color(0xFF8430CE),
    Color(0xFF00897B),
    Color(0xFF5C6BC0)
)

@Composable
fun SenderAvatar(name: String, seed: String, size: Dp = 40.dp) {
    val bg = avatarPalette[abs(seed.hashCode()) % avatarPalette.size]
    val initials = name.trim()
        .split(Regex("""\s+"""))
        .filter { it.isNotEmpty() }
        .take(1)
        .joinToString("") { it.first().uppercase() }
        .ifBlank { seed.firstOrNull()?.uppercase() ?: "M" }
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(bg.copy(alpha = 0.16f)),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = initials,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = bg
        )
    }
}

@Composable
fun OtpChip(
    code: String,
    label: String,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            MatIcon(R.drawable.ic_key, tint = MaterialTheme.colorScheme.onPrimaryContainer, size = 14.dp)
            Text(
                text = code,
                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                color = MaterialTheme.colorScheme.onPrimaryContainer
            )
            Text(
                text = "· $label",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f)
            )
        }
    }
}

@Composable
fun ActionLinkChip(
    link: ExtractedLink,
    strings: AppStrings,
    onCopy: () -> Unit
) {
    val label = when (link.kind) {
        LinkKind.LOGIN -> strings.linkLogin
        LinkKind.VERIFY -> strings.linkVerify
        LinkKind.SIGNUP -> strings.linkSignup
        LinkKind.RESET -> strings.linkReset
        LinkKind.GENERAL -> link.domain
    }
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.secondaryContainer,
        modifier = Modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onCopy)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            MatIcon(R.drawable.ic_link, tint = MaterialTheme.colorScheme.onSecondaryContainer, size = 14.dp)
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                color = MaterialTheme.colorScheme.onSecondaryContainer,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun EmptyState(
    @DrawableRes iconRes: Int,
    title: String,
    body: String,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 32.dp, vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(64.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceContainer),
            contentAlignment = Alignment.Center
        ) {
            MatIcon(iconRes, tint = MaterialTheme.colorScheme.primary, size = 28.dp)
        }
        Spacer(Modifier.height(16.dp))
        Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        Spacer(Modifier.height(6.dp))
        Text(
            body,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center
        )
    }
}

fun friendlyLabelName(label: MailLabel, s: AppStrings): String = when {
    label.id.equals("INBOX", true) -> s.inbox
    label.id.equals("ALL", true) -> s.allMail
    label.id.equals("STARRED", true) || label.id.contains("Starred", true) -> s.starred
    label.id.equals("SENT", true) || label.id.contains("Sent", true) -> s.sent
    label.id.equals("DRAFT", true) || label.id.contains("Draft", true) -> s.drafts
    label.id.equals("IMPORTANT", true) || label.id.contains("Important", true) -> s.important
    label.id.equals("SPAM", true) || label.id.contains("Spam", true) -> s.spam
    label.id.equals("TRASH", true) || label.id.contains("Trash", true) -> s.trash
    label.id.contains("All Mail", true) -> s.allMail
    else -> label.name
}

@DrawableRes
fun labelIconRes(label: MailLabel): Int = when {
    label.id.equals("INBOX", true) -> R.drawable.ic_inbox
    label.id.equals("ALL", true) || label.id.contains("All Mail", true) -> R.drawable.ic_mail
    label.id.equals("STARRED", true) || label.id.contains("Starred", true) -> R.drawable.ic_star_outline
    label.id.equals("SENT", true) || label.id.contains("Sent", true) -> R.drawable.ic_send
    label.id.equals("DRAFT", true) || label.id.contains("Draft", true) -> R.drawable.ic_drafts
    label.id.equals("SPAM", true) || label.id.contains("Spam", true) -> R.drawable.ic_report
    label.id.equals("TRASH", true) || label.id.contains("Trash", true) -> R.drawable.ic_delete
    label.isSystem -> R.drawable.ic_folder
    else -> R.drawable.ic_label
}

fun formatRelativeTime(timestampMillis: Long, lang: AppLanguage, s: AppStrings): String {
    val diff = (System.currentTimeMillis() - timestampMillis).coerceAtLeast(0L)
    val mins = diff / 60_000L
    val hours = mins / 60L
    val days = hours / 24L
    return when {
        mins < 1 -> s.justNow
        mins < 60 -> if (lang == AppLanguage.FA) "$mins ${s.minutesAgo}" else "${mins}${s.minutesAgo}"
        hours < 24 -> if (lang == AppLanguage.FA) "$hours ${s.hoursAgo}" else "${hours}${s.hoursAgo}"
        else -> if (lang == AppLanguage.FA) "$days ${s.daysAgo}" else "${days}${s.daysAgo}"
    }
}

fun formatBytes(bytes: Long): String = when {
    bytes < 1024L -> "$bytes B"
    bytes < 1024L * 1024L -> "${bytes / 1024L} KB"
    else -> String.format("%.1f MB", bytes / (1024.0 * 1024.0))
}
