package com.mailhub.android.ui

import android.app.Application
import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mailhub.android.data.AccountCredentials
import com.mailhub.android.data.AppLanguage
import com.mailhub.android.data.AttachmentMeta
import com.mailhub.android.data.ComposeDraft
import com.mailhub.android.data.MailDetail
import com.mailhub.android.data.MailLabel
import com.mailhub.android.data.MailRepository
import com.mailhub.android.data.MailSummary
import com.mailhub.android.data.OAuthManager
import com.mailhub.android.data.SecureStore
import com.mailhub.android.data.ThemeMode
import com.mailhub.android.sync.MailSyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

data class MailHubUiState(
    val language: AppLanguage = AppLanguage.FA,
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val notificationsEnabled: Boolean = true,
    val accounts: List<AccountCredentials> = emptyList(),
    val activeAccountId: String? = null,
    val labels: List<MailLabel> = emptyList(),
    val activeLabelId: String = "INBOX",
    val messages: List<MailSummary> = emptyList(),
    val nextPageToken: String? = null,
    val searchQuery: String = "",
    val selectedDetail: MailDetail? = null,
    val isConnecting: Boolean = false,
    val isLoadingList: Boolean = false,
    val isLoadingMore: Boolean = false,
    val isLoadingDetail: Boolean = false,
    val isSending: Boolean = false,
    val showConnectModal: Boolean = false,
    val showSettings: Boolean = false,
    val composeDraft: ComposeDraft? = null,
    val notice: String? = null,
    val error: String? = null,
    val defaultOAuthClientId: String = "",
    val onboardingDone: Boolean = false
) {
    val activeAccount: AccountCredentials?
        get() = accounts.firstOrNull { it.id == activeAccountId } ?: accounts.firstOrNull()
    val strings: AppStrings
        get() = stringsFor(language)
}

class MailHubViewModel(application: Application) : AndroidViewModel(application) {

    val store = SecureStore(application)
    private val repo = MailRepository(store)

    private val _state = MutableStateFlow(
        MailHubUiState(
            language = store.language,
            themeMode = store.themeMode,
            notificationsEnabled = store.notificationsEnabled,
            accounts = store.getAccounts(),
            activeAccountId = store.activeAccountId,
            defaultOAuthClientId = store.defaultOAuthClientId,
            onboardingDone = store.onboardingDone
        )
    )
    val state: StateFlow<MailHubUiState> = _state.asStateFlow()

    init {
        val acc = _state.value.activeAccount
        if (acc != null) {
            val cached = store.loadCachedMessages(acc.id, "INBOX")
            _state.update { it.copy(messages = cached) }
            MailSyncWorker.schedule(application, store.notificationsEnabled)
            refreshAll()
        }
    }

    fun setLanguage(language: AppLanguage) {
        store.language = language
        _state.update { it.copy(language = language) }
    }

    fun setThemeMode(mode: ThemeMode) {
        store.themeMode = mode
        _state.update { it.copy(themeMode = mode) }
    }

    fun setNotificationsEnabled(enabled: Boolean) {
        store.notificationsEnabled = enabled
        MailSyncWorker.schedule(getApplication(), enabled)
        _state.update { it.copy(notificationsEnabled = enabled) }
    }

    fun dismissOnboarding() {
        store.onboardingDone = true
        _state.update { it.copy(onboardingDone = true) }
    }

    fun showNotice(message: String) {
        _state.update { it.copy(notice = message) }
    }

    fun clearFeedback() {
        _state.update { it.copy(notice = null, error = null) }
    }

    fun setShowConnectModal(show: Boolean) {
        _state.update { it.copy(showConnectModal = show, error = null) }
    }

    fun setShowSettings(show: Boolean) {
        _state.update { it.copy(showSettings = show) }
    }

    fun openCompose(draft: ComposeDraft) {
        _state.update { it.copy(composeDraft = draft) }
    }

    fun closeCompose() {
        _state.update { it.copy(composeDraft = null) }
    }

    fun updateSearchQuery(query: String) {
        _state.update { it.copy(searchQuery = query) }
    }

    fun submitSearch() {
        refreshMessages(reset = true)
    }

    fun handleOAuthCallback(code: String?, stateParam: String?, errorParam: String?) {
        if (!errorParam.isNullOrBlank()) {
            _state.update { it.copy(isConnecting = false, error = errorParam) }
            return
        }
        if (code.isNullOrBlank() || stateParam.isNullOrBlank()) return
        viewModelScope.launch {
            _state.update { it.copy(isConnecting = true, error = null) }
            runCatching {
                repo.completeOAuthSignIn(code, stateParam)
            }.onSuccess { acc ->
                val list = store.getAccounts()
                _state.update {
                    it.copy(
                        isConnecting = false,
                        accounts = list,
                        activeAccountId = acc.id,
                        activeLabelId = "INBOX",
                        showConnectModal = false,
                        defaultOAuthClientId = store.defaultOAuthClientId,
                        selectedDetail = null
                    )
                }
                MailSyncWorker.schedule(getApplication(), store.notificationsEnabled)
                refreshAll()
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isConnecting = false,
                        error = err.message ?: "OAuth sign-in failed"
                    )
                }
            }
        }
    }

    fun startOAuth(clientId: String, activityContext: android.content.Context) {
        runCatching {
            OAuthManager.startAuthorization(activityContext, store, clientId)
            _state.update { it.copy(defaultOAuthClientId = clientId.trim(), error = null) }
        }.onFailure { err ->
            _state.update { it.copy(error = err.message ?: "Unable to open browser") }
        }
    }

    fun connectImap(
        email: String,
        password: String,
        displayName: String,
        imapHost: String,
        imapPort: Int,
        smtpHost: String,
        smtpPort: Int
    ) {
        viewModelScope.launch {
            _state.update { it.copy(isConnecting = true, error = null) }
            runCatching {
                repo.connectImapAccount(
                    email = email,
                    password = password,
                    displayName = displayName,
                    imapHost = imapHost,
                    imapPort = imapPort,
                    smtpHost = smtpHost,
                    smtpPort = smtpPort
                )
            }.onSuccess { acc ->
                val list = store.getAccounts()
                _state.update {
                    it.copy(
                        isConnecting = false,
                        accounts = list,
                        activeAccountId = acc.id,
                        activeLabelId = "INBOX",
                        showConnectModal = false,
                        selectedDetail = null
                    )
                }
                MailSyncWorker.schedule(getApplication(), store.notificationsEnabled)
                refreshAll()
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isConnecting = false,
                        error = err.message ?: "Connection failed"
                    )
                }
            }
        }
    }

    fun selectAccount(accountId: String) {
        store.activeAccountId = accountId
        val cached = store.loadCachedMessages(accountId, "INBOX")
        _state.update {
            it.copy(
                activeAccountId = accountId,
                activeLabelId = "INBOX",
                searchQuery = "",
                selectedDetail = null,
                messages = cached,
                nextPageToken = null
            )
        }
        refreshAll()
    }

    fun removeAccount(accountId: String) {
        store.removeAccount(accountId)
        val remaining = store.getAccounts()
        val nextId = remaining.firstOrNull()?.id
        _state.update {
            it.copy(
                accounts = remaining,
                activeAccountId = nextId,
                labels = emptyList(),
                messages = if (nextId != null) store.loadCachedMessages(nextId, "INBOX") else emptyList(),
                selectedDetail = null
            )
        }
        if (nextId != null) refreshAll()
    }

    fun selectLabel(labelId: String) {
        val acc = _state.value.activeAccount ?: return
        val cached = store.loadCachedMessages(acc.id, labelId)
        _state.update {
            it.copy(
                activeLabelId = labelId,
                searchQuery = "",
                selectedDetail = null,
                messages = cached,
                nextPageToken = null
            )
        }
        refreshMessages(reset = true)
    }

    fun refreshAll() {
        val acc = _state.value.activeAccount ?: return
        viewModelScope.launch {
            _state.update { it.copy(isLoadingList = true, error = null) }
            runCatching {
                val labels = repo.fetchLabels(acc)
                val page = repo.fetchMessages(acc, _state.value.activeLabelId, _state.value.searchQuery, null)
                labels to page
            }.onSuccess { (labels, page) ->
                _state.update {
                    it.copy(
                        isLoadingList = false,
                        labels = labels,
                        messages = page.messages,
                        nextPageToken = page.nextPageToken
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isLoadingList = false,
                        error = err.message ?: "Sync failed"
                    )
                }
            }
        }
    }

    fun refreshMessages(reset: Boolean) {
        val acc = _state.value.activeAccount ?: return
        val token = if (reset) null else _state.value.nextPageToken
        if (!reset && token == null) return
        viewModelScope.launch {
            _state.update {
                if (reset) it.copy(isLoadingList = true, error = null)
                else it.copy(isLoadingMore = true, error = null)
            }
            runCatching {
                repo.fetchMessages(acc, _state.value.activeLabelId, _state.value.searchQuery, token)
            }.onSuccess { page ->
                _state.update {
                    val combined = if (reset) page.messages else (it.messages + page.messages).distinctBy { m -> m.id }
                    it.copy(
                        isLoadingList = false,
                        isLoadingMore = false,
                        messages = combined,
                        nextPageToken = page.nextPageToken
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(
                        isLoadingList = false,
                        isLoadingMore = false,
                        error = err.message ?: "Failed to load messages"
                    )
                }
            }
        }
    }

    fun openMessage(summary: MailSummary) {
        val acc = _state.value.activeAccount ?: return
        viewModelScope.launch {
            _state.update { it.copy(isLoadingDetail = true, error = null) }
            runCatching {
                val detail = repo.fetchDetail(acc, summary.folderId, summary.id)
                if (summary.isUnread) {
                    runCatching { repo.setRead(acc, summary.folderId, summary.id, true) }
                }
                detail
            }.onSuccess { detail ->
                _state.update { st ->
                    val updatedList = st.messages.map { m ->
                        if (m.id == summary.id) m.copy(isUnread = false) else m
                    }
                    st.copy(
                        isLoadingDetail = false,
                        selectedDetail = detail.copy(summary = detail.summary.copy(isUnread = false)),
                        messages = updatedList
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(isLoadingDetail = false, error = err.message ?: "Failed to open email")
                }
            }
        }
    }

    fun closeDetail() {
        _state.update { it.copy(selectedDetail = null) }
    }

    fun toggleStar(summary: MailSummary) {
        val acc = _state.value.activeAccount ?: return
        val target = !summary.isStarred
        _state.update { st ->
            st.copy(
                messages = st.messages.map { if (it.id == summary.id) it.copy(isStarred = target) else it },
                selectedDetail = st.selectedDetail?.let { d ->
                    if (d.summary.id == summary.id) d.copy(summary = d.summary.copy(isStarred = target)) else d
                }
            )
        }
        viewModelScope.launch {
            runCatching { repo.setStarred(acc, summary.folderId, summary.id, target) }
                .onFailure { err ->
                    _state.update { it.copy(error = err.message) }
                    refreshMessages(reset = true)
                }
        }
    }

    fun toggleRead(summary: MailSummary) {
        val acc = _state.value.activeAccount ?: return
        val markAsRead = summary.isUnread
        _state.update { st ->
            st.copy(
                messages = st.messages.map { if (it.id == summary.id) it.copy(isUnread = !markAsRead) else it },
                selectedDetail = st.selectedDetail?.let { d ->
                    if (d.summary.id == summary.id) d.copy(summary = d.summary.copy(isUnread = !markAsRead)) else d
                }
            )
        }
        viewModelScope.launch {
            runCatching { repo.setRead(acc, summary.folderId, summary.id, markAsRead) }
                .onFailure { err -> _state.update { it.copy(error = err.message) } }
        }
    }

    fun archiveMessage(summary: MailSummary) {
        val acc = _state.value.activeAccount ?: return
        val s = _state.value.strings
        _state.update { st ->
            st.copy(
                messages = st.messages.filterNot { it.id == summary.id },
                selectedDetail = if (st.selectedDetail?.summary?.id == summary.id) null else st.selectedDetail,
                notice = s.archivedNotice
            )
        }
        viewModelScope.launch {
            runCatching { repo.archive(acc, summary.folderId, summary.id) }
                .onFailure { err ->
                    _state.update { it.copy(error = err.message) }
                    refreshMessages(reset = true)
                }
        }
    }

    fun deleteMessage(summary: MailSummary) {
        val acc = _state.value.activeAccount ?: return
        val s = _state.value.strings
        _state.update { st ->
            st.copy(
                messages = st.messages.filterNot { it.id == summary.id },
                selectedDetail = if (st.selectedDetail?.summary?.id == summary.id) null else st.selectedDetail,
                notice = s.deletedNotice
            )
        }
        viewModelScope.launch {
            runCatching { repo.delete(acc, summary.folderId, summary.id) }
                .onFailure { err ->
                    _state.update { it.copy(error = err.message) }
                    refreshMessages(reset = true)
                }
        }
    }

    fun sendDraft(draft: ComposeDraft) {
        val acc = _state.value.activeAccount ?: return
        val s = _state.value.strings
        viewModelScope.launch {
            _state.update { it.copy(isSending = true, error = null) }
            runCatching {
                repo.send(acc, draft)
            }.onSuccess {
                _state.update {
                    it.copy(
                        isSending = false,
                        composeDraft = null,
                        notice = s.sentSuccess
                    )
                }
            }.onFailure { err ->
                _state.update {
                    it.copy(isSending = false, error = err.message ?: "Failed to send")
                }
            }
        }
    }

    fun downloadAttachment(detail: MailDetail, attachment: AttachmentMeta) {
        val acc = _state.value.activeAccount ?: return
        val s = _state.value.strings
        viewModelScope.launch {
            runCatching {
                val bytes = repo.downloadAttachment(acc, detail.summary.folderId, detail.summary.id, attachment)
                saveToDownloads(attachment.filename, attachment.mimeType, bytes)
            }.onSuccess {
                _state.update { it.copy(notice = "${s.savedToDownloads}: ${attachment.filename}") }
            }.onFailure { err ->
                _state.update { it.copy(error = err.message ?: "Attachment download failed") }
            }
        }
    }

    private suspend fun saveToDownloads(filename: String, mimeType: String, bytes: ByteArray) =
        withContext(Dispatchers.IO) {
            val ctx = getApplication<Application>()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, filename)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    ?: throw IllegalStateException("Cannot create download entry")
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                values.clear()
                values.put(MediaStore.Downloads.IS_PENDING, 0)
                ctx.contentResolver.update(uri, values, null, null)
            } else {
                @Suppress("DEPRECATION")
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                dir.mkdirs()
                File(dir, filename).writeBytes(bytes)
            }
        }

    fun clearCache() {
        store.clearAllCache()
        _state.update { it.copy(notice = it.strings.cacheCleared) }
    }
}
