package com.personal.musicplayer

import android.annotation.SuppressLint
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.core.app.ActivityCompat
import android.content.pm.PackageManager
import android.Manifest
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.personal.musicplayer.data.network.InnerTubeClient
import com.personal.musicplayer.service.BackgroundAudioService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.URLDecoder

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private val tubeClient = InnerTubeClient()

    companion object {
        private const val TAG = "AbhiMusic"
        var instance: MainActivity? = null
    }

    fun togglePlayFromNotification() {
        runOnUiThread {
            webView.evaluateJavascript("if (window.togglePlayPause) window.togglePlayPause();", null)
        }
    }

    fun nextTrackFromNotification() {
        runOnUiThread {
            webView.evaluateJavascript("if (window.playNext) window.playNext();", null)
        }
    }

    fun prevTrackFromNotification() {
        runOnUiThread {
            webView.evaluateJavascript("if (window.playPrev) window.playPrev();", null)
        }
    }

    fun seekFromNotification(posMs: Long) {
        runOnUiThread {
            webView.evaluateJavascript("if (window.seekToMs) window.seekToMs($posMs);", null)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        instance = this

        // Ensure window layout respects system insets so status bar is NOT covered or overlapped
        WindowCompat.setDecorFitsSystemWindows(window, true)

        // Request POST_NOTIFICATIONS on Android 13+ so notification appears on lock screen and status bar
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ActivityCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 101)
            }
        }

        webView = object : WebView(this) {
            override fun onWindowVisibilityChanged(visibility: Int) {
                // Force WebView to always report VISIBLE so Chromium engine keeps playing audio when app is minimized
                super.onWindowVisibilityChanged(android.view.View.VISIBLE)
            }
        }.apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = true
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }

            addJavascriptInterface(WebAppInterface(), "AndroidBridge")

            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    Log.d(TAG, "JS: [${consoleMessage?.messageLevel()}] ${consoleMessage?.message()} (${consoleMessage?.sourceId()}:${consoleMessage?.lineNumber()})")
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val url = request?.url?.toString() ?: return null

                    // Intercept any search/suggestions/related/details API call regardless of host scheme
                    if (url.contains("/api/search")) {
                        return handleSearchRequest(url)
                    } else if (url.contains("/api/trending")) {
                        return handleSearchRequest(url.replace("/api/trending", "/api/search?q=Top+Music+Hits+2026"))
                    } else if (url.contains("/api/suggestions")) {
                        return handleSuggestionsRequest(url)
                    } else if (url.contains("/api/details")) {
                        return handleDetailsRequest(url)
                    } else if (url.contains("/api/stream")) {
                        return handleStreamRequest(url)
                    } else if (url.contains("/api/download-audio")) {
                        return handleDownloadAudioProxy(url)
                    } else if (url.contains("/api/related")) {
                        return handleRelatedRequest(url)
                    }

                    // Serve local assets (css, js, images) for https://abhimusic.local/
                    if (url.startsWith("https://abhimusic.local/")) {
                        val path = url.removePrefix("https://abhimusic.local/").substringBefore("?")
                        if (path.isNotEmpty()) {
                            try {
                                val mime = when {
                                    path.endsWith(".css") -> "text/css"
                                    path.endsWith(".js") -> "application/javascript"
                                    path.endsWith(".png") -> "image/png"
                                    path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
                                    path.endsWith(".svg") -> "image/svg+xml"
                                    path.endsWith(".html") -> "text/html"
                                    else -> "application/octet-stream"
                                }
                                val inputStream = assets.open(path)
                                return WebResourceResponse(mime, "UTF-8", inputStream)
                            } catch (e: Exception) {
                                Log.w(TAG, "Asset not found: $path")
                            }
                        }
                    }

                    return super.shouldInterceptRequest(view, request)
                }
            }
        }

        // Apply Window Insets listener so WebView content padding leaves space for device status bar AND system navigation bar
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(0, systemBars.top, 0, systemBars.bottom)
            insets
        }

        setContentView(webView)
        // Load with https origin base so YouTube IFrame API and relative fetch('/api/search') work seamlessly
        val htmlContent = assets.open("index.html").bufferedReader().use { it.readText() }
        webView.loadDataWithBaseURL("https://abhimusic.local/", htmlContent, "text/html", "UTF-8", null)
    }

    override fun onPause() {
        super.onPause()
        // Do NOT call webView.onPause() or webView.pauseTimers()
        // Keep WebView and its JavaScript/audio engine running in background
    }

    override fun onStop() {
        super.onStop()
        // Do NOT pause WebView audio or timers when activity stops (minimized)
    }

    override fun onDestroy() {
        super.onDestroy()
        BackgroundAudioService.stop(this)
    }

    private fun createJsonResponse(jsonString: String): WebResourceResponse {
        val stream = ByteArrayInputStream(jsonString.toByteArray(Charsets.UTF_8))
        val response = WebResourceResponse("application/json", "UTF-8", stream)
        response.responseHeaders = mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Access-Control-Allow-Methods" to "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers" to "Content-Type",
            "Content-Type" to "application/json; charset=utf-8"
        )
        return response
    }

    private fun handleSearchRequest(url: String): WebResourceResponse {
        val query = extractQueryParam(url, "q")
        val continuation = extractQueryParam(url, "continuation")

        Log.d(TAG, "Intercepted /api/search with query: '$query'")

        val results = runBlocking(Dispatchers.IO) {
            try {
                tubeClient.search(query.ifEmpty { "Top Music Hits 2026" })
            } catch (e: Exception) {
                Log.e(TAG, "Search error in background", e)
                emptyList()
            }
        }

        Log.d(TAG, "Fetched ${results.size} songs for query '$query'")

        val jsonArray = JSONArray()
        for (song in results) {
            val obj = JSONObject().apply {
                put("id", song.id)
                put("title", song.title)
                put("artist", song.artist)
                put("duration", song.durationText)
                put("thumbnail", song.thumbnailUrl)
            }
            jsonArray.put(obj)
        }

        val responseJson = JSONObject().apply {
            put("results", jsonArray)
            put("continuation", JSONObject.NULL)
        }

        return createJsonResponse(responseJson.toString())
    }

    private fun handleSuggestionsRequest(url: String): WebResourceResponse {
        val query = extractQueryParam(url, "q")
        val suggestions = runBlocking(Dispatchers.IO) {
            try {
                tubeClient.getSearchSuggestions(query)
            } catch (e: Exception) {
                emptyList()
            }
        }

        val jsonArray = JSONArray()
        for (item in suggestions) {
            jsonArray.put(item)
        }

        val responseJson = JSONObject().apply {
            put("suggestions", jsonArray)
        }

        return createJsonResponse(responseJson.toString())
    }

    private fun handleDetailsRequest(url: String): WebResourceResponse {
        val id = extractQueryParam(url, "id")
        val responseJson = JSONObject().apply {
            put("details", JSONObject().apply {
                put("id", id)
                put("category", "Music")
            })
        }
        return createJsonResponse(responseJson.toString())
    }

    private fun handleStreamRequest(url: String): WebResourceResponse {
        val id = extractQueryParam(url, "id")
        val streamAudio = runBlocking(Dispatchers.IO) {
            try {
                if (id.isNotEmpty()) tubeClient.getAudioStream(id) else null
            } catch (e: Exception) {
                null
            }
        }

        val responseJson = JSONObject().apply {
            if (streamAudio != null) {
                put("url", streamAudio.url)
                put("mimeType", streamAudio.mimeType)
                put("bitrate", streamAudio.bitrate)
                put("contentLength", streamAudio.contentLength)
            }
        }
        return createJsonResponse(responseJson.toString())
    }

    private fun handleDownloadAudioProxy(url: String): WebResourceResponse {
        val id = extractQueryParam(url, "id")
        return runBlocking(Dispatchers.IO) {
            try {
                val streamAudio = if (id.isNotEmpty()) tubeClient.getAudioStream(id) else null
                if (streamAudio != null && streamAudio.url.isNotEmpty()) {
                    val conn = java.net.URL(streamAudio.url).openConnection() as java.net.HttpURLConnection
                    conn.setRequestProperty("User-Agent", "Mozilla/5.0")
                    conn.connectTimeout = 15000
                    conn.readTimeout = 25000
                    val mime = streamAudio.mimeType.ifEmpty { "audio/mp4" }
                    val response = WebResourceResponse(mime, "UTF-8", conn.inputStream)
                    response.responseHeaders = mapOf(
                        "Access-Control-Allow-Origin" to "*",
                        "Content-Type" to mime
                    )
                    response
                } else {
                    WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", mapOf(), ByteArrayInputStream(ByteArray(0)))
                }
            } catch (e: Exception) {
                Log.e(TAG, "Download audio proxy error", e)
                WebResourceResponse("text/plain", "UTF-8", 500, "Error", mapOf(), ByteArrayInputStream(ByteArray(0)))
            }
        }
    }

    private fun handleRelatedRequest(url: String): WebResourceResponse {
        val responseJson = JSONObject().apply {
            put("results", JSONArray())
        }
        return createJsonResponse(responseJson.toString())
    }

    private fun extractQueryParam(url: String, key: String): String {
        return try {
            val queryStr = url.substringAfter("?", "")
            for (param in queryStr.split("&")) {
                val pair = param.split("=")
                if (pair.size == 2 && pair[0] == key) {
                    return URLDecoder.decode(pair[1], "UTF-8")
                }
            }
            ""
        } catch (e: Exception) {
            ""
        }
    }

    inner class WebAppInterface {
        @JavascriptInterface
        fun onPlaybackStateChanged(
            isPlaying: Boolean,
            title: String?,
            artist: String?,
            thumbnailUrl: String? = null,
            positionMs: Long = 0,
            durationMs: Long = 0
        ) {
            runOnUiThread {
                BackgroundAudioService.start(
                    this@MainActivity,
                    title ?: "ARocks",
                    artist ?: "Playing in Background",
                    isPlaying,
                    thumbnailUrl,
                    positionMs,
                    durationMs
                )
            }
        }

        @JavascriptInterface
        fun updatePlaybackProgress(positionMs: Long, durationMs: Long, isPlaying: Boolean) {
            runOnUiThread {
                BackgroundAudioService.updateProgress(
                    this@MainActivity,
                    positionMs,
                    durationMs,
                    isPlaying
                )
            }
        }

        @JavascriptInterface
        fun minimizeApp() {
            runOnUiThread {
                moveTaskToBack(true)
            }
        }

        @JavascriptInterface
        fun quitApp() {
            runOnUiThread {
                BackgroundAudioService.stop(this@MainActivity)
                finishAffinity()
                System.exit(0)
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // Dispatch back press to WebView JavaScript navigation handler
        webView.evaluateJavascript("if (window.handleAppBackPress) { window.handleAppBackPress(); } else { 'unhandled'; }") { result ->
            if (result == "\"handled\"" || result == "true") {
                // Handled in JS (e.g., closed full player or switched to Home view)
            } else {
                runOnUiThread {
                    // Minimize to home screen without stopping background audio
                    moveTaskToBack(true)
                }
            }
        }
    }
}
