# The screens for phones are shared, and the VPN is not

The app for Android was plain Java, without a package from anybody else. An app for iOS would have needed the same four screens again in Swift, and each change to them
twice. So the screens are made once now, with React Native, in `app/phone/`. The owner decided that.

What has to run without a screen stays out of it: the VPN, the node and the start after a reboot are native on each system. React Native is loaded when a screen opens, so a phone that
only keeps its networks does not carry it. Each screen is an activity on Android and a view controller on iOS. So going back, links and shared texts are the system's own, and no
package for them is needed.

It costs a larger app, 21 MB instead of 5, a longer build with Gradle and Node.js, and the code of others in the process that holds the keys of the phone. So the packages are few. On
Android each is named with its checksum. On iOS that is still to do for the libraries of React Native itself.

## Considered options

- **Java and Swift.** The smallest apps, with no code of others. But every screen would exist twice, and one person looks after both.
- **Expo.** It builds the native projects by itself. It would add a dozen packages to the app for one small module of our own, and a VPN in iOS needs a second program in the
  project, which it does not make by itself.
- **The page of the console in a web view.** It manages networks, and the phone is a member of one. Those are other screens.
