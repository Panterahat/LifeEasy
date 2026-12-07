package com.example.lifeeasy.widgets

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class WidgetUpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        WidgetDataStore.notifyAllWidgets(context)
    }
}
