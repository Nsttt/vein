// What `vein look` says, which is a line of `vein watch`: node/watch.blood says what the fields mean. A field that is missing is empty.
package vein.app;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Status {
    /** One network that this phone is on, or wants to be on. */
    static final class Net {
        final String id, name, state, line, help;
        final List<String> addresses;
        private final JSONObject all;

        Net(JSONObject o) {
            all = o;
            id = o.optString("id");
            name = plain(o.optString("name"), 63);
            state = o.optString("state");
            line = plain(o.optString("line"), 80);
            help = plain(o.optString("help"), 800);
            addresses = texts(o, "addresses");
        }

        boolean may(String setting) { return all.optBoolean(setting); }
        /** Whether the user has it on. */
        boolean isOn() { return all.optBoolean("on", true); }
    }

    final String state, line, help, address;
    final List<String> problems;
    /** Members that are reached through a heart, and why. */
    final List<String> slow = new ArrayList<>();
    final List<Net> networks = new ArrayList<>();
    /** What was read, to see whether anything is new. */
    final String text;

    Status(String text) throws JSONException {
        this.text = text;
        JSONObject o = new JSONObject(text);
        state = o.optString("state");
        line = plain(o.optString("line"), 80);
        help = plain(o.optString("help"), 800);
        address = o.optString("address");
        problems = texts(o, "problems");
        for (JSONObject s : objects(o, "slow")) slow.add(plain(s.optString("line") + ". " + s.optString("help"), 800));
        for (JSONObject n : objects(o, "networks")) networks.add(new Net(n));
        // One that is switched keeps its place.
        networks.sort(java.util.Comparator.comparing((Net n) -> n.name).thenComparing(n -> n.id));
    }

    /** What the app says itself while there is no node to ask. */
    static Status off(String state, String line, String help) {
        try {
            return new Status(new JSONObject().put("state", state).put("line", line).put("help", help).toString());
        } catch (JSONException e) { throw new AssertionError(e); }
    }

    /** The same networks with another word on how it goes. */
    Status with(String state, String line, String help) {
        try {
            return new Status(new JSONObject(text).put("state", state).put("line", line).put("help", help).toString());
        } catch (JSONException e) { throw new AssertionError(e); }
    }

    /** Whether the node cannot be asked for anything now. */
    boolean isDeaf() { return state.equals("off") || state.equals("starting"); }

    boolean anyOn() {
        for (Net n : networks) if (n.isOn()) return true;
        return false;
    }

    Net network(String id) {
        for (Net n : networks) if (n.id.equals(id)) return n;
        return null;
    }

    private static List<JSONObject> objects(JSONObject o, String key) {
        List<JSONObject> list = new ArrayList<>();
        JSONArray a = o.optJSONArray(key);
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) list.add(a.optJSONObject(i));
        return list;
    }

    private static List<String> texts(JSONObject o, String key) {
        List<String> list = new ArrayList<>();
        JSONArray a = o.optJSONArray(key);
        for (int i = 0; a != null && i < a.length(); i++) list.add(plain(a.optString(i), 800));
        return list;
    }

    /** Text from elsewhere as one harmless line: nothing in it can break the line, turn the direction of what follows, or be endless. */
    static String plain(String text, int most) {
        StringBuilder out = new StringBuilder();
        text.codePoints().limit(most).forEach(c -> {
            int kind = Character.getType(c);
            boolean bad = kind == Character.CONTROL || kind == Character.FORMAT || kind == Character.LINE_SEPARATOR
                || kind == Character.PARAGRAPH_SEPARATOR || kind == Character.SURROGATE;
            out.appendCodePoint(bad ? ' ' : c);
        });
        if (text.codePointCount(0, text.length()) > most) out.append('…');
        return out.toString().trim();
    }
}
