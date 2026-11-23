package com.personal.musicplayer.data.network

import com.google.gson.Gson
import com.google.gson.JsonArray
import com.google.gson.JsonObject
import com.personal.musicplayer.data.model.Song
import com.personal.musicplayer.data.model.StreamAudio
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

class InnerTubeClient {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val gson = Gson()
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"

    /**
     * Search songs and videos using standard YouTube search endpoint (same robust logic as web server).
     */
    suspend fun search(query: String): List<Song> = withContext(Dispatchers.IO) {
        val url = "https://www.youtube.com/youtubei/v1/search"
        val payload = JsonObject().apply {
            val contextObj = JsonObject().apply {
                val clientObj = JsonObject().apply {
                    addProperty("clientName", "WEB")
                    addProperty("clientVersion", "2.20240901.01.00")
                    addProperty("hl", "en")
                    addProperty("gl", "US")
                }
                add("client", clientObj)
            }
            add("context", contextObj)
            addProperty("query", query)
        }

        val request = Request.Builder()
            .url(url)
            .addHeader("User-Agent", userAgent)
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        try {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext emptyList()
                val body = response.body?.string() ?: return@withContext emptyList()
                return@withContext parseSearchResults(body)
            }
        } catch (e: Exception) {
            e.printStackTrace()
            emptyList()
        }
    }

    /**
     * Get search autocomplete suggestions.
     */
    suspend fun getSearchSuggestions(query: String): List<String> = withContext(Dispatchers.IO) {
        val url = "https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&q=" +
                java.net.URLEncoder.encode(query, "UTF-8")

        val request = Request.Builder()
            .url(url)
            .addHeader("User-Agent", userAgent)
            .get()
            .build()

        try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string() ?: return@withContext emptyList()
                val suggestions = mutableListOf<String>()
                val startIndex = body.indexOf("[[")
                val endIndex = body.lastIndexOf("]]")
                if (startIndex != -1 && endIndex != -1) {
                    val jsonArray = gson.fromJson(body.substring(startIndex, endIndex + 2), JsonArray::class.java)
                    for (item in jsonArray) {
                        if (item.isJsonArray) {
                            val text = item.asJsonArray.get(0).asString
                            suggestions.add(text)
                        }
                    }
                }
                suggestions
            }
        } catch (e: Exception) {
            emptyList()
        }
    }

    /**
     * Fetch trending / popular songs.
     */
    suspend fun getTrending(): List<Song> = withContext(Dispatchers.IO) {
        search("Top Hits 2026 Popular Music")
    }

    /**
     * Resolves the highest quality pure audio stream URL (Opus / AAC) directly from YouTube servers.
     * Uses ANDROID_VR client context to guarantee direct playable streaming URLs.
     */
    suspend fun getAudioStream(videoId: String): StreamAudio? = withContext(Dispatchers.IO) {
        val url = "https://www.youtube.com/youtubei/v1/player"
        val payload = JsonObject().apply {
            val contextObj = JsonObject().apply {
                val clientObj = JsonObject().apply {
                    addProperty("clientName", "ANDROID_VR")
                    addProperty("clientVersion", "1.56.21")
                    addProperty("deviceMake", "Oculus")
                    addProperty("deviceModel", "Quest 3")
                    addProperty("hl", "en")
                    addProperty("gl", "US")
                }
                add("client", clientObj)
            }
            add("context", contextObj)
            addProperty("videoId", videoId)
        }

        val request = Request.Builder()
            .url(url)
            .addHeader("User-Agent", userAgent)
            .post(payload.toString().toRequestBody(jsonMediaType))
            .build()

        try {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                val body = response.body?.string() ?: return@withContext null
                val root = gson.fromJson(body, JsonObject::class.java)

                val streamingData = root.getAsJsonObject("streamingData") ?: return@withContext null
                val adaptiveFormats = streamingData.getAsJsonArray("adaptiveFormats") ?: return@withContext null

                var bestAudio: StreamAudio? = null
                var maxBitrate = 0

                for (elem in adaptiveFormats) {
                    val obj = elem.asJsonObject
                    val mimeType = obj.get("mimeType")?.asString ?: ""
                    if (mimeType.startsWith("audio/")) {
                        val streamUrl = obj.get("url")?.asString
                        val bitrate = obj.get("bitrate")?.asInt ?: 0
                        val contentLength = obj.get("contentLength")?.asLong ?: 0L

                        if (streamUrl != null && bitrate > maxBitrate) {
                            maxBitrate = bitrate
                            bestAudio = StreamAudio(
                                url = streamUrl,
                                mimeType = mimeType,
                                bitrate = bitrate,
                                contentLength = contentLength
                            )
                        }
                    }
                }
                return@withContext bestAudio
            }
        } catch (e: Exception) {
            e.printStackTrace()
            null
        }
    }

    /**
     * Parses standard YouTube Search responses.
     */
    private fun parseSearchResults(jsonStr: String): List<Song> {
        val songs = mutableListOf<Song>()
        try {
            val root = gson.fromJson(jsonStr, JsonObject::class.java)
            val sectionList = root.getAsJsonObject("contents")
                ?.getAsJsonObject("twoColumnSearchResultsRenderer")
                ?.getAsJsonObject("primaryContents")
                ?.getAsJsonObject("sectionListRenderer")
                ?: return songs

            val sections = sectionList.getAsJsonArray("contents") ?: return songs
            for (sec in sections) {
                val itemSection = sec.asJsonObject.getAsJsonObject("itemSectionRenderer") ?: continue
                val items = itemSection.getAsJsonArray("contents") ?: continue

                for (item in items) {
                    val vr = item.asJsonObject.getAsJsonObject("videoRenderer") ?: continue
                    val videoId = vr.get("videoId")?.asString ?: continue
                    
                    val title = vr.getAsJsonObject("title")
                        ?.getAsJsonArray("runs")?.get(0)?.asJsonObject
                        ?.get("text")?.asString ?: "Unknown Title"

                    val artist = vr.getAsJsonObject("ownerText")
                        ?.getAsJsonArray("runs")?.get(0)?.asJsonObject
                        ?.get("text")?.asString ?: "Unknown Artist"

                    val duration = vr.getAsJsonObject("lengthText")?.get("simpleText")?.asString

                    val thumbnail = "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"

                    songs.add(
                        Song(
                            id = videoId,
                            title = title,
                            artist = artist,
                            thumbnailUrl = thumbnail,
                            durationText = duration ?: ""
                        )
                    )
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
        return songs
    }
}
