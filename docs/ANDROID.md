# The app for Android

With it a phone or a tablet is a member of your networks like any other machine: it has keys of its own, and what it sends is encrypted up to the
other member. It takes Android 9 or later and a processor with 64 bits from ARM, which nearly every phone has.

## Install it

[Releases](https://github.com/Nsttt/vein/releases) after 0.1.0 have it as `vein-VERSION.apk`. Load that file on the phone and open it. Android asks once whether the browser may install apps. For a new version do
the same again: the app keeps its keys, its networks and its settings.

**It is signed with one key for good,** and Android takes an update only from the same key. So the first installation counts. On a computer with the tools of Android,
`apksigner verify --print-certs vein-VERSION.apk` has to print this as the SHA-256 digest of the certificate:

```
507f334a7cfe76a94a878d886d9b2e898cb7ac39fe0f41ac5d0be373a150f4a1
```

## Join a network

1. Get an invite, as for [a computer](APP.md#join-a-network). Send it to the phone in any way that you trust.
2. Open *Vein*, tap *Join a network*, paste the invite, and tap *Join*. You can also share a text with an invite in it with Vein. A link that starts with
   `vein:` and goes on with the invite opens the same page.
3. Android asks once whether Vein may be the VPN of this phone. Without that it can reach nothing.
4. A private network has to let the phone in. Until then the app says so, and shows the address of the phone for whoever approves it.

Each network has a switch. One that is off sends nothing, nobody on it sees the phone, and it keeps its settings. Vein runs only while at least one is on, so with
all of them off it takes no battery and leaves the place of the VPN free. What was on comes back by itself after the phone was started anew. To have it on
always, choose Vein in the settings of Android, under *VPN*, as *Always-on VPN*.

## What works

- Members, and [whole LANs](GUIDE.md#reach-a-whole-lan) behind one of them, over Wi-Fi and mobile data. Members reach the phone, too.
- Several networks at the same time.
- Names of members, once you allow the network to look up names: tap the network, then *Use the network's DNS names*.
- [All traffic through a member](GUIDE.md#send-all-traffic-through-a-member), with the same warning about IPv6.
- Everything that is not for one of your networks goes on as if there were no VPN.

## What does not

- **Another VPN at the same time.** Android allows one. When another one starts, all networks go off, and Vein says so.
- **Names, if you have fixed a provider under *Private DNS*** in the settings of Android. Every name goes to that provider then. The app says so. Set it to
  *Automatic* to use the names of your networks.
- **Programs that look for others by sending to everybody,** such as games and apps for speakers and printers. What they send to 255.255.255.255 or to a
  multicast group stays on the Wi-Fi. If the program takes an address, type the one of the member.
- **Always being reached with the screen off.** Android lets the processor sleep, and then nobody may get through to the phone until it wakes up. What the
  phone itself begins works again after a moment.
- **Being a heart, a controller or a bridge.** Those need a machine that is always on.

## When something does not work

The first screen says what is wrong and what to do. *Log* shows what Vein did. It has the names of your networks and the addresses of other machines, so be
careful who you share it with.

## A phone that is lost

Whoever can unlock it is on your networks. Put it out on the page of the network, or with `vein net deny NETWORK MEMBER`. Members stop talking to it within
seconds. For a new phone, `vein net replace` gives it the place of the old one. [THREATS.md](THREATS.md#whoever-has-your-phone) says what is on the phone, and
what protects it.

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
