package com.mailhub.android

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

class MailHubApp : Application() {
    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_NEW_MAIL,
                "New Emails",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Alerts for incoming emails in MailHub"
            }
            getSystemService(NotificationManager::class.java)
                ?.createNotificationChannel(channel)
        }
    }

    companion object {
        const val CHANNEL_NEW_MAIL = "mailhub_new_mail"
    }
}
