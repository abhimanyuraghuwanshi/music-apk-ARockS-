# PureMusic (Personal Ad-Free YouTube Music APK)

A native Android music player (Android 10+, API 29–35) that uses YouTube / YouTube Music as its unlimited music catalog with **100% ad-free playback, zero login requirements, and client-only background playback**.

---

## 🌟 Key Architecture & Highlights

1. **100% Ad-Free by Architecture**:
   - Instead of running a WebView or YouTube's official player (which loads Google Ads scripts and ad interstitials), this app uses YouTube's internal `InnerTube` API client (`WEB_REMIX` & `ANDROID_MUSIC` endpoints).
   - It directly extracts the pure audio stream (`audio/webm; codecs="opus"` or `audio/mp4; codecs="mp4a.40.2"`).
   - Feeds the raw stream into Android's native `ExoPlayer` / `Media3` engine. **No video ads, audio ads, or sponsor banners can ever play.**

2. **No Google Account or Login Required**:
   - Communicates with YouTube Music endpoints using public guest session tokens and unauthenticated headers.
   - Preserves complete user privacy: no telemetry, no tracking cookies, and no Google Play Services dependency.

3. **Pure Standalone Client**:
   - Everything runs directly inside the Android phone: search parsing, autocomplete suggestions, direct stream resolution, and local storage (Room Database).
   - No intermediary proxy server or backend needed.

4. **Engineered for Android 10+ (API 29 to 35)**:
   - **Background Audio**: Built on `androidx.media3.session.MediaSessionService` with `FOREGROUND_SERVICE_MEDIA_PLAYBACK` to avoid background execution kills.
   - **Lock Screen & Notification Controls**: Full MediaSession integration with system volume, seekbar, next/previous, and artwork rendering.
   - **Audio Focus**: Automatically pauses during incoming phone calls or when other apps take focus, resuming seamlessly.

---

## 📁 Project Structure

```
mp3_player_apk/
├── app/
│   ├── build.gradle.kts
│   ├── proguard-rules.pro
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/personal/musicplayer/
│       │   ├── MusicApplication.kt
│       │   ├── MainActivity.kt
│       │   ├── data/
│       │   │   ├── model/ (Song, StreamAudio)
│       │   │   ├── network/ (InnerTubeClient: search, stream URL resolver, suggestions)
│       │   │   ├── db/ (Room DB: Favorites, History, Playlists)
│       │   │   └── repository/ (MusicRepository)
│       │   ├── service/
│       │   │   └── PlaybackService.kt (Jetpack Media3 Foreground Audio Service)
│       │   └── ui/
│       │       ├── theme/ (Material 3 Dark Theme)
│       │       ├── components/ (MiniPlayer, NowPlayingScreen, SongListItem)
│       │       ├── screens/ (HomeScreen, SearchScreen, LibraryScreen, MainScreen)
│       │       └── viewmodel/ (MusicViewModel)
│       └── res/ (themes, drawables, network config)
├── gradle/
│   ├── libs.versions.toml
│   └── wrapper/gradle-wrapper.properties
├── build.gradle.kts
└── settings.gradle.kts
```

---

## 🛠️ How to Build the APK

### Option A: Using Android Studio (Recommended)
1. Open **Android Studio** (Ladybug / Koala or newer with JDK 17+).
2. Choose **Open** and select the `/home/ulap264/Dev_Systango/mp3_player_apk` directory.
3. Allow Gradle to sync dependencies.
4. Select **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. The output APK will be generated at:
   `app/build/outputs/apk/release/app-release-unsigned.apk` (or `debug/app-debug.apk`).

### Option B: Using Gradle Command Line (CLI)
From this directory, run:
```bash
./gradlew assembleDebug
```
The installable debug APK will be created at:
`app/build/outputs/apk/debug/app-debug.apk`

---

## 📱 How to Install on Your Android Phone

1. Transfer the `.apk` file to your Android phone via USB, Google Drive, or local file sharing.
2. Open the file on your device and tap **Install**.
3. If prompted, toggle **Allow installation from unknown sources** in Settings.
4. Open **PureMusic** and enjoy ad-free music with lockscreen controls.
