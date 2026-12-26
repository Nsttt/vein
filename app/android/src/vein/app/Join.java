// Takes an invite: typed, pasted, shared by another app, or from a link. Nothing happens before the button is pressed.
package vein.app;

import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

public final class Join extends Screen {
    private EditText field;
    private Button go;
    private TextView trouble;

    @Override boolean follows() { return false; }

    @Override void draw(Status s) {}

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        put(head("Join a network"), 0);
        put(words("Paste the invite that whoever runs the network gave you. A private network also has to approve this phone before it is connected.", 17, R.color.soft, false), 8);
        TextView label = words("Invite, or the ID of a network", 17, R.color.ink, true);
        put(label, 24);
        field = new EditText(this);
        field.setId(View.generateViewId());
        label.setLabelFor(field.getId());
        // An invite is no prose and may be a secret: no help with writing, and nothing for the keyboard to remember.
        field.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        field.setImeOptions(EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        field.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        field.setTypeface(Typeface.MONOSPACE);
        field.setTextSize(15);
        field.setTextColor(getColor(R.color.ink));
        field.setMinLines(3);
        field.setMaxLines(8);
        field.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        field.setPadding(dp(11), dp(10), dp(11), dp(10));
        GradientDrawable frame = new GradientDrawable();
        frame.setCornerRadius(dp(5));
        frame.setStroke(dp(1), getColor(R.color.edge));
        field.setBackground(frame);
        put(field, 5);
        trouble = words("", 17, R.color.alarm, false);
        trouble.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        trouble.setVisibility(View.GONE);
        put(trouble, 12);
        go = button("Join", true, this::join);
        put(go, 20);
        if (saved == null) take(getIntent());
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        take(i);
    }

    private void take(Intent i) {
        String text = Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : i.getData() == null ? null : i.getData().getSchemeSpecificPart();
        if (text != null) field.setText(invite(text));
    }

    /** The invite in a text that somebody shares, which may have more around it. All of it if there is none. */
    static String invite(String text) {
        for (String w : text.trim().split("\\s+")) if (w.startsWith("vein1/") || w.startsWith("vein1-secret/")) return w;
        return text.trim();
    }

    private void join() {
        String text = invite(field.getText().toString());
        if (text.isEmpty()) { say("Paste an invite first."); return; }
        say("");
        beginToJoin(() -> {
            go.setEnabled(false);
            go.setText("Joining…");
            tell(a -> {
                go.setEnabled(true);
                go.setText("Join");
                if (a.good) { showNetworks(); return; }
                say(a.text);
                // It may have been started only for this.
                stopIfIdle();
            }, "join", text);
        });
    }

    /** Goes to the first screen. A link opens this one alone, and then there is nothing behind it to go back to. */
    private void showNetworks() {
        startActivity(new Intent(this, Main.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        finish();
    }

    private void say(String what) {
        trouble.setText(what.isEmpty() ? "" : "⚑ " + what);
        trouble.setVisibility(what.isEmpty() ? View.GONE : View.VISIBLE);
    }
}
