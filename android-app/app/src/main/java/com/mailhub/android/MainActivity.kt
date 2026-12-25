package com.mailhub.android

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import com.mailhub.android.data.AppLanguage
import com.mailhub.android.data.ComposeDraft
import com.mailhub.android.data.ThemeMode
import com.mailhub.android.ui.ComposeSheet
import com.mailhub.android.ui.ConnectScreen
import com.mailhub.android.ui.InboxScreen
import com.mailhub.android.ui.LoadingDetailOverlay
import com.mailhub.android.ui.MailHubTheme
import com.mailhub.android.ui.MailHubViewModel
import com.mailhub.android.ui.MessageDetailScreen
import com.mailhub.android.ui.SettingsSheet

class MainActivity : ComponentActivity() {

    private val viewModel: MailHubViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        handleOAuthIntent(intent)

        setContent {
            val state by viewModel.state.collectAsState()
            val snackbarHostState = remember { SnackbarHostState() }
            val context = LocalContext.current
            val isDark = when (state.themeMode) {
                ThemeMode.LIGHT -> false
                ThemeMode.DARK -> true
                ThemeMode.SYSTEM -> isSystemInDarkTheme()
            }

            SideEffect {
                val controller = WindowCompat.getInsetsController(window, window.decorView)
                controller.isAppearanceLightStatusBars = !isDark
                controller.isAppearanceLightNavigationBars = !isDark
            }

            val notifLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestPermission()
            ) { granted ->
                viewModel.setNotificationsEnabled(granted)
            }

            LaunchedEffect(state.notice, state.error) {
                val text = state.notice ?: state.error
                if (!text.isNullOrBlank()) {
                    snackbarHostState.showSnackbar(text)
                    viewModel.clearFeedback()
                }
            }

            val direction = if (state.language.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr
            CompositionLocalProvider(LocalLayoutDirection provides direction) {
                MailHubTheme(themeMode = state.themeMode) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        if (state.accounts.isEmpty() || state.showConnectModal) {
                            BackHandler(enabled = state.accounts.isNotEmpty() && state.showConnectModal) {
                                viewModel.setShowConnectModal(false)
                            }
                            ConnectScreen(
                                state = state,
                                canDismiss = state.accounts.isNotEmpty(),
                                onDismiss = { viewModel.setShowConnectModal(false) },
                                onToggleLanguage = {
                                    viewModel.setLanguage(
                                        if (state.language == AppLanguage.FA) AppLanguage.EN else AppLanguage.FA
                                    )
                                },
                                onCycleTheme = {
                                    val next = when (state.themeMode) {
                                        ThemeMode.SYSTEM -> ThemeMode.DARK
                                        ThemeMode.DARK -> ThemeMode.LIGHT
                                        ThemeMode.LIGHT -> ThemeMode.SYSTEM
                                    }
                                    viewModel.setThemeMode(next)
                                },
                                onConnectImap = viewModel::connectImap,
                                onStartOAuth = viewModel::startOAuth,
                                onCopyText = { viewModel.showNotice(state.strings.copied) },
                                onDismissOnboarding = viewModel::dismissOnboarding
                            )
                        } else {
                            val activeDetail = state.selectedDetail
                            Scaffold(
                                snackbarHost = { SnackbarHost(snackbarHostState) }
                            ) { innerPadding ->
                                Box(modifier = Modifier.fillMaxSize()) {
                                    if (activeDetail != null) {
                                        BackHandler { viewModel.closeDetail() }
                                        MessageDetailScreen(
                                            detail = activeDetail,
                                            state = state,
                                            onBack = viewModel::closeDetail,
                                            onToggleStar = { viewModel.toggleStar(activeDetail.summary) },
                                            onToggleRead = { viewModel.toggleRead(activeDetail.summary) },
                                            onArchive = { viewModel.archiveMessage(activeDetail.summary) },
                                            onDelete = { viewModel.deleteMessage(activeDetail.summary) },
                                            onReply = {
                                                val subj = activeDetail.summary.subject
                                                val replySubj = if (subj.startsWith("Re:", true)) subj else "Re: $subj"
                                                viewModel.openCompose(
                                                    ComposeDraft(
                                                        to = activeDetail.summary.senderEmail,
                                                        subject = replySubj,
                                                        body = "",
                                                        inReplyTo = activeDetail.messageIdHeader,
                                                        references = activeDetail.referencesHeader,
                                                        threadId = activeDetail.summary.threadId
                                                    )
                                                )
                                            },
                                            onDownloadAttachment = { att ->
                                                viewModel.downloadAttachment(activeDetail, att)
                                            },
                                            onCopyNotice = viewModel::showNotice
                                        )
                                    } else {
                                        InboxScreen(
                                            state = state,
                                            onSelectAccount = viewModel::selectAccount,
                                            onSelectLabel = viewModel::selectLabel,
                                            onSearchChange = viewModel::updateSearchQuery,
                                            onSearchSubmit = viewModel::submitSearch,
                                            onRefresh = viewModel::refreshAll,
                                            onLoadMore = { viewModel.refreshMessages(reset = false) },
                                            onOpenMessage = viewModel::openMessage,
                                            onToggleStar = viewModel::toggleStar,
                                            onArchive = viewModel::archiveMessage,
                                            onDelete = viewModel::deleteMessage,
                                            onCompose = {
                                                viewModel.openCompose(ComposeDraft(to = "", subject = "", body = ""))
                                            },
                                            onAddAccount = { viewModel.setShowConnectModal(true) },
                                            onOpenSettings = { viewModel.setShowSettings(true) },
                                            onCopyNotice = viewModel::showNotice
                                        )
                                    }
                                    if (state.isLoadingDetail) {
                                        LoadingDetailOverlay()
                                    }
                                    @Suppress("UNUSED_EXPRESSION")
                                    innerPadding
                                }
                            }
                        }

                        if (state.showSettings) {
                            SettingsSheet(
                                state = state,
                                onDismiss = { viewModel.setShowSettings(false) },
                                onSelectLanguage = viewModel::setLanguage,
                                onSelectTheme = viewModel::setThemeMode,
                                onToggleNotifications = { enabled ->
                                    if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                                        != PackageManager.PERMISSION_GRANTED
                                    ) {
                                        notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                    } else {
                                        viewModel.setNotificationsEnabled(enabled)
                                    }
                                },
                                onRemoveAccount = viewModel::removeAccount,
                                onAddAccount = { viewModel.setShowConnectModal(true) },
                                onClearCache = viewModel::clearCache,
                                onCopyNotice = viewModel::showNotice
                            )
                        }

                        state.composeDraft?.let { draft ->
                            ComposeSheet(
                                initial = draft,
                                strings = state.strings,
                                isSending = state.isSending,
                                onDismiss = viewModel::closeCompose,
                                onSend = viewModel::sendDraft
                            )
                        }
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleOAuthIntent(intent)
    }

    private fun handleOAuthIntent(intent: Intent?) {
        val uri = intent?.data ?: return
        if (uri.scheme == "com.mailhub.android" && uri.path?.startsWith("/oauth2redirect") == true) {
            val code = uri.getQueryParameter("code")
            val stateParam = uri.getQueryParameter("state")
            val err = uri.getQueryParameter("error")
            viewModel.handleOAuthCallback(code, stateParam, err)
        }
    }
}
