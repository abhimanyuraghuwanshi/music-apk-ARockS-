# ARockS Music Player (Android APK & Web Preview)

A modern, lightweight Android music streaming player built with **Kotlin + WebView + Media3/ExoPlayer** and a matching **Python local web preview**, featuring a sleek dark UI, dynamic ambient artwork gradients, and YouTube-style auto-generated queue suggestions.

## Screenshots

| Home Screen | Now Playing (Cover) | Queue & Up Next |
| :---: | :---: | :---: |
| ![Home Screen](screenshots/home.png) | ![Now Playing](screenshots/now_playing.png) | ![Queue View](screenshots/queue.png) |

## Key Features

- **Custom Animated Splash Screen**: Smooth SVG sound-bar reveal animation on app launch.
- **Auto-Generated Related Queue**: Automatically populates **Up Next** with related songs (prioritizing Movie/Album → Genre → Artist) and auto-refills 5 new tracks when fewer than 3 songs remain.
- **Play Next & Drag-to-Reorder Queue**: Add any track (including from *Previously Played*) directly to the top of **Up Next**, reorder tracks via drag-and-drop, or swipe between **Cover** and **Queue** views.
- **Dynamic Ambient Artwork Gradients**: Full-screen player and floating mini-player bar adapt their background blur to the currently playing track's artwork.
- **Pill Bottom Navigation Bar**: Floating pill-shaped navigation bar with smooth sliding tab expansion (`Home`, `Search`, `Library`).
- **Playlists, Likes & Song Details**: Create custom playlists, like tracks, set a sleep timer, and view full track metadata from any list or the player.
- **Local Web Preview**: Included Python server (`web_preview/server.py`) for instant browser testing on `http://localhost:3000`.

## Build & Run

### Android APK
```bash
./gradlew assembleRelease
```
The signed release APK is generated at `app/build/outputs/apk/release/app-release.apk`.

### Local Web Preview
```bash
python3 web_preview/server.py
```
Open `http://localhost:3000` in your browser.
