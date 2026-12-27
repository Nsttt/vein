// What all screens share. Each is an activity of its own, so that going back, links and shared texts work as everywhere in Android. What is on them
// comes from app/phone, where each has the name that is given here.
package vein.app;

import android.content.res.Configuration;
import android.graphics.drawable.ColorDrawable;
import android.net.VpnService;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.facebook.react.ReactActivity;
import com.facebook.react.ReactActivityDelegate;
import com.facebook.react.defaults.DefaultReactActivityDelegate;

abstract class Screen extends ReactActivity {
    /** Its name in app/phone/index.js. React Native asks for it before this class has any fields. */
    @Override protected abstract String getMainComponentName();

    @Override protected ReactActivityDelegate createReactActivityDelegate() {
        return new DefaultReactActivityDelegate(this, getMainComponentName()) {
            @Override protected Bundle getLaunchOptions() {
                Bundle b = new Bundle();
                b.putString("id", getIntent().getStringExtra("id"));
                return b;
            }
        };
    }

    @Override protected void onCreate(Bundle saved) {
        // This starts React Native, which all that follows needs.
        ((App) getApplication()).getReactHost();
        // What Android has kept of the views is of no use: React Native makes them anew.
        super.onCreate(null);
        View all = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(all, (v, i) -> {
            Insets in = i.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(in.left, in.top, in.right, in.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
    }

    /** Turned, resized, or dark now. The screen stays as it is, with all that somebody has typed, and only what is around it has to follow. */
    @Override public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        getWindow().setBackgroundDrawable(new ColorDrawable(getColor(R.color.sheet)));
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        boolean light = getResources().getBoolean(R.bool.light);
        bars.setAppearanceLightStatusBars(light);
        bars.setAppearanceLightNavigationBars(light);
    }

    @Override protected void onStart() {
        super.onStart();
        // Android has ended it to save memory, or for an update, and has not started it again yet. The user has not turned it off.
        if (!Vpn.on && Vpn.wanted(this) && VpnService.prepare(this) == null) Vpn.begin(this);
    }
}
