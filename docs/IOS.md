# The app for iOS

It makes an iPhone or an iPad a member of your networks, with the same screens as [the app for Android](ANDROID.md).

**It is not finished, and nobody can install it yet.** The app runs in the simulator of Xcode, where it joins networks, shows them and leaves them. The simulator has no VPNs, so
no other app reaches anything through it there. The part that makes the VPN is built, and **has never run**: that takes a real iPhone, and an account for developers at Apple that may use
VPNs.

## Try it in the simulator

It takes a Mac with Xcode and a simulator of an iPhone, Blood, Node.js 22.13 or later, pnpm and CocoaPods.

```sh
app/phone/ios/build.sh
xcrun simctl boot "iPhone 17"
xcrun simctl install booted out/ios/derived/Build/Products/Release-iphonesimulator/Vein.app
xcrun simctl launch booted vein.app
```

`app/phone/ios/test.sh` does that and uses the app as a person does: it joins a network that runs on the Mac meanwhile, turns it off and on, and leaves it.

## How it is made

- The screens are in `app/phone/`, and both apps use them. React Native wants the project for iOS in the same folder.
- iOS runs a VPN as a program of its own, which is in `app/phone/ios/Tunnel/`. The node runs in there. The app asks it through the folder that both share, as `vein` does on a computer.
- In the simulator the node runs in the app, with an interface that leads nowhere.
- `app/phone/ios/project.rb` describes the project for Xcode, and `pod install` makes it from that. Change it there.

## What is still to do

- Everything on a real phone: traffic both ways, names, the change between Wi-Fi and mobile data, and how much memory the node takes. iOS ends a VPN that takes too much.
- An invite that another app shares. A link that starts with `vein:` works, and so does pasting.
- Checksums for the libraries of React Native that `pod install` loads. For Android each is noted in this repository, and for iOS only the packages of npm are.
- Signing it, and a way to give it to others.
