# MiraculousHub TV — Native Android TV starter

This is a **native Java Android TV project**, not a website wrapper or WebView.

## Build the APK
Open the folder in Android Studio (with Android SDK 35 and JDK 17+), allow Gradle to sync, then use **Build > Build APK(s)**. Debug APK output: `app/build/outputs/apk/debug/app-debug.apk`.

Alternatively, with Gradle 8.9 installed and the Android SDK configured: `gradle assembleDebug`.

## What's in this version (v2 redesign)
- Resolution-independent UI (designed at 1920x1080 and scaled), matching the website's premium dark theme.
- Cinematic home: hero for the newest episode, Continue Watching with progress bars (signed-in), Season 7, Recently Added, Monthly Anime, Trailers and a Live banner.
- Series page with season chips and a 4-column episode grid; Anime pages with 24-episode batches; Trailers grid; My List.
- D-pad focus with scale, ring and play-button feedback; the screen only rebuilds when the catalogue actually changes.
- Live catalogue from the website + upload Worker, Firebase sign-in (QR pairing), cloud resume, Media3 ExoPlayer (HLS), in-app OTA updater.

## Notes
- Media URLs depend on your deployed Cloudflare Workers; only play content you are allowed to distribute.
- Design/code changes need a new APK (the build workflow publishes it and the in-app updater offers it); uploaded content updates live.
- The workflow builds this `android-tv/` folder directly.

## Easiest build: GitHub Actions (no Android Studio)
1. Create a **private** GitHub repository (or use a new public repository if you prefer).
2. Upload **all contents of this project folder to the repository root**. Make sure `.github/workflows/build-apk.yml` stays at that exact path, not inside a nested `MiraculousHubTV` folder. GitHub's web uploader may hide dot-folders in some upload dialogs; check that the workflow is present.
3. Open your GitHub repository's **Actions** tab and select **Build MiraculousHub TV APK**.
4. Click **Run workflow**, choose `main`, then click the green **Run workflow** button. The workflow also runs automatically when app files are pushed.
5. Open the completed run and find **Artifacts → MiraculousHubTV-APK**. Download and unzip it. Inside is `app-debug.apk`, which can be installed on Android TV.

You may need to enable Actions on the repository once. This is a **debug-signed APK for testing**, not a Play Store release. Do not upload secrets or credentials to the repository. If a build fails, open its red step to view the error.
