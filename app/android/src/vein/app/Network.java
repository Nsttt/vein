// One network: our addresses there, what it may do to this phone, and how to leave it.
package vein.app;

import android.widget.Switch;

public final class Network extends Screen {
    /** What a network may do, with the words of docs/APP.md. The last two are asked before the setting is turned on. */
    private static final String[][] SETTINGS = {
        {"allowManaged", "Assign an address and private routes", null, null},
        {"allowGlobal", "Use public IP ranges", "Let NAME use public IP ranges?",
            "Whoever runs the network can then pick public addresses, and your traffic to them goes through the network."},
        {"allowDefault", "Send all internet traffic through the network", "Send all internet traffic through NAME?",
            "The machine at the other end can then see where your traffic goes."},
        {"allowDNS", "Use the network's DNS names", null, null},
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
            put(words("IP addresses of this phone", 19, R.color.ink, true), 28);
            for (String a : n.addresses) { row(a, "Tap to copy", false, () -> copy(a)); line(0); }
        }
        put(words("Permissions", 19, R.color.ink, true), 28);
        for (String[] w : SETTINGS) {
            Switch t = turn(w[1], n.may(w[0]), yes -> {
                Runnable change = () -> tell(a -> { if (!a.good) ask("Could not change the setting", a.text, null, null); }, "set", n.id, w[0] + "=" + (yes ? 1 : 0));
                if (yes && w[2] != null) ask(w[2].replace("NAME", "“" + n.name + "”"), w[3], "Turn on", change); else change.run();
            });
            put(t, 0);
            line(0);
        }
        put(button("Leave the network", false, () -> ask("Leave “" + n.name + "”?",
            "This phone is then no longer on the network. To come back, join again with an invite.", "Leave",
            () -> tell(a -> { if (a.good) { stopIfIdle(); finish(); } else ask("Could not leave “" + n.name + "”", a.text, null, null); }, "leave", n.id))), 32);
    }
}
