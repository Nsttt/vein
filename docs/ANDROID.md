# The app for Android

[The page on the site](https://vein.nstlopez.com/docs/machine/android/) says how to install and use it. This one says how to build it.

## Build it

It takes Blood, Node.js 22.13 or later, pnpm, a JDK from version 17 on, and the tools of Android: `sdkmanager 'platforms;android-36' 'build-tools;36.0.0' 'ndk;29.0.14206865' 'cmake;3.30.5'`.
`ANDROID_HOME` says where those are. The first time it loads React Native and what that needs, which takes a few minutes.

```sh
app/android/build.sh out/vein.apk
adb install out/vein.apk
```

The screens are in `app/phone/`, made with React Native, and the VPN is plain Java in `app/android/`. React Native runs only while a screen is open. Every package that goes into the app
is named with its checksum, in `app/phone/pnpm-lock.yaml` and `app/android/gradle/verification-metadata.xml`, and the build stops at one that is another.

This signs it with a key that is made on your machine, in `out/android-test.jks`. Keep that file: Android takes an update only from the same key. An app from a release and one that you
have built do not replace each other either. Remove the one before you install the other, which also removes its keys and networks.

After a change to `app/phone/package.json`, `pnpm install` there writes the new checksums. For the libraries of Android, `GRADLE_USER_HOME=$(mktemp -d) ./gradlew --write-verification-metadata sha256 :app:assembleRelease`
in `app/android/` does. The empty directory matters: what Gradle has loaded before, it leaves out of the list. That adds only what your own system needs: the tool `aapt2` is another file on Linux and on macOS, so add the other one by hand.
