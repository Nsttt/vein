// The end of the log of the node, to read or to copy.
package vein.app;

import android.graphics.Typeface;
import android.os.Bundle;
import android.widget.TextView;
import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;

public final class Log extends Screen {
    private static final int MOST = 32_768;

    @Override boolean follows() { return false; }

    @Override void draw(Status s) {}

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        put(head("Log"), 0);
        put(words("It has the names of your networks and the addresses of other machines, so be careful who you share it with.", 17, R.color.soft, false), 8);
        String text = end();
        put(button("Copy", false, () -> copy(text)), 16);
        TextView t = words(text.isEmpty() ? "Nothing yet." : text, 13, R.color.ink, false);
        t.setTypeface(Typeface.MONOSPACE);
        t.setTextIsSelectable(true);
        put(t, 16);
    }

    private String end() {
        try (RandomAccessFile f = new RandomAccessFile(new File(Node.folder(this), "vein.log"), "r")) {
            long from = Math.max(0, f.length() - MOST);
            byte[] part = new byte[(int) (f.length() - from)];
            f.seek(from);
            f.readFully(part);
            String text = new String(part, StandardCharsets.UTF_8);
            // Not from the middle of a line.
            return from == 0 ? text : text.substring(text.indexOf('\n') + 1);
        } catch (IOException e) { return ""; }
    }
}
