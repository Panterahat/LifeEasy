package com.example.lifeeasy   // change to match your actual package name

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.view.WindowManager
import android.content.pm.PackageManager
import android.media.RingtoneManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.app.DownloadManager
import android.content.ContentValues
import android.content.pm.ActivityInfo
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.WindowInsets
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.JavascriptInterface
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.example.lifeeasy.widgets.WidgetDataStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class SharedFileMeta(
    val id: String,
    val name: String,
    val mime: String,
    val size: Long,
    val path: String
)

class MainActivity : AppCompatActivity() {

    companion object {
        const val CHANNEL_ID = "life_easy_notifications_v2"
        const val CHANNEL_NAME = "LifeEasy Notifications"
    }

    private lateinit var webView: WebView
    private lateinit var connectivityManager: ConnectivityManager
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    var pendingSharedText: String? = null
    val pendingSharedFiles = mutableListOf<SharedFileMeta>()
    val allCachedSharedFiles = ConcurrentHashMap<String, SharedFileMeta>()
    private var speechRecognizer: SpeechRecognizer? = null

    private val requestNotificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { _ ->
        // Permission result handled
    }

    private val requestAudioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) {
            startSpeechToText()
        } else {
            Toast.makeText(this, "Microphone permission is required for voice input", Toast.LENGTH_SHORT).show()
            evaluateJs("window.onSpeechError && window.onSpeechError('Microphone permission denied')")
        }
    }

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            runOnUiThread {
                webView.evaluateJavascript(
                    "typeof processSyncQueue === 'function' && processSyncQueue()", null
                )
            }
        }
    }

    // Handles the file picker triggered by <input type="file"> (used by the Vault screen)
    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val data = result.data
        val results: Array<Uri>? = when {
            result.resultCode != RESULT_OK -> null
            data?.clipData != null -> {
                val count = data.clipData!!.itemCount
                Array(count) { i -> data.clipData!!.getItemAt(i).uri }
            }
            data?.data != null -> arrayOf(data.data!!)
            else -> null
        }
        fileChooserCallback?.onReceiveValue(results)
        fileChooserCallback = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        createNotificationChannel()
        checkAndRequestNotificationPermission()
        cancelLegacyGhostAlarms()

        webView = findViewById(R.id.webView)

        // ── Settings your offline-first architecture depends on ──
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true          // CRITICAL: without this, localStorage/STATE persistence silently does nothing
            cacheMode = WebSettings.LOAD_DEFAULT
            allowFileAccess = true
            mediaPlaybackRequiresUserGesture = false
        }

        // JS Bridge for notifications
        webView.addJavascriptInterface(AndroidInterface(this), "AndroidInterface")

        // Inspect WebView from Chrome DevTools at chrome://inspect on PC
        WebView.setWebContentsDebuggingEnabled(true)

        webView.webViewClient = object : WebViewClient() {
            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                super.onReceivedSslError(view, handler, error)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                checkAndSyncPendingWidgetActions()
            }
        }

        // Needed so <input type="file"> (Vault upload / drag-drop) actually opens a picker
        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback = filePathCallback
                val intent = fileChooserParams?.createIntent()
                    ?: Intent(Intent.ACTION_GET_CONTENT).apply { type = "*/*" }
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                return try {
                    filePickerLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, _, contentDisposition, mimetype, _ ->
            val filename = URLUtil.guessFileName(url, contentDisposition, mimetype)
            downloadFile(url, filename)
        }

        // Load your app from the bundled assets — file:///android_asset/ maps to app/src/main/assets/
        webView.loadUrl("file:///android_asset/www/index.html")

        // ── Back button: navigate in-app screens instead of closing the app ──
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "typeof handleAndroidBack === 'function' ? handleAndroidBack() : 'exit'"
                ) { result ->
                    if (result == "\"exit\"") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })

        // ── Instant sync on reconnect ──
        connectivityManager = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        connectivityManager.registerNetworkCallback(request, networkCallback)

        // Handle incoming shared links/text from other apps (e.g. YouTube, Chrome)
        handleSharedIntent(intent)
        handleTargetScreenIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        checkAndSyncPendingWidgetActions()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val notificationManager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager

            // Remove legacy default importance channel
            notificationManager.deleteNotificationChannel("life_easy_notifications")

            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "LifeEasy App Notifications"
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 250, 250, 250)
                enableLights(true)
                lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
            }
            notificationManager.createNotificationChannel(channel)
        }
    }

    fun checkAndRequestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestNotificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    fun sendNotification(title: String, message: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                requestNotificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                return
            }
        }

        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val defaultSoundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(message)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setSound(defaultSoundUri)
            .setVibrate(longArrayOf(0, 250, 250, 250))
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)

        with(NotificationManagerCompat.from(this)) {
            val hasPermission = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                    ActivityCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (hasPermission) {
                notify(System.currentTimeMillis().toInt(), builder.build())
            }
        }
    }

    private fun cancelLegacyGhostAlarms() {
        try {
            val alarmManager = getSystemService(ALARM_SERVICE) as AlarmManager
            val legacyIds = intArrayOf(0, Int.MAX_VALUE, ("2147483647".hashCode() and 0x7FFFFFFF))
            for (legacyId in legacyIds) {
                val intent = Intent(this, AlarmReceiver::class.java)
                val pendingIntent = PendingIntent.getBroadcast(
                    this,
                    legacyId,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.cancel(pendingIntent)
                pendingIntent.cancel()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun getSafeAlarmId(rawId: String?): Int {
        if (rawId == null) return 12345678
        val str = rawId.trim()
        if (str.isEmpty()) return 12345678
        val num = str.toLongOrNull()
        val id = if (num != null && num >= 0 && num <= Int.MAX_VALUE) {
            num.toInt()
        } else {
            (str.hashCode() and 0x7FFFFFFF)
        }
        return if (id == 0 || id == Int.MAX_VALUE) 12345678 else id
    }

    fun scheduleAlarm(rawId: String, triggerAtMillis: Long, title: String, message: String, isRecurring: Boolean, days: String = "") {
        try {
            if (triggerAtMillis <= System.currentTimeMillis() + 2000L) {
                return
            }

            val alarmId = getSafeAlarmId(rawId)
            Log.d("MainActivity", "scheduleAlarm: rawId=$rawId, alarmId=$alarmId, triggerAtMillis=$triggerAtMillis, title=$title, isRecurring=$isRecurring, days=$days")

            AlarmStorage.saveAlarm(this, rawId, triggerAtMillis, title, message, isRecurring, days)

            val alarmManager = getSystemService(ALARM_SERVICE) as AlarmManager
            val intent = Intent(this, AlarmReceiver::class.java).apply {
                putExtra("id", alarmId)
                putExtra("rawId", rawId)
                putExtra("title", title)
                putExtra("message", message)
                putExtra("isRecurring", isRecurring)
                putExtra("days", days)
                putExtra("triggerAtMillis", triggerAtMillis)
            }
            val pendingIntent = PendingIntent.getBroadcast(
                this,
                alarmId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            } else {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    fun cancelAlarm(rawId: String) {
        try {
            val alarmId = getSafeAlarmId(rawId)
            Log.d("MainActivity", "cancelAlarm: rawId=$rawId, alarmId=$alarmId")
            AlarmStorage.removeAlarm(this, rawId)
            val alarmManager = getSystemService(ALARM_SERVICE) as AlarmManager
            val intent = Intent(this, AlarmReceiver::class.java)
            val pendingIntent = PendingIntent.getBroadcast(
                this,
                alarmId,
                intent,
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            )
            if (pendingIntent != null) {
                alarmManager.cancel(pendingIntent)
                pendingIntent.cancel()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    fun hideSystemBars() {
        window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.hide(
                WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars()
            )
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_FULLSCREEN
                            or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    )
        }
    }

    fun showSystemBars() {
        window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.show(
                WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars()
            )
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
        }
    }

    fun lockLandscape() {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
    }

    fun unlockOrientation() {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }

    fun downloadFile(url: String, filename: String) {
        try {
            val request = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle(filename)
                setDescription("Downloading file from LifeEasy Vault...")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                setAllowedOverMetered(true)
                setAllowedOverRoaming(true)
            }
            val downloadManager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            downloadManager.enqueue(request)
            Toast.makeText(this, "Downloading $filename to Downloads folder... 📥", Toast.LENGTH_SHORT).show()
        } catch (e: Exception) {
            e.printStackTrace()
            try {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                startActivity(intent)
            } catch (_: Exception) {
                Toast.makeText(this, "Download failed: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    fun downloadBase64File(base64Data: String, filename: String, mimeType: String) {
        try {
            val cleanBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
            val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, filename)
                    put(MediaStore.Downloads.MIME_TYPE, mimeType)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {
                    contentResolver.openOutputStream(uri)?.use { os ->
                        os.write(bytes)
                    }
                    Toast.makeText(this, "Saved $filename to Downloads! 📥", Toast.LENGTH_SHORT).show()
                }
            } else {
                val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                val file = File(downloadsDir, filename)
                FileOutputStream(file).use { os ->
                    os.write(bytes)
                }
                Toast.makeText(this, "Saved $filename to Downloads! 📥", Toast.LENGTH_SHORT).show()
            }
        } catch (e: Exception) {
            e.printStackTrace()
            Toast.makeText(this, "Failed to save file: ${e.message}", Toast.LENGTH_LONG).show()
        }
    }

    class AndroidInterface(private val activity: MainActivity) {
        @JavascriptInterface
        fun syncWidgetData(tasksJson: String?, countersJson: String?, routinesJson: String?, plansJson: String?, academicJson: String?) {
            activity.runOnUiThread {
                WidgetDataStore.updateData(activity, tasksJson, countersJson, routinesJson, plansJson, academicJson)
            }
        }

        @JavascriptInterface
        fun sendNotification(title: String, message: String) {
            activity.runOnUiThread {
                activity.sendNotification(title, message)
            }
        }

        @JavascriptInterface
        fun scheduleAlarm(rawId: String?, triggerAtMillis: Long, title: String?, message: String?, isRecurring: Boolean, days: String?) {
            activity.runOnUiThread {
                if (!rawId.isNullOrBlank()) {
                    activity.scheduleAlarm(rawId, triggerAtMillis, title ?: "", message ?: "", isRecurring, days ?: "")
                }
            }
        }

        // Safety net: WebView matches bridge methods by argument count, so a JS call with
        // 5 args (no "days") would otherwise throw. Forward it to the 6-arg version.
        @JavascriptInterface
        fun scheduleAlarm(rawId: String?, triggerAtMillis: Long, title: String?, message: String?, isRecurring: Boolean) {
            scheduleAlarm(rawId, triggerAtMillis, title, message, isRecurring, "")
        }

        @JavascriptInterface
        fun ackWidgetActions() {
            activity.runOnUiThread {
                WidgetDataStore.clearPendingActions(activity)
            }
        }

        @JavascriptInterface
        fun getPendingSharedText(): String? {
            val text = activity.pendingSharedText
            activity.pendingSharedText = null
            return text
        }

        @JavascriptInterface
        fun cancelAlarm(rawId: String?) {
            activity.runOnUiThread {
                if (!rawId.isNullOrBlank()) {
                    activity.cancelAlarm(rawId)
                }
            }
        }

        @JavascriptInterface
        fun downloadFile(url: String, filename: String) {
            activity.runOnUiThread {
                activity.downloadFile(url, filename)
            }
        }

        @JavascriptInterface
        fun downloadBase64File(base64Data: String, filename: String, mimeType: String) {
            activity.runOnUiThread {
                activity.downloadBase64File(base64Data, filename, mimeType)
            }
        }

        @JavascriptInterface
        fun openExternalUrl(url: String) {
            activity.runOnUiThread {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                    activity.startActivity(intent)
                } catch (e: Exception) {
                    Toast.makeText(activity, "Could not open link: ${e.message}", Toast.LENGTH_SHORT).show()
                }
            }
        }

        @JavascriptInterface
        fun hideSystemBars() {
            activity.runOnUiThread {
                activity.hideSystemBars()
            }
        }

        @JavascriptInterface
        fun showSystemBars() {
            activity.runOnUiThread {
                activity.showSystemBars()
            }
        }

        @JavascriptInterface
        fun lockLandscape() {
            activity.runOnUiThread {
                activity.lockLandscape()
            }
        }

        @JavascriptInterface
        fun unlockOrientation() {
            activity.runOnUiThread {
                activity.unlockOrientation()
            }
        }

        @JavascriptInterface
        fun startSpeechToText() {
            activity.startSpeechToText()
        }

        @JavascriptInterface
        fun stopSpeechToText() {
            activity.stopSpeechToText()
        }

        @JavascriptInterface
        fun getPendingSharedFiles(): String {
            val metaArr = JSONArray()
            synchronized(activity.pendingSharedFiles) {
                for (m in activity.pendingSharedFiles) {
                    metaArr.put(JSONObject().apply {
                        put("id", m.id)
                        put("name", m.name)
                        put("mime", m.mime)
                        put("size", m.size)
                    })
                }
                activity.pendingSharedFiles.clear()
            }
            return metaArr.toString()
        }

        @JavascriptInterface
        fun readSharedFileChunk(id: String, offset: Long, length: Int): String {
            return try {
                val meta = activity.allCachedSharedFiles[id] ?: return ""
                val file = File(meta.path)
                if (!file.exists()) return ""
                RandomAccessFile(file, "r").use { raf ->
                    raf.seek(offset)
                    val buffer = ByteArray(length)
                    val bytesRead = raf.read(buffer)
                    if (bytesRead <= 0) "" else Base64.encodeToString(buffer, 0, bytesRead, Base64.NO_WRAP)
                }
            } catch (e: Exception) {
                e.printStackTrace()
                ""
            }
        }

        @JavascriptInterface
        fun clearSharedFiles() {
            synchronized(activity.pendingSharedFiles) {
                activity.pendingSharedFiles.clear()
            }
            for ((_, meta) in activity.allCachedSharedFiles) {
                try { File(meta.path).delete() } catch (_: Exception) {}
            }
            activity.allCachedSharedFiles.clear()
        }

        @JavascriptInterface
        fun keepScreenOn(keep: Boolean) {
            activity.runOnUiThread {
                if (keep) {
                    activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                } else {
                    activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                }
            }
        }

        @JavascriptInterface
        fun appReady() {
            activity.checkAndSyncPendingWidgetActions()
        }

        @JavascriptInterface
        fun getPendingWidgetActions(): String {
            return WidgetDataStore.peekPendingActions(activity).toString()
        }
    }

    private fun evaluateJs(js: String) {
        runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    fun startSpeechToText() {
        runOnUiThread {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED
            ) {
                requestAudioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                return@runOnUiThread
            }

            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                Toast.makeText(this, "Speech recognition is not available on this device", Toast.LENGTH_SHORT).show()
                evaluateJs("window.onSpeechError && window.onSpeechError('Speech recognition unavailable')")
                return@runOnUiThread
            }

            try {
                if (speechRecognizer == null) {
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this)
                }

                speechRecognizer?.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        evaluateJs("window.onSpeechListeningStatus && window.onSpeechListeningStatus('listening')")
                    }

                    override fun onBeginningOfSpeech() {
                        evaluateJs("window.onSpeechListeningStatus && window.onSpeechListeningStatus('speaking')")
                    }

                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {
                        evaluateJs("window.onSpeechListeningStatus && window.onSpeechListeningStatus('processing')")
                    }

                    override fun onError(error: Int) {
                        val errorMessage = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "Audio recording error"
                            SpeechRecognizer.ERROR_CLIENT -> "Client error"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Insufficient permissions"
                            SpeechRecognizer.ERROR_NETWORK -> "Network error"
                            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout"
                            SpeechRecognizer.ERROR_NO_MATCH -> "No speech recognized. Try speaking again."
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Recognizer is busy. Try again."
                            SpeechRecognizer.ERROR_SERVER -> "Server error"
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech input. Try speaking again."
                            else -> "Speech error ($error)"
                        }
                        evaluateJs("window.onSpeechError && window.onSpeechError(${JSONObject.quote(errorMessage)})")
                    }

                    override fun onResults(results: Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        if (!matches.isNullOrEmpty()) {
                            val text = matches[0]
                            evaluateJs("window.onSpeechResult && window.onSpeechResult(${JSONObject.quote(text)})")
                        } else {
                            evaluateJs("window.onSpeechError && window.onSpeechError('No speech recognized')")
                        }
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        if (!matches.isNullOrEmpty()) {
                            val text = matches[0]
                            evaluateJs("window.onSpeechPartialResult && window.onSpeechPartialResult(${JSONObject.quote(text)})")
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }

                speechRecognizer?.startListening(intent)
            } catch (e: Exception) {
                e.printStackTrace()
                evaluateJs("window.onSpeechError && window.onSpeechError(${JSONObject.quote("Speech error: " + e.message)})")
            }
        }
    }

    fun stopSpeechToText() {
        runOnUiThread {
            try {
                speechRecognizer?.stopListening()
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    fun checkAndSyncPendingWidgetActions() {
        val pendingObj = WidgetDataStore.peekPendingActions(this)
        val hasPendingTasks = (pendingObj.optJSONArray("tasks")?.length() ?: 0) > 0
        val hasPendingCounters = (pendingObj.optJSONArray("counters")?.length() ?: 0) > 0

        if (hasPendingTasks || hasPendingCounters) {
            val jsonStr = JSONObject.quote(pendingObj.toString())
            evaluateJs("typeof handlePendingWidgetActions === 'function' && handlePendingWidgetActions($jsonStr)")
        }
    }

    private fun handleTargetScreenIntent(intent: Intent?) {
        if (intent == null) return
        val targetScreen = intent.getStringExtra("target_screen")
        val openModal = intent.getStringExtra("open_modal")
        if (!targetScreen.isNullOrEmpty()) {
            val safeScreen = JSONObject.quote(targetScreen)
            val safeModal = if (!openModal.isNullOrEmpty()) JSONObject.quote(openModal) else "null"
            webView.postDelayed({
                evaluateJs("typeof navTo === 'function' && navTo($safeScreen); if ($safeModal !== null && typeof openModalByName === 'function') openModalByName($safeModal);")
            }, 800)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleSharedIntent(intent)
        handleTargetScreenIntent(intent)
    }

    private fun purgeOldSharedCache() {
        try {
            val dir = File(cacheDir, "shared")
            if (dir.exists()) {
                val now = System.currentTimeMillis()
                dir.listFiles()?.forEach { file ->
                    if (now - file.lastModified() > 24 * 3600 * 1000L) {
                        file.delete()
                    }
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun handleSharedIntent(intent: Intent?) {
        if (intent == null) return
        purgeOldSharedCache()
        val action = intent.action ?: return
        val type = intent.type ?: ""

        if (action == Intent.ACTION_SEND && type.startsWith("text/") && !intent.hasExtra(Intent.EXTRA_STREAM)) {
            val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT) ?: intent.getStringExtra(Intent.EXTRA_SUBJECT)
            if (!sharedText.isNullOrBlank()) {
                pendingSharedText = sharedText
                val jsonSafeText = JSONObject.quote(sharedText)
                webView.postDelayed({
                    webView.evaluateJavascript(
                        "typeof handleSharedLink === 'function' && handleSharedLink($jsonSafeText)",
                        null
                    )
                }, 500)
            }
            return
        }

        val uris = mutableListOf<Uri>()
        if (action == Intent.ACTION_SEND) {
            val uri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (uri != null) uris.add(uri)
        } else if (action == Intent.ACTION_SEND_MULTIPLE) {
            val uriList: ArrayList<Uri>? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)
            }
            if (uriList != null) uris.addAll(uriList)
        }

        if (uris.isNotEmpty()) {
            intent.action = null
            intent.removeExtra(Intent.EXTRA_STREAM)

            Executors.newSingleThreadExecutor().execute {
                val cacheDirShared = File(cacheDir, "shared")
                if (!cacheDirShared.exists()) cacheDirShared.mkdirs()

                val newMetaList = mutableListOf<SharedFileMeta>()
                for (uri in uris) {
                    try {
                        var name = "shared_file_${System.currentTimeMillis()}"
                        var size = 0L
                        contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                            val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                            if (cursor.moveToFirst()) {
                                if (nameIdx != -1) name = cursor.getString(nameIdx) ?: name
                                if (sizeIdx != -1) size = cursor.getLong(sizeIdx)
                            }
                        }
                        val mime = contentResolver.getType(uri) ?: "application/octet-stream"
                        val safeId = "file_${System.currentTimeMillis()}_${(1000..9999).random()}"
                        val destFile = File(cacheDirShared, "${safeId}_${name.replace("[^a-zA-Z0-9._-]".toRegex(), "_")}")

                        contentResolver.openInputStream(uri)?.use { input ->
                            FileOutputStream(destFile).use { output ->
                                input.copyTo(output)
                            }
                        }
                        if (size <= 0) size = destFile.length()
                        val meta = SharedFileMeta(safeId, name, mime, size, destFile.absolutePath)
                        newMetaList.add(meta)
                        allCachedSharedFiles[safeId] = meta
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                }

                if (newMetaList.isNotEmpty()) {
                    synchronized(pendingSharedFiles) {
                        pendingSharedFiles.addAll(newMetaList)
                    }
                    val metaArr = JSONArray()
                    for (m in newMetaList) {
                        metaArr.put(JSONObject().apply {
                            put("id", m.id)
                            put("name", m.name)
                            put("mime", m.mime)
                            put("size", m.size)
                        })
                    }
                    val jsonStr = JSONObject.quote(metaArr.toString())
                    runOnUiThread {
                        webView.postDelayed({
                            evaluateJs("typeof handleSharedFiles === 'function' && handleSharedFiles($jsonStr)")
                        }, 500)
                    }
                }
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        try {
            speechRecognizer?.destroy()
            speechRecognizer = null
        } catch (e: Exception) {
            e.printStackTrace()
        }
        connectivityManager.unregisterNetworkCallback(networkCallback)
    }
}