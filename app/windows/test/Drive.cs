// Uses the app as a person does, with the mouse and the keyboard, and looks at its windows and at how it called the stand-in for
// vein.exe. "drive.exe PART DIR" runs one part in the desktop it is started in. For a picture it writes DIR/shot with a name, and
// test.sh takes it and removes the file.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

static class Drive {
    delegate bool Each(IntPtr window, IntPtr _);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr _);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr window, Each f, IntPtr _);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr window, StringBuilder to, int size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageW(IntPtr window, int message, IntPtr w, StringBuilder l);
    [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr window, int message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr window, out int process);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowW(string kind, string title);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect r);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(int flags, int x, int y, int data, IntPtr extra);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, int flags, IntPtr extra);

    const string Id = "0123456789abcdefgh00", Invite = "vein1/0123456789abcdefgh00/abcdefghjkmnpqrs/vxny5gmftz6fg26p6803r603pk8yyear2bav3bmfet3g72kx74kn7svaf4z7ccjn0rvqw6gvsbp868ns267v7mxzkmfsb2hv2bh7a98@heart.example:9797/";
    static string dir;
    static Process app;

    static string At(string name) { return Path.Combine(dir, name); }

    static void Until(string what, Func<bool> f, int seconds = 20) {
        var clock = Stopwatch.StartNew();
        while (!f()) {
            if (clock.Elapsed.TotalSeconds > seconds) { Shot("failed"); throw new Exception("timed out: " + what + "\n  windows: " + string.Join(" / ", Windows().Select(w => Class(w) + " " + All(w))) + "\n  calls: " + string.Join(" ; ", Calls())); }
            Thread.Sleep(50);
        }
    }

    static void State(string line) {
        for (int i = 0; ; i++) try { File.WriteAllText(At("state"), line); return; } catch (IOException) when (i < 50) { Thread.Sleep(20); }
    }
    static string View(string state, string line, string help, params string[] networks) { return "{\"state\":\"" + state + "\",\"line\":\"" + line + "\",\"help\":\"" + help + "\",\"address\":\"abcdefghjkmnpqrs\",\"problems\":[],\"networks\":[" + string.Join(",", networks) + "]}"; }
    static string Net(string id, string name, string state, string line, string help, string addresses) { return "{\"id\":\"" + id + "\",\"name\":\"" + name + "\",\"state\":\"" + state + "\",\"line\":\"" + line + "\",\"help\":\"" + help + "\",\"addresses\":[" + addresses + "],\"allowManaged\":true,\"on\":" + (state == "off" ? "false" : "true") + "}"; }
    static readonly string New = View("new", "Not on a network yet", "Paste an invite to join one. Whoever runs the network gives it to you.");
    static readonly string Home = Net(Id, "home", "ok", "Connected", "", "\"10.77.0.2\",\"fd00::1\"");
    static readonly string Rests = Net(Id, "home", "off", "Off", "Nothing is sent or received, and nobody on the network sees this machine. Its settings are kept.", "");
    static readonly string Work = Net("1123456789abcdefgh00", "R&D lab", "wait", "Waiting for approval", "Whoever runs this network has to approve this machine. Its address is abcdefghjkmnpqrs.", "");
    static readonly string Denied = View("denied", "You are not allowed to use Vein yet", "An administrator of this machine can allow it. In a terminal: vein app allow ann, in a prompt opened with Run as administrator");

    static string[] Calls() { try { return File.ReadAllLines(At("calls")); } catch (IOException) { return new string[0]; } }
    static string LastCall() { return Calls().LastOrDefault(c => c != "watch") ?? ""; }

    static string Class(IntPtr w) { var s = new StringBuilder(256); GetClassNameW(w, s, 256); return s.ToString(); }
    static string TextOf(IntPtr w) { var s = new StringBuilder(8000); SendMessageW(w, 0xd, (IntPtr)8000, s); return s.ToString(); }
    static List<IntPtr> Windows() {
        var all = new List<IntPtr>();
        EnumWindows((w, _) => { int p; GetWindowThreadProcessId(w, out p); if (IsWindowVisible(w) && app != null && p == app.Id) all.Add(w); return true; }, IntPtr.Zero);
        return all;
    }
    static List<string> Parts(IntPtr window) {
        var all = new List<string> { TextOf(window) };
        EnumChildWindows(window, (w, _) => { if (IsWindowVisible(w)) all.Add(TextOf(w)); return true; }, IntPtr.Zero);
        return all;
    }
    static string All(IntPtr window) { return string.Join(" | ", Parts(window)); }
    static IntPtr Titled(string title) { return Windows().FirstOrDefault(w => TextOf(w) == title && Class(w) != "#32768"); }
    static bool Shows(string title, string text) { var w = Titled(title); return w != IntPtr.Zero && All(w).Contains(text); }
    static bool MenuOpen() { return Windows().Any(w => Class(w) == "#32768"); }

    static void Key(byte key, params byte[] with) {
        foreach (var k in with) keybd_event(k, 0, 0, IntPtr.Zero);
        keybd_event(key, 0, 0, IntPtr.Zero); keybd_event(key, 0, 2, IntPtr.Zero);
        foreach (var k in with) keybd_event(k, 0, 2, IntPtr.Zero);
        Thread.Sleep(150);
    }
    const byte Enter = 13, Escape = 27, Tab = 9, Control = 17, Down = 40, Right = 39;
    static void Clip(string text) { for (int i = 0; ; i++) try { if (text.Length == 0) Clipboard.Clear(); else Clipboard.SetText(text); return; } catch (ExternalException) when (i < 20) { Thread.Sleep(50); } }
    static string Clip() { try { return Clipboard.GetText(); } catch (ExternalException) { return ""; } }

    static void Shot(string name) {
        // What a window drew last may still be on its way to the screen.
        Thread.Sleep(400);
        File.WriteAllText(At("shot"), name);
        for (int i = 0; i < 800 && File.Exists(At("shot")); i++) Thread.Sleep(50);
    }

    static void Start(params string[] args) { app = Again(args); }
    static Process Again(params string[] args) { return Process.Start(new ProcessStartInfo(At("vein-app.exe"), string.Join(" ", args)) { UseShellExecute = false }); }

    /// <summary>Clicks on the icon, which is the only one and so the last thing in the taskbar.</summary>
    static void OpenMenu(bool right = false) {
        Until("the menu opens", () => {
            Rect r; GetWindowRect(FindWindowW("Shell_TrayWnd", null), out r);
            SetCursorPos(r.Right - 9, (r.Top + r.Bottom) / 2);
            Thread.Sleep(100);
            mouse_event(right ? 8 : 2, 0, 0, 0, IntPtr.Zero); mouse_event(right ? 16 : 4, 0, 0, 0, IntPtr.Zero);
            Thread.Sleep(500);
            return MenuOpen();
        });
    }
    /// <summary>Opens the menu and types the underlined letters. '>' goes to the first network, which is the second entry, and into its menu.</summary>
    static void Pick(params char[] letters) {
        OpenMenu();
        foreach (var c in letters) { if (c == '>') { Key(Down); Key(Down); Key(Right); } else Key((byte)char.ToUpperInvariant(c)); Thread.Sleep(150); }
    }

    static int done;
    static void Check(string name, Action f) { f(); done++; Console.WriteLine("ok  " + name); }
    static void Same(object is_, object should) { if (!Equals(is_, should)) throw new Exception("is " + is_ + "\n  should be " + should); }
    static void Ends(string why) { Until(why, () => app.HasExited); }

    static void Use() {
        const string title = "Join a network";
        State(New);
        Clip(Invite.Substring(0, 60) + "\r\n  " + Invite.Substring(60));
        Start();
        Check("started by hand it shows how things are, with the invite from the clipboard", () => {
            Until("the window", () => Shows(title, "Not on a network yet. Paste an invite") && Shows(title, "Whoever runs a private network has to approve this machine first."));
            Until("the invite", () => Shows(title, Invite.Substring(60)));
            Shot("join");
        });
        Check("what goes wrong is said in the window, and the text stays", () => {
            File.WriteAllText(At("fail"), "a part of this invite is missing: copy all of it, up to the / at the end");
            Key(Enter);
            Until("the reason", () => Shows(title, "A part of this invite is missing: copy all of it, up to the / at the end"));
            Same(Shows(title, Invite.Substring(60)), true);
            Shot("join-error");
            File.Delete(At("fail"));
        });
        Check("Enter joins, and the window goes", () => {
            Key(Enter);
            Until("it closes", () => Titled(title) == IntPtr.Zero);
            Same(LastCall(), "join|" + Invite.Substring(0, 60) + "\\n  " + Invite.Substring(60));
            State(View("on", "Connected", "", Home, Work));
            Thread.Sleep(1000);
            Shot("joined");
        });
        Check("a member that is reached through a heart is in the menu, and what is above it stays where it was", () => {
            State(View("on", "Connected", "", Home, Work).Replace("\"problems\":[]", "\"problems\":[],\"slow\":[{\"line\":\"nas is reached through a heart\",\"help\":\"Both routers change ports: every place sees another one, so neither side knows where to send. It would help to forward UDP port 9797 to this machine.\"}]"));
            Thread.Sleep(1000);
            OpenMenu(); Key(Down); Key(Down); Key(Down); Key(Down); Key(Right); Shot("slow"); Key(Escape); Key(Escape);
            Until("it closes", () => !MenuOpen());
        });
        Check("a machine is woken from the menu, and what goes wrong is said", () => {
            State(View("on", "Connected", "", Home, Work).Replace("\"problems\":[]", "\"problems\":[],\"machines\":[\"desk\",\"shed\"]"));
            Thread.Sleep(1000);
            Pick('w'); Shot("wake"); Key(Enter);
            Until("the call", () => LastCall() == "wake|desk");
            File.WriteAllText(At("fail"), "nas does not answer, so nothing was sent");
            Pick('w'); Key(Down); Key(Enter);
            Until("the reason", () => Shows("Vein", "Nas does not answer, so nothing was sent"));
            Same(LastCall(), "wake|shed");
            Key(Enter);
            File.Delete(At("fail"));
            Until("it goes", () => Titled("Vein") == IntPtr.Zero);
            State(View("on", "Connected", "", Home, Work));
            Thread.Sleep(1000);
        });
        Check("a click opens the menu, and Escape closes it", () => {
            OpenMenu(); Shot("menu"); Key(Escape); Until("it closes", () => !MenuOpen());
            OpenMenu(true); Key(Escape); Until("it closes", () => !MenuOpen());
        });
        Check("the address of the machine goes to the clipboard", () => { Clip("x"); Pick('c'); Until("the address", () => Clip() == "abcdefghjkmnpqrs"); });
        Check("the address in a network too", () => { Pick('>'); Shot("network"); Key(Down); Key(Down); Key(Enter); Until("the address", () => Clip() == "10.77.0.2"); });
        Check("a network is turned off and on again, without a question", () => {
            Pick('>', 'o');
            Until("the call", () => LastCall() == "set|" + Id + "|on=0");
            State(View("on", "Connected", "", Rests, Work)); Thread.Sleep(1000);
            Pick('>'); Shot("network-off"); Key((byte)'O');
            Until("the other call", () => LastCall() == "set|" + Id + "|on=1");
            Same(Titled("Vein"), IntPtr.Zero);
            State(View("on", "Connected", "", Home, Work)); Thread.Sleep(1000);
        });
        Check("a setting without risk needs no question", () => { Pick('>', 'a'); Until("the call", () => LastCall() == "set|" + Id + "|allowManaged=0"); });
        Check("the others ask first, and Enter alone does not do it", () => {
            foreach (var c in new[] { new[] { "i", "allowDefault", "sees where your traffic goes" }, new[] { "p", "allowGlobal", "public addresses they pick" } }) {
                int before = Calls().Length;
                Pick('>', c[0][0]);
                Until("the question", () => Shows("Vein", c[2]) && Shows("Vein", "everybody who uses this machine"));
                Shot("ask-" + c[1]);
                Key(Enter);
                Until("it goes", () => Titled("Vein") == IntPtr.Zero);
                Same(Calls().Length, before);
                Pick('>', c[0][0]);
                Until("the question", () => Shows("Vein", c[2]));
                Key(Tab); Key(Enter);
                Until("the call", () => LastCall() == "set|" + Id + "|" + c[1] + "=1");
            }
        });
        Check("leaving asks first, and says why it failed", () => {
            Pick('>', 'l');
            Until("the question", () => Shows("Vein", "Leave home?"));
            File.WriteAllText(At("fail"), "the node is busy");
            Key(Tab); Key(Enter);
            Until("the reason", () => Shows("Vein", "The node is busy"));
            Same(LastCall(), "leave|" + Id);
            Key(Enter);
            File.Delete(At("fail"));
        });
        Check("starting it again brings up the window of the first, but not at login", () => {
            var second = Again("--at-login"); second.WaitForExit(20000); Thread.Sleep(500);
            Same(Titled(title), IntPtr.Zero);
            second = Again(); second.WaitForExit(20000);
            Until("the window", () => Titled(title) != IntPtr.Zero);
            Key(Escape);
            Until("it closes", () => Titled(title) == IntPtr.Zero);
        });
        Check("the page: asked for once, web addresses only, and kept", () => {
            const string page = "The console";
            // The stand-in plays the browser. Wine has one for the whole machine, which it would rather use.
            using (var k = Registry.LocalMachine.CreateSubKey(@"Software\Classes\http\shell\open")) {
                k.DeleteSubKeyTree("ddeexec", false);
                using (var c = k.CreateSubKey("command")) c.SetValue("", "\"" + At("vein.exe") + "\" browser %1");
            }
            Pick('o');
            Until("the window", () => Shows(page, "http://localhost:9798"));
            Shot("page");
            Clip("file:///C:/windows/notepad.exe"); Key((byte)'V', Control); Key(Enter);
            Until("the reason", () => Shows(page, "It has to start with http:// or https://."));
            Key((byte)'A', Control); Clip("http://box.example:9798"); Key((byte)'V', Control); Key(Enter);
            Until("the browser", () => LastCall() == "browser|http://box.example:9798/");
            Same(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Vein", "Page", null), "http://box.example:9798/");
            int before = Calls().Length;
            Pick('o');
            Until("the browser again", () => Calls().Length > before && LastCall().StartsWith("browser|"));
            Pick('h');
            Until("the window to change it", () => Shows(page, "http://box.example:9798/"));
            Key(Escape);
            Until("it closes", () => Titled(page) == IntPtr.Zero);
        });
        Check("Quit ends the app and what it started", () => { Pick('q'); Ends("it ends"); Until("vein ends", () => Process.GetProcessesByName("vein").Length == 0); });
    }

    static void Trouble() {
        const string title = "Join a network";
        Clip("");
        State(Denied);
        Start("--at-login");
        Check("at login it leaves alone who may not use it", () => { Ends("it ends"); Same(app.ExitCode, 0); });
        Start();
        Check("started by hand it says why not", () => { Until("the reason", () => Shows(title, "You are not allowed to use Vein yet. An administrator")); Shot("denied"); });
        Check("when watch ends it starts again, and says so until then", () => {
            State("end");
            Until("no answer", () => Shows(title, "Vein does not answer"));
            int before = Calls().Length;
            State(View("on", "Connected", ""));
            Until("again", () => Shows(title, "Connected.") && Calls().Length > before);
        });
        Check("a node that is off", () => { State(View("off", "Vein is not running", "It normally starts with the machine.")); Until("off", () => Shows(title, "Vein is not running.")); Shot("off"); });
        Check("a watch that hangs is ended after 40 seconds", () => {
            State(View("on", "Connected", "")); Until("on", () => Shows(title, "Connected."));
            State("hang");
            int before = Calls().Length;
            Until("no answer", () => Shows(title, "Vein does not answer"), 50);
            Until("again", () => Calls().Length > before);
            State(View("on", "Connected", "")); Until("on", () => Shows(title, "Connected."));
        });
        Check("the installer can end it with a message", () => {
            EnumWindows((w, _) => { int p; GetWindowThreadProcessId(w, out p); if (p == app.Id && TextOf(w) == "Vein") PostMessageW(w, 0x10, IntPtr.Zero, IntPtr.Zero); return true; }, IntPtr.Zero);
            Ends("it ends");
        });
    }

    /// <summary>Has inside.sh do something with the real nodes, and fails if that does.</summary>
    static void Node(string what) { File.Delete(At("bad")); Shot("!" + what); if (File.Exists(At("bad"))) { Shot("failed"); throw new Exception(what + ": " + File.ReadAllText(At("bad"))); } }

    /// <summary>With the real vein.exe and two real nodes. The one that it asks runs on Linux, since Wine cannot do all that a node needs.</summary>
    static void Real() {
        const string title = "Join a network";
        var invite = File.ReadAllText(At("invite")).Trim();
        Clip(invite.Substring(0, 50));
        Start();
        Check("nobody has allowed this user", () => { Until("the reason", () => Shows(title, "You are not allowed to use Vein yet.")); Shot("denied"); });
        Check("now an administrator has", () => { Node("permit"); Until("it notices", () => Shows(title, "Not on a network yet.")); });
        Check("half an invite", () => { Key(Enter); Until("the reason", () => Shows(title, "A part of this invite is missing")); Shot("half"); });
        Check("all of it, as a mail program left it", () => {
            Key((byte)'A', Control); Clip("\"" + invite.Substring(0, 50) + "\r\n   " + invite.Substring(50) + "\"\r\n"); Key((byte)'V', Control); Key(Enter);
            Until("it closes", () => Titled(title) == IntPtr.Zero, 40);
            Node("waits");
            Thread.Sleep(2500);
            OpenMenu(); Shot("waits"); Key(Escape);
        });
        Check("the other side approves", () => {
            Node("approve");
            Until("the address", () => { Clip("x"); Pick('>'); Key(Down); Key(Down); Key(Enter); Thread.Sleep(300); Key(Escape); Key(Escape); return Clip().StartsWith("10.77.0."); }, 40);
            Pick('>'); Shot("connected"); Key(Escape); Key(Escape);
        });
        Check("off and on again", () => { Pick('>', 'o'); Node("rests"); Thread.Sleep(2500); Pick('>'); Shot("rests"); Key((byte)'O'); Node("back"); Thread.Sleep(2500); });
        Check("settings", () => { Pick('>', 'n'); Node("names"); Pick('>', 'i'); Until("the question", () => Shows("Vein", "Send all internet traffic")); Key(Tab); Key(Enter); Node("all"); });
        Check("leaving", () => { Pick('>', 'l'); Until("the question", () => Shows("Vein", "Leave home?")); Key(Tab); Key(Enter); Node("gone"); });
        Check("the node goes away", () => { Node("stop"); Again().WaitForExit(20000); Until("it notices", () => Shows(title, "Vein is not running.")); Shot("stopped"); });
    }

    /// <summary>Only for people to look at, in other colours or sizes.</summary>
    static void Looks() {
        Clip(Invite);
        State(View("on", "Connected", "", Home));
        Start();
        Until("the window", () => Titled("Join a network") != IntPtr.Zero);
        File.WriteAllText(At("fail"), "this invite is for another version of Vein: update Vein on this machine");
        Key(Enter);
        Until("the reason", () => Shows("Join a network", "This invite is for"));
        Shot("join"); Key(Escape);
        State(View("on", "Connected", "", Home, Work)); Thread.Sleep(800);
        Pick('>'); Shot("menu"); Key(Escape); Key(Escape);
        State(View("offline", "Not connected", "This machine has no way to find others yet.")); Thread.Sleep(800);
        OpenMenu(); Shot("offline"); Key(Escape);
        Pick('q'); Ends("it ends");
        done++;
    }

    [STAThread]
    static int Main(string[] args) {
        dir = args[1];
        Console.SetOut(new StreamWriter(At("out")) { AutoFlush = true });
        int code = 1;
        try {
            if (args[0] == "use") Use(); else if (args[0] == "trouble") Trouble(); else if (args[0] == "real") Real(); else Looks();
            Console.WriteLine(args[0] + ": " + done + " passed");
            code = 0;
        } catch (Exception e) { Console.WriteLine("fail  " + e); }
        try { if (app != null && !app.HasExited) app.Kill(); } catch (InvalidOperationException) { }
        File.WriteAllText(At("code"), code.ToString());
        return code;
    }
}
