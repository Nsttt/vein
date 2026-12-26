// A stand-in for vein.exe that plays what a test wrote into VEIN_DIR, and writes down how it was called:
//   state   the line that "watch" says now. "end" makes it end, "hang" makes it silent
//   fail    if it is there, every other command fails with this text
//   calls   one line per call, with "|" between the arguments and \n for a new line
using System;
using System.IO;
using System.Text;
using System.Threading;

static class StandIn {
    static int Main(string[] args) {
        var dir = Environment.GetEnvironmentVariable("VEIN_DIR");
        Func<string, string> read = name => {
            // The test may be writing it.
            try { return File.ReadAllText(Path.Combine(dir, name)).Trim(); } catch (IOException) { return null; }
        };
        // Before the call is written down: a test that has seen the call may already write what the next one should do.
        var why = read("fail");
        for (int i = 0; ; i++) {
            try { File.AppendAllText(Path.Combine(dir, "calls"), string.Join("|", args).Replace("\r", "").Replace("\n", "\\n") + "\n"); break; } catch (IOException) when (i < 50) { Thread.Sleep(20); }
        }
        var print = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        if (args[0] == "watch") {
            string last = null;
            for (int quiet = 0; ; quiet++, Thread.Sleep(100)) {
                var now = read("state");
                if (now == "end") return 0;
                if (string.IsNullOrEmpty(now) || now == "hang" || (now == last && quiet < 100)) continue;
                print.Write(now + "\n");
                last = now;
                quiet = 0;
            }
        }
        if (why != null) {
            using (var error = new StreamWriter(Console.OpenStandardError(), new UTF8Encoding(false))) error.Write("vein: " + why + "\n");
            return 1;
        }
        if (args[0] == "wake") print.Write("nas sent the packet on its LAN.\nThe machine takes a moment to start.\n");
        if (args[0] == "join") print.Write("joined 0123456789abcdefgh00 on vein0\n");
        return 0;
    }
}
