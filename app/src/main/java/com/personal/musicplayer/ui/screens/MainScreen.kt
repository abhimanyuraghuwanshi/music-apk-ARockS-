package com.personal.musicplayer.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LibraryMusic
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PowerSettingsNew
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.personal.musicplayer.ui.components.MiniPlayer
import com.personal.musicplayer.ui.components.NowPlayingScreen
import com.personal.musicplayer.ui.viewmodel.MusicViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainScreen(
    viewModel: MusicViewModel,
    onQuitApp: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    var isExpandedPlayer by remember { mutableStateOf(false) }

    val trending by viewModel.trendingSongs.collectAsState()
    val searchResults by viewModel.searchResults.collectAsState()
    val suggestions by viewModel.suggestions.collectAsState()
    val currentSong by viewModel.currentSong.collectAsState()
    val isPlaying by viewModel.isPlaying.collectAsState()
    val isLoadingStream by viewModel.isLoadingStream.collectAsState()
    val favorites by viewModel.favorites.collectAsState(initial = emptyList())
    val history by viewModel.history.collectAsState(initial = emptyList())

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(32.dp)
                                .background(Color(0xFF1ED760), CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Default.PlayArrow,
                                contentDescription = null,
                                tint = Color.Black,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                        Text(
                            text = "My Music",
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 19.sp,
                            color = Color.White
                        )
                    }
                },
                actions = {
                    IconButton(onClick = onQuitApp) {
                        Icon(
                            Icons.Default.PowerSettingsNew,
                            contentDescription = "Quit App",
                            tint = Color(0xFFFF5555)
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFF0D1E15)
                )
            )
        },
        bottomBar = {
            Column {
                currentSong?.let { song ->
                    MiniPlayer(
                        song = song,
                        isPlaying = isPlaying,
                        isLoading = isLoadingStream,
                        onPlayPause = { viewModel.togglePlayPause() },
                        onClick = { isExpandedPlayer = true }
                    )
                }

                NavigationBar {
                    NavigationBarItem(
                        selected = selectedTab == 0,
                        onClick = { selectedTab = 0 },
                        icon = { Icon(Icons.Default.Home, contentDescription = "Home") },
                        label = { Text("Home") }
                    )
                    NavigationBarItem(
                        selected = selectedTab == 1,
                        onClick = { selectedTab = 1 },
                        icon = { Icon(Icons.Default.Search, contentDescription = "Search") },
                        label = { Text("Search") }
                    )
                    NavigationBarItem(
                        selected = selectedTab == 2,
                        onClick = { selectedTab = 2 },
                        icon = { Icon(Icons.Default.LibraryMusic, contentDescription = "Library") },
                        label = { Text("Library") }
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(modifier = Modifier.padding(innerPadding)) {
            when (selectedTab) {
                0 -> HomeScreen(
                    trendingSongs = trending,
                    onSongClick = { viewModel.playSong(it) }
                )
                1 -> SearchScreen(
                    searchResults = searchResults,
                    suggestions = suggestions,
                    onQueryChange = { viewModel.onSearchQueryChanged(it) },
                    onSearch = { viewModel.performSearch(it) },
                    onSongClick = { viewModel.playSong(it) }
                )
                2 -> LibraryScreen(
                    favorites = favorites,
                    history = history,
                    onSongClick = { viewModel.playSong(it) }
                )
            }
        }
    }

    if (isExpandedPlayer && currentSong != null) {
        NowPlayingScreen(
            song = currentSong!!,
            isPlaying = isPlaying,
            isLoading = isLoadingStream,
            onPlayPause = { viewModel.togglePlayPause() },
            onClose = { isExpandedPlayer = false },
            onFavoriteToggle = { viewModel.toggleFavorite(currentSong!!) }
        )
    }
}
