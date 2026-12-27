// Tells React Native that there is a VeinModule.
package vein.app;

import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import java.util.Map;

public final class VeinPackage extends BaseReactPackage {
    @Override public NativeModule getModule(String name, ReactApplicationContext context) {
        return name.equals(VeinModule.NAME) ? new VeinModule(context) : null;
    }

    @Override public ReactModuleInfoProvider getReactModuleInfoProvider() {
        return () -> Map.of(VeinModule.NAME, new ReactModuleInfo(VeinModule.NAME, VeinModule.NAME, false, false, false, true));
    }
}
