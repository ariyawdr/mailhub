package com.mailhub.android.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationDrawerItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.mailhub.android.R
import com.mailhub.android.data.ComposeDraft
import com.mailhub.android.data.MailLabel
import com.mailhub.android.data.MailSummary
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun InboxScreen(
    state: MailHubUiState,
    onSelectAccount: (String) -> Unit,
    onSelectLabel: (String) -> Unit,
    onSearchChange: (String) -> Unit,
    onSearchSubmit: () -> Unit,
    onRefresh: () -> Unit,
    onLoadMore: () -> Unit,
    onOpenMessage: (MailSummary) -> Unit,
    onToggleStar: (MailSummary) -> Unit,
    onArchive: (MailSummary) -> Unit,
    onDelete: (MailSummary) -> Unit,
    onCompose: () -> Unit,
    onAddAccount: () -> Unit,
    onOpenSettings: () -> Unit,
    onCopyNotice: (String) -> Unit
) {
    val s = state.strings
    val context = LocalContext.current
    val drawerState = rememberDrawerState(DrawerValue.Closed)
    val scope = rememberCoroutineScope()

    val drawerLabels = state.labels.ifEmpty {
        listOf(
            MailLabel("INBOX", s.inbox, isSystem = true),
            MailLabel("STARRED", s.starred, isSystem = true),
            MailLabel("SENT", s.sent, isSystem = true),
            MailLabel("DRAFT", s.drafts, isSystem = true),
            MailLabel("TRASH", s.trash, isSystem = true)
        )
    }

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet(
                drawerContainerColor = MaterialTheme.colorScheme.surface,
                modifier = Modifier.width(300.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 12.dp, vertical = 16.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(MaterialTheme.colorScheme.primary),
                            contentAlignment = Alignment.Center
                        ) {
                            MatIcon(R.drawable.ic_mail, tint = MaterialTheme.colorScheme.onPrimary, size = 18.dp)
                        }
                        Column {
                            Text(s.appName, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                            Text(
                                state.activeAccount?.email.orEmpty(),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Spacer(Modifier.height(10.dp))

                    Text(
                        s.accountsHeading,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp)
                    )
                    state.accounts.forEach { acc ->
                        val active = acc.id == state.activeAccount?.id
                        NavigationDrawerItem(
                            selected = active,
                            onClick = {
                                onSelectAccount(acc.id)
                                scope.launch { drawerState.close() }
                            },
                            icon = { SenderAvatar(acc.displayName, acc.email, size = 28.dp) },
                            label = {
                                Text(acc.email, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyMedium)
                            },
                            colors = NavigationDrawerItemDefaults.colors(
                                selectedContainerColor = MaterialTheme.colorScheme.primaryContainer
                            ),
                            modifier = Modifier.height(48.dp)
                        )
                    }
                    NavigationDrawerItem(
                        selected = false,
                        onClick = {
                            scope.launch { drawerState.close() }
                            onAddAccount()
                        },
                        icon = { MatIcon(R.drawable.ic_add, size = 20.dp) },
                        label = { Text(s.addAccount, style = MaterialTheme.typography.bodyMedium) },
                        modifier = Modifier.height(44.dp)
                    )

                    Spacer(Modifier.height(8.dp))
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Spacer(Modifier.height(8.dp))

                    Text(
                        s.labelsHeading,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 4.dp)
                    )
                    LazyColumn(modifier = Modifier.weight(1f)) {
                        items(drawerLabels, key = { it.id }) { label ->
                            val selected = label.id == state.activeLabelId
                            NavigationDrawerItem(
                                selected = selected,
                                onClick = {
                                    onSelectLabel(label.id)
                                    scope.launch { drawerState.close() }
                                },
                                icon = {
                                    MatIcon(
                                        labelIconRes(label),
                                        size = 20.dp,
                                        tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                },
                                label = {
                                    Text(
                                        friendlyLabelName(label, s),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        style = MaterialTheme.typography.bodyMedium
                                    )
                                },
                                badge = {
                                    if (label.unreadCount > 0) {
                                        Text(
                                            label.unreadCount.toString(),
                                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                },
                                colors = NavigationDrawerItemDefaults.colors(
                                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer
                                ),
                                modifier = Modifier.height(46.dp)
                            )
                        }
                    }

                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Spacer(Modifier.height(4.dp))
                    NavigationDrawerItem(
                        selected = false,
                        onClick = {
                            scope.launch { drawerState.close() }
                            onOpenSettings()
                        },
                        icon = { MatIcon(R.drawable.ic_settings, size = 20.dp) },
                        label = { Text(s.settings, style = MaterialTheme.typography.bodyMedium) },
                        modifier = Modifier.height(46.dp)
                    )
                }
            }
        }
    ) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            floatingActionButton = {
                ExtendedFloatingActionButton(
                    onClick = onCompose,
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
                    shape = RoundedCornerShape(16.dp),
                    icon = { MatIcon(R.drawable.ic_edit, tint = MaterialTheme.colorScheme.onPrimaryContainer, size = 20.dp) },
                    text = { Text(s.compose, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold)) }
                )
            }
        ) { paddingValues ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(bottom = paddingValues.calculateBottomPadding())
            ) {
                // Minimal Google-style floating pill search bar
                Surface(
                    shape = RoundedCornerShape(28.dp),
                    color = MaterialTheme.colorScheme.surface,
                    shadowElevation = 1.dp,
                    modifier = Modifier
                        .statusBarsPadding()
                        .padding(horizontal = 14.dp, vertical = 10.dp)
                        .fillMaxWidth()
                        .height(52.dp)
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = { scope.launch { drawerState.open() } }) {
                            MatIcon(R.drawable.ic_menu, size = 22.dp)
                        }
                        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                            if (state.searchQuery.isEmpty()) {
                                Text(
                                    s.searchPlaceholder,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            BasicTextField(
                                value = state.searchQuery,
                                onValueChange = onSearchChange,
                                singleLine = true,
                                textStyle = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurface),
                                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                                keyboardActions = KeyboardActions(onSearch = { onSearchSubmit() }),
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                        if (state.searchQuery.isNotEmpty()) {
                            IconButton(onClick = {
                                onSearchChange("")
                                onSearchSubmit()
                            }) {
                                MatIcon(R.drawable.ic_close, size = 18.dp)
                            }
                        }
                        IconButton(onClick = onRefresh) {
                            MatIcon(R.drawable.ic_refresh, size = 20.dp)
                        }
                        Box(
                            modifier = Modifier
                                .padding(end = 6.dp)
                                .clip(CircleShape)
                                .clickable(onClick = onOpenSettings)
                        ) {
                            state.activeAccount?.let { SenderAvatar(it.displayName, it.email, size = 32.dp) }
                        }
                    }
                }

                // Active folder header
                val activeLabel = drawerLabels.firstOrNull { it.id == state.activeLabelId }
                Text(
                    text = activeLabel?.let { friendlyLabelName(it, s) } ?: state.activeLabelId,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)
                )

                PullToRefreshBox(
                    isRefreshing = state.isLoadingList,
                    onRefresh = onRefresh,
                    modifier = Modifier.weight(1f)
                ) {
                    if (state.messages.isEmpty() && !state.isLoadingList) {
                        LazyColumn(modifier = Modifier.fillMaxSize()) {
                            item {
                                EmptyState(R.drawable.ic_inbox, s.emptyTitle, s.emptyBody)
                            }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(start = 12.dp, end = 12.dp, top = 4.dp, bottom = 92.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(state.messages, key = { "${it.accountId}_${it.id}" }) { msg ->
                                val dismissState = rememberSwipeToDismissBoxState(
                                    confirmValueChange = { value ->
                                        when (value) {
                                            SwipeToDismissBoxValue.StartToEnd -> {
                                                onArchive(msg)
                                                true
                                            }
                                            SwipeToDismissBoxValue.EndToStart -> {
                                                onDelete(msg)
                                                true
                                            }
                                            else -> false
                                        }
                                    }
                                )
                                SwipeToDismissBox(
                                    state = dismissState,
                                    backgroundContent = {
                                        val isArchive = dismissState.targetValue == SwipeToDismissBoxValue.StartToEnd
                                        val color by animateColorAsState(
                                            when (dismissState.targetValue) {
                                                SwipeToDismissBoxValue.StartToEnd -> MaterialTheme.colorScheme.secondaryContainer
                                                SwipeToDismissBoxValue.EndToStart -> MaterialTheme.colorScheme.error.copy(alpha = 0.2f)
                                                else -> Color.Transparent
                                            },
                                            label = "swipeBg"
                                        )
                                        Box(
                                            modifier = Modifier
                                                .fillMaxSize()
                                                .clip(RoundedCornerShape(16.dp))
                                                .background(color)
                                                .padding(horizontal = 20.dp),
                                            contentAlignment = if (isArchive) Alignment.CenterStart else Alignment.CenterEnd
                                        ) {
                                            if (dismissState.targetValue != SwipeToDismissBoxValue.Settled) {
                                                MatIcon(
                                                    if (isArchive) R.drawable.ic_archive else R.drawable.ic_delete,
                                                    tint = if (isArchive) MaterialTheme.colorScheme.onSecondaryContainer else MaterialTheme.colorScheme.error,
                                                    size = 22.dp
                                                )
                                            }
                                        }
                                    }
                                ) {
                                    MessageRowCard(
                                        msg = msg,
                                        state = state,
                                        onClick = { onOpenMessage(msg) },
                                        onToggleStar = { onToggleStar(msg) },
                                        onCopyOtp = { code ->
                                            copyToClipboard(context, s.otpHeading, code) { onCopyNotice("${s.copied}: $code") }
                                        },
                                        onCopyLink = { url ->
                                            copyToClipboard(context, s.copyLink, url) { onCopyNotice(s.copied) }
                                        }
                                    )
                                }
                            }

                            if (state.nextPageToken != null) {
                                item {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = 8.dp),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (state.isLoadingMore) {
                                            CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(24.dp))
                                        } else {
                                            TextButton(onClick = onLoadMore) {
                                                Text(s.loadMore)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MessageRowCard(
    msg: MailSummary,
    state: MailHubUiState,
    onClick: () -> Unit,
    onToggleStar: () -> Unit,
    onCopyOtp: (String) -> Unit,
    onCopyLink: (String) -> Unit
) {
    val s = state.strings
    val containerColor = if (msg.isUnread) {
        MaterialTheme.colorScheme.surface
    } else {
        MaterialTheme.colorScheme.surfaceContainerLow
    }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = containerColor,
        tonalElevation = if (msg.isUnread) 1.dp else 0.dp,
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.Top
        ) {
            SenderAvatar(msg.senderName, msg.senderEmail.ifBlank { msg.senderName }, size = 40.dp)
            Spacer(Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = msg.senderName.ifBlank { msg.senderEmail },
                        style = MaterialTheme.typography.titleSmall.copy(
                            fontWeight = if (msg.isUnread) FontWeight.Bold else FontWeight.Medium
                        ),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = formatRelativeTime(msg.receivedAtMillis, state.language, s),
                        style = MaterialTheme.typography.labelSmall,
                        color = if (msg.isUnread) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Spacer(Modifier.height(2.dp))

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        text = msg.subject.ifBlank { s.noSubject },
                        style = MaterialTheme.typography.bodyMedium.copy(
                            fontWeight = if (msg.isUnread) FontWeight.SemiBold else FontWeight.Normal
                        ),
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    if (msg.hasAttachments) {
                        Spacer(Modifier.width(6.dp))
                        MatIcon(R.drawable.ic_attach, size = 15.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    IconButton(onClick = onToggleStar, modifier = Modifier.size(28.dp)) {
                        MatIcon(
                            if (msg.isStarred) R.drawable.ic_star_filled else R.drawable.ic_star_outline,
                            size = 18.dp,
                            tint = if (msg.isStarred) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                if (msg.snippet.isNotBlank()) {
                    Text(
                        text = msg.snippet,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                val primaryLink = msg.actionLinks.firstOrNull()
                if (msg.otpCode != null || primaryLink != null) {
                    Spacer(Modifier.height(8.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (msg.otpCode != null) {
                            OtpChip(code = msg.otpCode, label = s.copyCode) { onCopyOtp(msg.otpCode) }
                        }
                        if (primaryLink != null) {
                            ActionLinkChip(link = primaryLink, strings = s) { onCopyLink(primaryLink.url) }
                        }
                    }
                }
            }
        }
    }
}
