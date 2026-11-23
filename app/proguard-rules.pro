# ProGuard / R8 optimization rules for Abhi-music
-dontwarn **
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.personal.musicplayer.MainActivity$WebAppInterface { *; }
-keep class com.personal.musicplayer.data.model.** { *; }
