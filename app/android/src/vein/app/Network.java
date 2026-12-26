// One network: our addresses there, what it may do to this phone, and how to leave it.
package vein.app;

import android.widget.Switch;

public final class Network extends Screen {
    /** What a network may do, with the words of docs/APP.md. The last two are asked before the setting is turned on. */
    private static final String[][] SETTINGS = {
        {"allowManaged", "Set an address and routes in private ranges", null, null},
        {"allowGlobal", "Also use ranges on the public internet", "Let NAME use ranges on the public internet?",
            "Whoever runs the network can then draw in traffic for public addresses they pick."},
        {"allowDefault", "Send all internet traffic through the network", "Send all internet traffic through NAME?",
            "The machine at the other end then sees where your traffic goes."},
        {"allowDNS", "Look up names of the network", null, null},
    };

    @Override void draw(Status s) {
        Status.Net n = s.network(getIntent().getStringExtra("id"));
        // It was left.
        if (n == null) { finish(); return; }
        boolean on = isOn(n), waits = on && s.isDeaf(), good = !on || waits || n.state.equals("ok");
        setTitle(n.name);
        put(head(n.name), 0);
        put(turn(!on ? "Off" : waits ? "Connecting…" : n.line, on, yes -> change(n, yes)), 8);
        line(0);
        if (!good) put(words("⚑ " + (n.help.isEmpty() ? n.line : n.help), 17, R.color.alarm, false), 12);
        if (!n.addresses.isEmpty()) {
            put(words("This phone there", 19, R.color.ink, true), 28);
            for (String a : n.addresses) { row(a, "Tap to copy", false, () -> copy(a)); line(0); }
        }
        put(words("What the network may do", 19, R.color.ink, true), 28);
        for (String[] w : SETTINGS) {
            Switch t = turn(w[1], n.may(w[0]), yes -> {
                Runnable change = () -> tell(a -> { if (!a.good) ask("The setting did not change", a.text, null, null); }, "set", n.id, w[0] + "=" + (yes ? 1 : 0));
                if (yes && w[2] != null) ask(w[2].replace("NAME", "“" + n.name + "”"), w[3], "Turn on", change); else change.run();
            });
            put(t, 0);
            line(0);
        }
        put(button("Leave the network", false, () -> ask("Leave “" + n.name + "”?",
            "This phone is then no longer on that network. To come back, join with an invite.", "Leave",
            () -> tell(a -> { if (a.good) { stopIfIdle(); finish(); } else ask("This phone is still on “" + n.name + "”", a.text, null, null); }, "leave", n.id))), 32);
    }
}
