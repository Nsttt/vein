// Turns Vein on again after the phone or the app was started anew, if it was on before.
package vein.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.VpnService;

public final class Boot extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        if (Vpn.wanted(c) && VpnService.prepare(c) == null) Vpn.start(c);
    }
}
