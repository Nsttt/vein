// The first screen: whether this phone is connected, and its networks.
package vein.app;

import android.content.Intent;
import android.widget.Switch;

public final class Main extends Screen {
    @Override void draw(Status s) {
        put(head(s.line), 0);
        if (!s.help.isEmpty()) put(words(s.help, 17, R.color.soft, false), 8);
        for (String p : s.problems) put(words("⚑ " + p, 17, R.color.alarm, false), 12);
        Switch power = turn("Vein", Vpn.on, yes -> {
            if (yes) turnOn(() -> {}); else Vpn.stop(getApplicationContext());
            page.postDelayed(this::look, 100);
        });
        put(power, 16);
        line(4);
        for (Status.Net n : s.networks) {
            row(n.name, n.state.equals("ok") && !n.addresses.isEmpty() ? n.line + " · " + n.addresses.get(0) : n.line, !n.state.equals("ok"),
                () -> startActivity(new Intent(this, Network.class).putExtra("id", n.id)));
            line(0);
        }
        put(button("Join a network", s.networks.isEmpty(), () -> startActivity(new Intent(this, Join.class))), 24);
        if (!s.slow.isEmpty()) put(words("Slower than it could be", 19, R.color.ink, true), 32);
        for (String w : s.slow) put(words(w, 15, R.color.soft, false), 8);
        put(words("This phone", 19, R.color.ink, true), 32);
        if (!s.address.isEmpty()) {
            row("Its address in Vein", s.address + " · tap to copy", false, () -> copy(s.address));
            line(0);
        }
        row("What Vein did", "The log, for when something does not work", false, () -> startActivity(new Intent(this, Log.class)));
    }
}
