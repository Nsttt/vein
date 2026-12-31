// The node, which is a library in here: node/phone/library.blood says what it takes. Everything goes through a pair of sockets, one line of JSON
// at a time, as with the program `vein` elsewhere.
package vein.app;

import android.content.Context;
import android.os.ParcelFileDescriptor;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class Node {
    /** What a call returns when it is done, when it could not be done, and when the library broke off. */
    static final int DONE = 1, WRONG = 2, BROKEN = 0;

    static { System.loadLibrary("vein"); }

    private static native int call(int fd);

    private Node() {}

    /** Where the node keeps its keys and networks. Android never copies this directory to another phone or into a backup. */
    static File folder(Context c) { return new File(c.getNoBackupFilesDir(), "node"); }

    /** The signed list of common hearts that comes with the app: packaging/aorta. */
    static String commonHearts(Context c) throws IOException {
        try (InputStream in = c.getAssets().open("aorta")) { return Base64.encodeToString(bytes(in), Base64.NO_WRAP); }
    }

    static final class Answer {
        final boolean good;
        final String text;
        Answer(boolean good, String text) { this.good = good; this.text = text; }
    }

    /** Runs `words` as `vein` would, and waits for that. Not for the thread that draws. */
    static Answer ask(Context c, String... words) {
        try {
            ParcelFileDescriptor[] pair = ParcelFileDescriptor.createReliableSocketPair();
            try (ParcelFileDescriptor ours = pair[0]) {
                int[] code = {BROKEN};
                Thread worker = new Thread(() -> {
                    code[0] = call(pair[1].getFd());
                    close(pair[1]);
                }, "vein " + words[0]);
                worker.start();
                write(ours, new JSONObject().put("dir", folder(c).getPath()).put("words", new JSONArray(words)));
                String text = readAll(ours);
                worker.join();
                if (code[0] == DONE) return new Answer(true, text.trim());
                return new Answer(false, text.isEmpty() ? "Vein did not say what went wrong." : sentence(text));
            }
        } catch (IOException | JSONException e) {
            return new Answer(false, "Vein does not answer.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Answer(false, "Vein was interrupted.");
        }
    }

    /** Runs the node until `line` closes. */
    static int run(int line) { return call(line); }

    static void write(ParcelFileDescriptor to, JSONObject line) throws IOException {
        // Not closed: that would close the descriptor, which others still use.
        @SuppressWarnings("resource") FileOutputStream out = new FileOutputStream(to.getFileDescriptor());
        out.write((line + "\n").getBytes(StandardCharsets.UTF_8));
    }

    private static String readAll(ParcelFileDescriptor from) throws IOException {
        @SuppressWarnings("resource") InputStream in = new java.io.FileInputStream(from.getFileDescriptor());
        return new String(bytes(in), StandardCharsets.UTF_8);
    }

    private static byte[] bytes(InputStream in) throws IOException {
        ByteArrayOutputStream all = new ByteArrayOutputStream();
        byte[] part = new byte[8192];
        for (int n; (n = in.read(part)) > 0; ) all.write(part, 0, n);
        return all.toByteArray();
    }

    static void close(ParcelFileDescriptor fd) {
        try { fd.close(); } catch (IOException e) { /* It is gone either way. */ }
    }

    /** The message with a capital at the start and a full stop at the end. */
    private static String sentence(String text) {
        String t = text.trim();
        return t.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + t.substring(1) + (t.endsWith(".") || t.endsWith("?") ? "" : ".");
    }
}
