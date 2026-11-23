package com.personal.musicplayer.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val SpotifyColorScheme = darkColorScheme(
    primary = SpotifyGreen,
    secondary = SpotifySubtext,
    background = SpotifyBlack,
    surface = SpotifyDarkGray,
    surfaceVariant = SpotifyLightGray,
    onPrimary = SpotifyBlack,
    onBackground = SpotifyText,
    onSurface = SpotifyText
)

@Composable
fun PersonalMusicPlayerTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SpotifyColorScheme,
        typography = Typography,
        content = content
    )
}
