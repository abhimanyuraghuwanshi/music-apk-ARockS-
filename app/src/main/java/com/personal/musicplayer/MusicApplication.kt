package com.personal.musicplayer

import android.app.Application
import com.personal.musicplayer.data.db.AppDatabase
import com.personal.musicplayer.data.network.InnerTubeClient
import com.personal.musicplayer.data.repository.MusicRepository

class MusicApplication : Application() {
    lateinit var database: AppDatabase
        private set
    lateinit var innerTubeClient: InnerTubeClient
        private set
    lateinit var repository: MusicRepository
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this
        database = AppDatabase.getInstance(this)
        innerTubeClient = InnerTubeClient()
        repository = MusicRepository(innerTubeClient, database.musicDao())
    }

    companion object {
        lateinit var instance: MusicApplication
            private set
    }
}
