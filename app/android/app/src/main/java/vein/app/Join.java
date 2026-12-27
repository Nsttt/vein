// Takes an invite: typed, pasted, shared by another app, or from a link. Nothing happens before the button is pressed.
package vein.app;

import android.content.Intent;
import android.os.Bundle;

public final class Join extends Screen {
    /** What came with the last link or shared text, until the screen takes it. It may be a secret, so it is not among what React Native starts a screen with. */
    private static String came;

    @Override protected String getMainComponentName() { return "Join"; }

    @Override protected void onCreate(Bundle saved) {
        if (saved == null) take(getIntent());
        super.onCreate(saved);
    }

    @Override public void onNewIntent(Intent i) {
        super.onNewIntent(i);
        take(i);
        VeinModule.invited();
    }

    private static void take(Intent i) {
        String text = Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : i.getData() == null ? null : i.getData().getSchemeSpecificPart();
        synchronized (Join.class) { came = text; }
    }

    static synchronized String takeText() {
        String text = came == null ? "" : came;
        came = null;
        return text;
    }
}
