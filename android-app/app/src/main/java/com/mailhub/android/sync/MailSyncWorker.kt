package com.mailhub.android.sync

import android.Manifest
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.mailhub.android.MailHubApp
import com.mailhub.android.MainActivity
import com.mailhub.android.R
import com.mailhub.android.data.MailRepository
import com.mailhub.android.data.SecureStore
import java.util.concurrent.TimeUnit

/**
 * Periodic WorkManager sync checking INBOX for new unread emails and showing native notifications.
 */
class MailSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val store = SecureStore(applicationContext)
        if (!store.notificationsEnabled) return Result.success()

        val accounts = store.getAccounts()
        if (accounts.isEmpty()) return Result.success()

        val repo = MailRepository(store)
        for (account in accounts) {
            runCatching {
                val page = repo.fetchMessages(account, "INBOX")
                val unread = page.messages.filter { it.isUnread }
                val previous = store.getLastNotifiedIds(account.id)
                val currentIds = unread.map { it.id }.toSet()

                if (previous.isNotEmpty()) {
                    val fresh = unread.filter { it.id !in previous }
                    for (msg in fresh.take(5)) {
                        postNotification(account.email, msg.senderName, msg.subject, msg.snippet, msg.id.hashCode())
                    }
                }
                store.setLastNotifiedIds(account.id, currentIds)
            }
        }
        return Result.success()
    }

    private fun postNotification(
        accountEmail: String,
        sender: String,
        subject: String,
        snippet: String,
        notifId: Int
    ) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(applicationContext, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return
        }

        val intent = Intent(applicationContext, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            applicationContext,
            notifId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(applicationContext, MailHubApp.CHANNEL_NEW_MAIL)
            .setSmallIcon(R.drawable.ic_stat_mailhub)
            .setContentTitle(sender.ifBlank { accountEmail })
            .setContentText(subject)
            .setSubText(accountEmail)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$subject\n$snippet"))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pi)
            .build()

        val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(notifId, notification)
    }

    companion object {
        private const val WORK_NAME = "mailhub_periodic_sync"

        fun schedule(context: Context, enabled: Boolean) {
            val wm = WorkManager.getInstance(context)
            if (!enabled) {
                wm.cancelUniqueWork(WORK_NAME)
                return
            }
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = PeriodicWorkRequestBuilder<MailSyncWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()
            wm.enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                req
            )
        }
    }
}
