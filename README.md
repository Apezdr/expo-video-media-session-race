# expo-video (Android): a playing player can lose its media session when another player is released

A blank Expo app (`create-expo-app --template blank`, SDK 58, `expo-video` 58.0.14) that shows a player
left with no media session while it plays.

This repository checks the session itself. In the app where it was found (a phone, a release build,
about 1 open in 6) the visible result was: no now-playing notification, no lock-screen controls, no
play/pause in the picture-in-picture window, and headset buttons went to another app.

It happens when one player with `showNowPlayingNotification = true` is released at about the moment
another one registers with `ExpoVideoPlaybackService`.

Reported as https://github.com/expo/expo/issues/56122.

## Run it

```sh
npm install
npx expo prebuild --platform android
cd android && ./gradlew :app:assembleRelease && cd ..
adb install -r android/app/build/outputs/apk/release/app-release.apk
./check.sh            # add "-s SERIAL" when several devices are attached
```

Open the app and press **Run 20 rounds**. `check.sh` prints one line per round.

## What a round does

```js
const a = createVideoPlayer(null);        // a player made before the app knows what to play
a.showNowPlayingNotification = true;
await sleep(500);

const b = createVideoPlayer(SOURCE);      // the player that plays
b.showNowPlayingNotification = true;
b.play();

await sleep(delay);                       // 0 to 9 ms
a.release();
```

Halfway through the five seconds B plays, the app logs a line and `check.sh` looks for B's session in
`adb shell dumpsys media_session`.

## Expected

Every round: `media session present`. B asked for the notification and is playing.

## Actual

Some rounds: `NO MEDIA SESSION`. B plays on with no session until it is released.

On an Android 16 emulator (API 36, arm64), release build:

| Build | Rounds without a session |
| --- | --- |
| `expo-video` 58.0.14 as published | 8 of 20, then 5 of 20 |
| the same, built from source | 10 of 20 |
| built from source with the change below | 0 of 20 |

In a losing round `adb logcat -s MediaSessionService:D` shows B's service session destroyed 4 to 43 ms
after it was created:

```
+ExpoVideoBasicMediaSession_A  +ExpoVideoPlaybackService_A  -ExpoVideoBasicMediaSession_A
+ExpoVideoBasicMediaSession_B  -ExpoVideoPlaybackService_A  +ExpoVideoPlaybackService_B
-ExpoVideoBasicMediaSession_B  -ExpoVideoPlaybackService_B
```

## Cause

`packages/expo-video/android/src/main/java/expo/modules/video/playbackService/ExpoVideoPlaybackService.kt`

1. `registerPlayer(B)` launches its work on `appContext.mainQueue`.
2. `unregisterPlayer(A)` launches on the same queue and runs first. With A removed the session map is
   empty, so it calls `cleanup()` and `stopSelf()`.
3. `cleanup()` does not clean up there. It launches another block, which lands behind the block from
   step 1.
4. The block from step 1 runs: it releases B's basic session, creates B's service session and stores it.
5. The cleanup block runs and releases every stored session. That is now B's.

## A change that stops it

Do the cleanup in the step that found the map empty, so nothing can register in between:

```diff
       if (mediaSessions.isEmpty()) {
-        cleanup()
+        cleanupNow()
         stopSelf()
       } else {
```

```diff
   private fun cleanup() {
     appContext.mainQueue.launch {
-      stopForeground(Service.STOP_FOREGROUND_REMOVE)
-      ...
+      cleanupNow()
     }
   }
+
+  private fun cleanupNow() {
+    stopForeground(Service.STOP_FOREGROUND_REMOVE)
+    ...
+  }
```

(`cleanupNow()` holds the body `cleanup()` had; `onTaskRemoved` and `onDestroy` keep calling `cleanup()`.)

To try it here, make `expo-video` build from source by adding this to `package.json`, edit the file under
`node_modules/expo-video/android`, and build again:

```json
"expo": { "autolinking": { "android": { "buildFromSource": ["expo-video"] } } }
```
