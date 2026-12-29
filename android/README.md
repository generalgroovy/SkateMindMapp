# SkateTree for Android

Version 2.0 (code 5) updates the original 1.3 app in place. Both use `io.github.generalgroovy.skatetree`, the original launcher artwork and the same WebView origin. Android 8 (API 26) is the minimum OS. Use an up-to-date Android System WebView for JavaScript modules, dialogs and modern CSS.

## Update with progress intact

1. Export a backup from the old app and keep it outside app storage. Close the picker.
2. Open the signed `SkateTree.apk` on the phone and choose **Update**. Developers with one authorized device can instead use [`adb install -r SkateTree.apk`](https://developer.android.com/tools/adb#pm).
3. Confirm an existing Solid trick is unlocked and a Wonky trick is available for practice. The old app stored no consecutive landings, so a Wonky streak starts at zero. Relaunch the app and check the same tricks.

If Android reports a [signing mismatch](https://developer.android.com/studio/publish/app-signing), stop and locate the matching update. Uninstalling or clearing app storage erases the phone's progress. The browser and app use separate storage. Transfer profiles with **Menu → Export** and **Menu → Import**. A confirmed import replaces the active profile.

## Build from the repository root

Use Python 3.10+, JDK 17+ and Android SDK Platform 36 with Build Tools 36.0.0. Set `JAVA_HOME` to the JDK root and `ANDROID_HOME` to the SDK root. Nonstandard SDK layouts can set `SKATETREE_TOOLS` to the Build Tools directory and `SKATETREE_PLATFORM` to the full `android.jar` path.

```sh
python android/build.py --check
python android/build.py
```

- **Check** compiles the wrapper, exercises the 1 MiB UTF-8 transfer boundary on the JVM and builds a temporary APK. It checks alignment, identity, zero requested permissions and every packaged asset byte. No signing material is needed.
- **Build** also signs with the existing `development.p12` and `development.pass` in the private `%LOCALAPPDATA%/SkateTree/signing` directory on Windows or `~/.android/SkateTree/signing` elsewhere. `SKATETREE_KEYS` can point at a restored private directory. [apksigner](https://developer.android.com/tools/apksigner) verifies the signature and the script compares the public certificate fingerprint against 1.3 before replacing the ignored root `SkateTree.apk`. Keep both private files outside the repository. No new key is generated.

With Chrome and [Playwright Core](../README.md#develop-locally) installed, run `node tests/android.cjs SkateTree.apk` to exercise the packaged assets in Chrome. Omit the APK argument to use the source tree. The test simulates the WebView origin and document callbacks, including a 1.3 save. Only a device or emulator can test native installation and picker behavior.

## How it works

- [build.py](build.py) reads the literal asset list in [sw.js](../sw.js), maps `./` to `index.html`, and generates an exact Java path and MIME allowlist. Add runtime modules to that list. Both bundled fonts include their OFL notices. The build uses aapt2, javac, D8 and zipalign without Gradle or network downloads.
- [MainActivity.java](MainActivity.java) serves those files at `https://appassets.androidplatform.net/index.html`. WebView network loads, file URLs and content URLs are disabled. The APK gets new assets through app updates. The browser service worker is skipped.
- [profile.js](../profile.js) reads the newest available profile, including version 1 raw maps and backups. New writes use `skatetree-progress-v3` and keep the original records intact.
- [app.js](../app.js) sends only `skatetree:export` or `skatetree:import` via a prompt. Native code calls `window.takeBackup()` for compact JSON and passes quoted text to `window.receiveBackup(text)` for validation and confirmation. Android's [document picker](https://developer.android.com/training/data-storage/shared/documents-files) grants access to the selected document. [BackupIO.java](BackupIO.java) bounds each transfer to 1 MiB of UTF-8. Retry if Android reclaimed the app during export. Large pending backups stay out of Android saved state.
- Android Back consults `window.goBack()` before exiting. Exercise it with the keyboard open, dialogs and a running session. Check export, picker cancellation, malformed input, offline relaunch and import confirmation on a physical phone before claiming device compatibility.
