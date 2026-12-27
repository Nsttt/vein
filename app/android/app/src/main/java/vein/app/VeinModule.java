// What the screens can ask of the phone: app/phone/spec/NativeVein.ts says what each does. VeinModule.swift is the same for iOS.
package vein.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.VpnService;
import android.os.Build;
import android.widget.Toast;
import com.facebook.react.bridge.ActivityEventListener;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;
import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class VeinModule extends NativeVeinSpec {
    static final String NAME = "Vein";
    private static final int ALLOW = 7001, NOTES = 7002, LOG_MOST = 32_768;
    /** One after the other, so that an answer never comes before that of an earlier question. */
    private static final ExecutorService looks = Executors.newSingleThreadExecutor(), deeds = Executors.newSingleThreadExecutor();
    private static volatile VeinModule here;

    private final Context app;
    private Promise asked;
    private final ActivityEventListener answers = new BaseActivityEventListener() {
        @Override public void onActivityResult(Activity a, int what, int result, Intent data) {
            if (what == ALLOW) answer(a, result == Activity.RESULT_OK);
        }
    };

    VeinModule(ReactApplicationContext context) {
        super(context);
        app = context.getApplicationContext();
        context.addActivityEventListener(answers);
        here = this;
    }

    @Override public String getName() { return NAME; }

    @Override public void invalidate() {
        getReactApplicationContext().removeActivityEventListener(answers);
        if (here == this) here = null;
        super.invalidate();
    }

    @Override public void look(Promise then) {
        looks.execute(() -> {
            WritableMap m = Arguments.createMap();
            m.putBoolean("on", Vpn.on);
            Node.Answer a = Node.ask(app, "look");
            m.putString("trouble", Vpn.trouble);
            m.putString("view", a.good ? a.text : "");
            then.resolve(m);
        });
    }

    @Override public void run(ReadableArray words, Promise then) {
        String[] w = new String[words.size()];
        for (int i = 0; i < w.length; i++) w[i] = words.getString(i);
        deeds.execute(() -> {
            Node.Answer a = Node.ask(app, w);
            WritableMap m = Arguments.createMap();
            m.putBoolean("good", a.good);
            m.putString("text", a.text);
            then.resolve(m);
        });
    }

    // ---- The VPN ----

    /** Android asks only the first time. */
    @Override public void allow(Promise then) {
        app.getMainExecutor().execute(() -> {
            Activity a = getReactApplicationContext().getCurrentActivity();
            if (a == null) { then.resolve(false); return; }
            if (asked != null) asked.resolve(false);
            asked = then;
            Intent ask = VpnService.prepare(a);
            if (ask == null) answer(a, true); else a.startActivityForResult(ask, ALLOW);
        });
    }

    private void answer(Activity a, boolean yes) {
        Promise then = asked;
        asked = null;
        // Without it everything works, but nothing shows that Vein is on.
        if (yes && Build.VERSION.SDK_INT >= 33) a.requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, NOTES);
        if (then != null) then.resolve(yes);
    }

    @Override public void begin(Promise then) {
        app.getMainExecutor().execute(() -> { Vpn.begin(app); then.resolve(null); });
    }

    @Override public void end(Promise then) {
        app.getMainExecutor().execute(() -> { Vpn.stop(app); then.resolve(null); });
    }

    // ---- Screens ----

    @Override public void open(String screen, String id) {
        app.getMainExecutor().execute(() -> {
            Activity a = getReactApplicationContext().getCurrentActivity();
            if (a == null) return;
            Class<?> to = switch (screen) { case "Network" -> Network.class; case "Join" -> Join.class; case "Log" -> Log.class; default -> Main.class; };
            Intent i = new Intent(a, to).putExtra("id", id);
            // A link opens its screen alone, and then there is nothing behind it to go back to.
            if (to == Main.class) i.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            a.startActivity(i);
            if (to == Main.class) a.finish();
        });
    }

    /** The invite screen is open already, and another invite came. */
    static void invited() {
        VeinModule m = here;
        if (m != null) m.emitOnInvite();
    }

    @Override public void takeInvite(Promise then) { then.resolve(Join.takeText()); }

    // ---- The rest ----

    @Override public void copy(String text) {
        app.getMainExecutor().execute(() -> {
            app.getSystemService(ClipboardManager.class).setPrimaryClip(new ClipData("Vein", new String[] {ClipDescription.MIMETYPE_TEXT_PLAIN}, new ClipData.Item(text)));
            // Android 13 and later say so themselves.
            if (Build.VERSION.SDK_INT < 33) Toast.makeText(app, "Copied", Toast.LENGTH_SHORT).show();
        });
    }

    @Override public void readLog(Promise then) { looks.execute(() -> then.resolve(endOfLog())); }

    private String endOfLog() {
        try (RandomAccessFile f = new RandomAccessFile(new File(Node.folder(app), "vein.log"), "r")) {
            long from = Math.max(0, f.length() - LOG_MOST);
            byte[] part = new byte[(int) (f.length() - from)];
            f.seek(from);
            f.readFully(part);
            String text = new String(part, StandardCharsets.UTF_8);
            // Not from the middle of a line.
            return from == 0 ? text : text.substring(text.indexOf('\n') + 1);
        } catch (IOException e) { return ""; }
    }
}
