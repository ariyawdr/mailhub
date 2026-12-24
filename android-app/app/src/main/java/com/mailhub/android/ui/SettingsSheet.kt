package com.mailhub.android.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.mailhub.android.R
import com.mailhub.android.data.AppLanguage
import com.mailhub.android.data.OAuthManager
import com.mailhub.android.data.ThemeMode

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsSheet(
    state: MailHubUiState,
    onDismiss: () -> Unit,
    onSelectLanguage: (AppLanguage) -> Unit,
    onSelectTheme: (ThemeMode) -> Unit,
    onToggleNotifications: (Boolean) -> Unit,
    onRemoveAccount: (String) -> Unit,
    onAddAccount: () -> Unit,
    onClearCache: () -> Unit,
    onCopyNotice: (String) -> Unit
) {
    val s = state.strings
    val context = LocalContext.current
    val sha1 = remember(context) { OAuthManager.getSigningSha1(context) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(s.settings, style = MaterialTheme.typography.titleLarge)
                TextButton(onClick = onDismiss) { Text(s.close) }
            }

            // Language
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(s.languageLabel, style = MaterialTheme.typography.titleSmall)
                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    SegmentedButton(
                        selected = state.language == AppLanguage.FA,
                        onClick = { onSelectLanguage(AppLanguage.FA) },
                        shape = SegmentedButtonDefaults.itemShape(0, 2),
                        label = { Text("فارسی (RTL)") }
                    )
                    SegmentedButton(
                        selected = state.language == AppLanguage.EN,
                        onClick = { onSelectLanguage(AppLanguage.EN) },
                        shape = SegmentedButtonDefaults.itemShape(1, 2),
                        label = { Text("English (LTR)") }
                    )
                }
            }

            // Theme
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(s.themeLabel, style = MaterialTheme.typography.titleSmall)
                val modes = listOf(ThemeMode.SYSTEM to s.themeSystem, ThemeMode.LIGHT to s.themeLight, ThemeMode.DARK to s.themeDark)
                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    modes.forEachIndexed { idx, (mode, label) ->
                        SegmentedButton(
                            selected = state.themeMode == mode,
                            onClick = { onSelectTheme(mode) },
                            shape = SegmentedButtonDefaults.itemShape(idx, modes.size),
                            label = { Text(label) }
                        )
                    }
                }
            }

            // Background Notifications
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(s.notificationsLabel, style = MaterialTheme.typography.titleSmall)
                    Text(s.notificationsHint, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Spacer(Modifier.width(12.dp))
                Switch(
                    checked = state.notificationsEnabled,
                    onCheckedChange = onToggleNotifications
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

            // Accounts
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(s.accountsHeading, style = MaterialTheme.typography.titleSmall)
                    TextButton(onClick = {
                        onDismiss()
                        onAddAccount()
                    }) {
                        MatIcon(R.drawable.ic_add, size = 16.dp, tint = MaterialTheme.colorScheme.primary)
                        Spacer(Modifier.width(4.dp))
                        Text(s.addAccount)
                    }
                }
                state.accounts.forEach { acc ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            SenderAvatar(acc.displayName, acc.email, size = 34.dp)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(acc.email, style = MaterialTheme.typography.bodyMedium)
                                Text(
                                    if (acc.authMode.code == "gmail_oauth") "Gmail OAuth 2.0" else "IMAP / SMTP",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(onClick = { onRemoveAccount(acc.id) }) {
                                MatIcon(R.drawable.ic_logout, size = 18.dp, tint = MaterialTheme.colorScheme.error, contentDescription = s.removeAccount)
                            }
                        }
                    }
                }
            }

            // App signing SHA-1 for OAuth setup
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(s.oauthGuideTitle, style = MaterialTheme.typography.titleSmall)
                CopyInfoRow(s.packageName, context.packageName) {
                    copyToClipboard(context, s.packageName, context.packageName) { onCopyNotice(s.copied) }
                }
                CopyInfoRow(s.sha1Fingerprint, sha1) {
                    copyToClipboard(context, s.sha1Fingerprint, sha1) { onCopyNotice(s.copied) }
                }
            }

            Spacer(Modifier.height(4.dp))
            OutlinedButton(
                onClick = onClearCache,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                MatIcon(R.drawable.ic_delete, size = 16.dp, tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(6.dp))
                Text(s.clearCache)
            }
        }
    }
}
