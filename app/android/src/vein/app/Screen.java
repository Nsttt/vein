// What all screens share: how they look, and that they follow the node while somebody looks at them.
package vein.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.VpnService;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.JSONException;

abstract class Screen extends Activity {
    private static final int ALLOW = 1;
    private static final long EVERY = 2000;
    /** One after the other, so that an answer never comes before that of an earlier question. */
    private static final ExecutorService looks = Executors.newSingleThreadExecutor(), deeds = Executors.newSingleThreadExecutor();
    static final int WIDE = ViewGroup.LayoutParams.MATCH_PARENT, FIT = ViewGroup.LayoutParams.WRAP_CONTENT;

    private final Handler hand = new Handler(Looper.getMainLooper());
    private final Runnable look = this::look;
    LinearLayout page;
    private Status last;
    private boolean seen;
    private Runnable whenAllowed;

    /** Draws the page for `s`. It is empty before. */
    abstract void draw(Status s);

    /** Whether to draw anew when something has changed. Not for a page with a field in it. */
    boolean follows() { return true; }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(20), dp(24), dp(20), dp(32));
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setFitsSystemWindows(true);
        scroll.addView(page, WIDE, FIT);
        setContentView(scroll);
    }

    @Override protected void onStart() {
        super.onStart();
        seen = true;
        // Android has ended it to save memory, or for an update, and has not started it again yet. The user has not turned it off.
        if (!Vpn.on && Vpn.wanted(this) && VpnService.prepare(this) == null) begin(); else look();
    }

    @Override protected void onStop() {
        seen = false;
        hand.removeCallbacks(look);
        super.onStop();
    }

    /** Asks the node how it is, now and then again and again. */
    final void look() {
        hand.removeCallbacks(look);
        looks.execute(() -> {
            Status s = now();
            runOnUiThread(() -> {
                if (!seen) return;
                boolean news = last == null || !last.text.equals(s.text);
                last = s;
                if (news && follows()) redraw();
                heard(s);
                hand.removeCallbacks(look);
                hand.postDelayed(look, s.state.equals("starting") ? 200 : EVERY);
            });
        });
    }

    /** For a page that does not draw itself anew. */
    void heard(Status s) {}

    final Status status() { return last; }

    final void redraw() {
        page.removeAllViews();
        draw(last);
    }

    private Status now() {
        boolean on = Vpn.on;
        try {
            Status s = new Status(Node.ask(getApplicationContext(), "look").text);
            // The node needs a moment before it can be asked. Until then the list of networks comes from its files.
            return on && s.state.equals("off") ? s.with("starting", "Connecting…", "") : on || Vpn.trouble.isEmpty() ? s : s.with("off", s.line, Vpn.trouble);
        } catch (JSONException e) { return on ? Status.off("starting", "Connecting…", "") : Status.off("off", "Vein does not answer", Vpn.trouble); }
    }

    /** Whether network `n` works for the user now, or is on its way to it. */
    static boolean isOn(Status.Net n) { return Vpn.on && n.isOn(); }

    /** Turns network `n` on or off. Vein runs only while one of them is on. */
    final void change(Status.Net n, boolean yes) {
        if (yes && !Vpn.on) {
            // What was on when Vein stopped stays off: only what the user turns on now is on.
            allow(() -> deeds.execute(() -> {
                Node.ask(getApplicationContext(), "rest");
                Node.Answer a = Node.ask(getApplicationContext(), "switch", n.id, "on");
                runOnUiThread(() -> { if (a.good) begin(); else failed(n, a); look(); });
            }));
            return;
        }
        tell(a -> { if (!a.good) failed(n, a); else if (!yes) stopIfIdle(); }, "switch", n.id, yes ? "on" : "off");
    }

    private void failed(Status.Net n, Node.Answer a) { ask("Could not change “" + n.name + "”", a.text, null, null); }

    /** Stops Vein if no network is on any more. It would only cost battery. */
    final void stopIfIdle() {
        looks.execute(() -> {
            Status s = now();
            runOnUiThread(() -> {
                if (Vpn.on && !s.isDeaf() && !s.anyOn()) Vpn.stop(getApplicationContext());
                look();
            });
        });
    }

    // ---- What the user can do ----

    /** Starts Vein for a network that the user is about to join, and then does `then`. */
    final void beginToJoin(Runnable then) {
        if (Vpn.on) { then.run(); return; }
        allow(() -> deeds.execute(() -> {
            Node.ask(getApplicationContext(), "rest");
            runOnUiThread(() -> { begin(); then.run(); });
        }));
    }

    private void begin() {
        Vpn.on = true;
        Vpn.trouble = "";
        Vpn.start(getApplicationContext());
        look();
    }

    /** Does `then` once the user has agreed that Vein is the VPN. Android asks only the first time. */
    private void allow(Runnable then) {
        whenAllowed = then;
        Intent ask = VpnService.prepare(this);
        if (ask == null) { allowed(); return; }
        startActivityForResult(ask, ALLOW);
    }

    private void allowed() {
        Runnable then = whenAllowed;
        whenAllowed = null;
        // Without it everything works, but nothing shows that Vein is on.
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] {android.Manifest.permission.POST_NOTIFICATIONS}, 2);
        if (then != null) then.run();
    }

    @Override protected void onActivityResult(int what, int result, Intent data) {
        if (what != ALLOW) return;
        if (result == RESULT_OK) { allowed(); return; }
        whenAllowed = null;
        refused();
        // A switch that was moved goes back.
        if (last != null && follows()) redraw();
    }

    /** The user did not want a VPN, or another one is always on, and then Android does not even ask. */
    void refused() {
        ask("Vein stays off", "Vein needs your permission to be the VPN of this phone. If Android did not ask you, another app is set as the always-on VPN. You can change that in the settings of Android, under VPN.", null, null);
    }

    /** Runs a command of `vein`, and hands on how it ended. */
    final void tell(Consumer<Node.Answer> then, String... words) {
        deeds.execute(() -> {
            // It may have been turned on just now.
            for (int i = 0; i < 50 && now().isDeaf() && Vpn.on; i++) android.os.SystemClock.sleep(100);
            Node.Answer a = Node.ask(getApplicationContext(), words);
            runOnUiThread(() -> {
                if (isDestroyed()) return;
                then.accept(a);
                look();
            });
        });
    }

    /** Asks before something is done, or only says something if there is nothing to do. */
    final void ask(String title, String text, String yes, Runnable then) {
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle(title).setMessage(text);
        if (then == null) b.setPositiveButton("OK", null);
        else b.setPositiveButton(yes, (d, w) -> then.run()).setNegativeButton("Cancel", null);
        b.setOnDismissListener(d -> { if (last != null && follows()) redraw(); }).show();
    }

    final void copy(String text) {
        getSystemService(ClipboardManager.class).setPrimaryClip(new ClipData("Vein", new String[] {ClipDescription.MIMETYPE_TEXT_PLAIN}, new ClipData.Item(text)));
        // Android 13 and later say so themselves.
        if (Build.VERSION.SDK_INT < 33) Toast.makeText(this, "Copied", Toast.LENGTH_SHORT).show();
    }

    // ---- How it looks ----

    final int dp(float n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    final TextView words(String text, float size, int colour, boolean bold) {
        TextView t = new TextView(this);
        t.setText(text);
        t.setTextSize(size);
        t.setTextColor(getColor(colour));
        t.setLineSpacing(0, 1.15f);
        if (bold) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    final void put(View v, int above) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(WIDE, FIT);
        p.topMargin = dp(above);
        page.addView(v, p);
    }

    final TextView head(String text) {
        TextView t = words(text, 28, R.color.ink, true);
        t.setAccessibilityHeading(true);
        return t;
    }

    final void line(int above) {
        View v = new View(this);
        v.setBackgroundColor(getColor(R.color.line));
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(WIDE, Math.max(1, dp(1)));
        p.topMargin = dp(above);
        page.addView(v, p);
    }

    /** A row with a switch at its end. The row and the switch do different things. */
    final void switchRow(String title, String below, boolean bad, boolean on, Consumer<Boolean> turned, Runnable then) {
        LinearLayout both = new LinearLayout(this);
        both.setGravity(Gravity.CENTER_VERTICAL);
        both.addView(rowView(title, below, bad, then), new LinearLayout.LayoutParams(0, FIT, 1));
        Switch s = turn("", on, turned);
        s.setContentDescription(title);
        s.setPadding(dp(16), 0, 0, 0);
        both.addView(s, new LinearLayout.LayoutParams(FIT, FIT));
        page.addView(both, WIDE, FIT);
    }

    /** One row: what it is, and in smaller letters how it is. Red says that it needs a look. */
    final void row(String title, String below, boolean bad, Runnable then) { page.addView(rowView(title, below, bad, then), WIDE, FIT); }

    private LinearLayout rowView(String title, String below, boolean bad, Runnable then) {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(56));
        r.setPadding(0, dp(10), 0, dp(10));
        r.addView(words(title, 17, R.color.ink, true));
        if (!below.isEmpty()) r.addView(words((bad ? "⚑ " : "") + below, 15, bad ? R.color.alarm : R.color.soft, bad));
        if (then != null) {
            r.setBackground(new RippleDrawable(ColorStateList.valueOf(getColor(R.color.line)), null, new GradientDrawable()));
            r.setOnClickListener(v -> then.run());
            r.setFocusable(true);
        }
        return r;
    }

    final Button button(String text, boolean main, Runnable then) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(17);
        b.setMinHeight(dp(48));
        b.setTextColor(getColor(main ? android.R.color.white : R.color.ink));
        GradientDrawable shape = new GradientDrawable();
        shape.setCornerRadius(dp(5));
        shape.setColor(getColor(main ? R.color.red : R.color.sheet));
        if (!main) shape.setStroke(dp(1), getColor(R.color.edge));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(getColor(main ? R.color.ink : R.color.line)), shape, null));
        b.setStateListAnimator(null);
        b.setOnClickListener(v -> then.run());
        return b;
    }

    final Switch turn(String text, boolean yes, Consumer<Boolean> then) {
        Switch s = new Switch(this);
        s.setText(text);
        s.setTextSize(17);
        s.setTextColor(getColor(R.color.ink));
        s.setMinHeight(dp(56));
        s.setSwitchPadding(dp(16));
        s.setChecked(yes);
        s.setOnCheckedChangeListener((v, now) -> then.accept(now));
        return s;
    }
}
