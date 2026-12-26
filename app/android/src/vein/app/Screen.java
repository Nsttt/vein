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
        look();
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
        if (!Vpn.on) {
            String why = Vpn.trouble;
            return Status.off("off", "Vein is off", why);
        }
        Node.Answer a = Node.ask(getApplicationContext(), "look");
        try {
            Status s = new Status(a.text);
            // The node needs a moment before it can be asked.
            return s.state.equals("off") ? Status.off("starting", "Starting…", "") : s;
        } catch (JSONException e) { return Status.off("starting", "Starting…", ""); }
    }

    // ---- What the user can do ----

    /** Turns Vein on if it is not, with the consent that Android asks for once, and then does `then`. */
    final void turnOn(Runnable then) {
        if (Vpn.on) { then.run(); return; }
        Intent ask = VpnService.prepare(this);
        whenAllowed = () -> {
            Vpn.on = true;
            Vpn.start(getApplicationContext());
            then.run();
            look();
        };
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
    }

    /** The user did not want a VPN, or another one is always on, and then Android does not even ask. */
    void refused() {
        ask("Vein stays off", "Without your consent Android gives Vein no network. If it did not ask you, another VPN is set to be always on: look in the settings of Android under VPN.", null, null);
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

    /** One row: what it is, and in smaller letters how it is. Red says that it needs a look. */
    final void row(String title, String below, boolean bad, Runnable then) {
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
        page.addView(r, WIDE, FIT);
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
