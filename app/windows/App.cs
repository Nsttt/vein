// The icon of Vein in the tray. https://vein.nstlopez.com/docs/machine/app/ says what it does, and that is the same on every system.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("Vein")]
[assembly: AssemblyProduct("Vein")]
[assembly: AssemblyDescription("Vein in the tray")]
// It runs with every 4.x that Windows 10 and 11 have. Where there is 4.8, this turns on what that does for screen readers.
[assembly: TargetFramework(".NETFramework,Version=v4.8")]

static class Program {
    [STAThread]
    static void Main(string[] args) {
        bool atLogin = Array.IndexOf(args, "--at-login") >= 0, first;
        EventWaitHandle show;
        // It exists as long as a copy runs in this session, and setting it brings up the window of that one.
        try { show = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\VeinApp", out first); } catch (UnauthorizedAccessException) { return; }
        using (show) {
            if (!first) {
                // -1: whoever wants to come to the front now may, and that is the other copy.
                if (!atLogin) { Win32.AllowSetForegroundWindow(-1); show.Set(); }
                return;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (new Tray(show, atLogin)) Application.Run();
        }
    }
}

/// <summary>The icon, and everything that its menu does. It is a window that is never seen, since Windows wants one to talk to.</summary>
sealed class Tray : Form, IDeeds {
    const string Settings = @"HKEY_CURRENT_USER\Software\Vein", Suggested = "http://localhost:9798";
    const int Called = Win32.WM_APP + 1;

    readonly int restarted = Win32.RegisterWindowMessageW("TaskbarCreated");
    readonly Dictionary<Look, Icon> icons = new Dictionary<Look, Icon>();
    readonly Watch watch;
    readonly RegisteredWaitHandle again;
    View view;
    Icon shown;
    Look look;
    int size;
    bool added, open, quiet;
    Ask join, page;
    /// <summary>What the user just joined, to say how it goes.</summary>
    string joined;

    public Tray(EventWaitHandle show, bool atLogin) {
        Text = "Vein";
        quiet = atLogin;
        CreateHandle();
        again = ThreadPool.RegisterWaitForSingleObject(show, (s, late) => Later(Join), null, Timeout.Infinite, false);
        watch = new Watch(v => Later(() => Hear(v)));
        if (!atLogin) Join();
    }

    void Later(Action a) { try { BeginInvoke(a); } catch (InvalidOperationException) { } }

    void Hear(View v) {
        // Somebody else at this machine, who was not allowed. The app is none of their business. While the node still starts,
        // nobody can tell yet.
        if (quiet && v.State == "denied") { Quit(); return; }
        if (v.State != "off") quiet = false;
        view = v;
        Draw();
        if (join != null) join.Status = Words.Sentence(v);
        var n = joined == null ? null : v.Networks.Find(x => x.Id == joined);
        if (n != null) { joined = null; Announce(Words.Title(n) + ": " + n.Line, n.Help.Length > 0 ? n.Help : "This machine is now on the network."); }
    }

    // ---- The icon ----

    Win32.NotifyIcon Notify(int flags) {
        return new Win32.NotifyIcon { Size = Marshal.SizeOf(typeof(Win32.NotifyIcon)), Window = Handle, Id = 1, Flags = flags, Message = Called, Icon = shown == null ? IntPtr.Zero : shown.Handle, Tip = view == null ? "Vein" : Words.Tip(view), Info = "", InfoTitle = "" };
    }

    /// <summary>Shows how things are. The first time, and after the taskbar was away, this adds the icon.</summary>
    void Draw() {
        if (view == null) return;
        int now = Win32.TraySize();
        if (shown == null || now != size || look != Words.LookOf(view)) {
            var old = shown;
            size = now;
            look = Words.LookOf(view);
            using (var s = GetType().Assembly.GetManifestResourceStream(look.ToString().ToLowerInvariant() + ".ico")) shown = new Icon(s, size, size);
            if (old != null) BeginInvoke((Action)old.Dispose);
        }
        // Message, icon, tip, and show the tip although we take the newer messages.
        var n = Notify(1 | 2 | 4 | 0x80);
        if (added && Win32.Shell_NotifyIconW(Win32.NIM_MODIFY, ref n)) return;
        // Windows 11 keeps the first tip as the name of the icon for good, in its settings and for screen readers. So how things are
        // comes after it. Right after login there may be no taskbar yet. The next line of "vein watch" tries again.
        n.Tip = "Vein";
        added = Win32.Shell_NotifyIconW(Win32.NIM_ADD, ref n);
        if (!added) return;
        n.Version = 4;
        Win32.Shell_NotifyIconW(Win32.NIM_SETVERSION, ref n);
        n = Notify(4 | 0x80);
        Win32.Shell_NotifyIconW(Win32.NIM_MODIFY, ref n);
    }

    void Announce(string title, string text) {
        // NIF_INFO, as an information that is not worth breaking a presentation.
        var n = Notify(0x10);
        n.InfoTitle = Words.Short(Words.Seen(title), 63);
        n.Info = Words.Short(Words.Seen(text), 255);
        n.InfoFlags = 1 | 0x80;
        Win32.Shell_NotifyIconW(Win32.NIM_MODIFY, ref n);
    }

    protected override void WndProc(ref Message m) {
        if (m.Msg == Called) {
            int what = (int)(m.LParam.ToInt64() & 0xffff), at = (int)m.WParam.ToInt64();
            if (what == Win32.WM_CONTEXTMENU || what == Win32.NIN_SELECT || what == Win32.NIN_KEYSELECT) OpenMenu((short)at, (short)(at >> 16));
            return;
        }
        // The installer asks this way before it ends the app the hard way, which would leave a dead icon.
        if (m.Msg == Win32.WM_CLOSE) { Quit(); return; }
        if (m.Msg == restarted && restarted != 0) { added = false; Draw(); }
        base.WndProc(ref m);
    }

    void OpenMenu(int x, int y) {
        if (open || view == null) return;
        open = true;
        Entry picked;
        try { picked = Win32.Pick(Words.Menu(view, Page.Length > 0, this), Handle, x, y); } finally { open = false; }
        if (picked != null) { picked.Do(); return; }
        // Back to where the keyboard was.
        var n = Notify(0);
        Win32.Shell_NotifyIconW(Win32.NIM_SETFOCUS, ref n);
    }

    // ---- What the menu does ----

    public void Join() {
        if (join == null) {
            join = new Ask("Join a network", "&Invite or network ID:", "The network gives this machine an IP address. If the network is private, whoever runs it has to approve this machine first.", "&Join", 5, TryJoin);
            if (view != null) join.Status = Words.Sentence(view);
            join.Value = Copied();
            join.FormClosed += (s, e) => join = null;
        }
        join.Raise();
    }

    async Task<string> TryJoin(string text, CancellationToken cancel) {
        if (text.Trim().Length == 0) return "Paste an invite first. You get it from whoever runs the network.";
        var o = await Vein.Run(cancel, "join", Words.Invite(text));
        if (!o.Good) return Words.Seen(o.Text);
        // "joined ID on INTERFACE"
        var said = o.Text.Split(' ');
        joined = said.Length > 1 ? said[1] : null;
        return null;
    }

    /// <summary>The invite in the clipboard, if there is one.</summary>
    static string Copied() {
        try { var text = Clipboard.GetText().Trim(); return Regex.IsMatch(text, "^vein[12](-secret)?/", RegexOptions.IgnoreCase) ? text : ""; } catch (ExternalException) { return ""; }
    }

    public void Copy(string text) {
        try { Clipboard.SetText(text); } catch (ExternalException) { Complain("Another program is using the clipboard. Try again."); }
    }

    public async void Set(Network n, string setting, bool on) {
        if (on && Words.Question(n, setting) is string question && !Sure(question)) return;
        await Do("set", n.Id, setting + (on ? "=1" : "=0"));
    }

    public async void LeaveNetwork(Network n) { if (Sure(Words.LeaveQuestion(n))) await Do("leave", n.Id); }

    /// <summary>Wakes a machine, and says what came of it either way: nothing on the screen would show that otherwise.</summary>
    public async void Wake(string machine) {
        var o = await Vein.Run(CancellationToken.None, "wake", machine);
        if (o.Good) Announce(Words.Short(machine, 40) + " should wake up now", o.Text.Trim()); else Complain(Words.Seen(o.Text));
    }

    async Task Do(params string[] args) {
        var o = await Vein.Run(CancellationToken.None, args);
        if (!o.Good) Complain(Words.Seen(o.Text));
    }

    static string Page {
        get { return Registry.GetValue(Settings, "Page", "") as string ?? ""; }
        set { Registry.SetValue(Settings, "Page", value); }
    }

    public void OpenPage() {
        // Looked at again, since anything can be in the registry.
        var to = Words.Page(Page);
        if (to == null) { ChangePage(); return; }
        try { using (Process.Start(new ProcessStartInfo(to) { UseShellExecute = true })) { } } catch (System.ComponentModel.Win32Exception e) { Complain("Cannot open " + to + ": " + e.Message); }
    }

    public void ChangePage() {
        if (page == null) {
            page = new Ask("The console", "&Console address:", "The console is the web page where you manage your networks. Enter its address as you would in a browser.", "&Open", 1, (text, cancel) => {
                var to = Words.Page(text);
                if (to == null) return Task.FromResult("This is not a web address. It has to start with http:// or https://.");
                Page = to;
                Later(OpenPage);
                return Task.FromResult<string>(null);
            });
            page.Value = Page.Length > 0 ? Page : Suggested;
            page.FormClosed += (s, e) => page = null;
        }
        page.Raise();
    }

    public void Quit() {
        if (added) { var n = Notify(0); Win32.Shell_NotifyIconW(Win32.NIM_DELETE, ref n); added = false; }
        again.Unregister(null);
        watch.Dispose();
        Application.Exit();
    }

    /// <summary>Asks before something that is hard to take back. Enter alone does not do it.</summary>
    bool Sure(string question) {
        Win32.SetForegroundWindow(Handle);
        return MessageBox.Show(this, question, "Vein", MessageBoxButtons.OKCancel, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) == DialogResult.OK;
    }

    void Complain(string why) {
        Win32.SetForegroundWindow(Handle);
        MessageBox.Show(this, why, "Vein", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }
}
