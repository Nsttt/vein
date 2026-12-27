// Starts React Native, but only once a screen asks for it: after a restart of the phone the VPN runs without any.
package vein.app

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class App : Application(), ReactApplication {
    override val reactHost: ReactHost by lazy {
        loadReactNative(this)
        getDefaultReactHost(context = applicationContext, packageList = PackageList(this).packages.apply { add(VeinPackage()) })
    }
}
