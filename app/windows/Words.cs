// What the menu says. This has no windows in it, so that a test can read all of it.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

/// <summary>One entry of a menu. One that does nothing and has no menu of its own is there to be read.</summary>
sealed class Entry {
    public string Text;
    public bool Ticked;
    public Action Do;
    public List<Entry> Inside;

    public static readonly Entry Line = new Entry();
}

/// <summary>How the icon looks.</summary>
enum Look { Off, On, Wait }

/// <summary>What the entries of the menu do.</summary>
interface IDeeds {
    void Join();
    void Copy(string text);
    void OpenPage();
    void ChangePage();
    void Set(Network n, string setting, bool on);
    void LeaveNetwork(Network n);
    void Wake(string machine);
    void Quit();
}

static class Words {
    const int Wide = 64;

    public static Look LookOf(View v) {
        if (v.State != "on") return Look.Off;
        return v.Problems.Count > 0 || v.Networks.Any(n => n.State != "ok" && n.State != "off") ? Look.Wait : Look.On;
    }

    /// <summary>For the tooltip, which screen readers take as the name of the icon. Only words of vein, and no names of others.</summary>
    public static string Tip(View v) {
        var odd = v.Networks.FirstOrDefault(n => n.State != "ok" && n.State != "off");
        // Some of the lines have the name in them.
        var tip = (v.Line.StartsWith("Vein ", StringComparison.Ordinal) ? "" : "Vein: ") + v.Line + (v.State == "on" && odd != null ? "\n" + odd.Line : v.State == "on" && v.Problems.Count > 0 ? "\nThere is a problem" : "");
        return Short(tip, 127);
    }

    public static string Sentence(View v) { return Seen(v.Line + ". " + v.Help).Trim(); }

    public static List<Entry> Menu(View v, bool hasPage, IDeeds d) {
        var menu = new List<Entry> { new Entry { Text = Label(v.Line) } };
        Say(menu, v.Help);
        foreach (var p in v.Problems) Say(menu, p);
        menu.Add(Entry.Line);
        foreach (var n in v.Networks) menu.Add(new Entry { Text = Label(Title(n)) + ": " + Label(n.Line) + (n.State == "ok" && n.Addresses.Count > 0 ? " (" + Label(n.Addresses[0]) + ")" : ""), Inside = Inside(n, d) });
        if (v.Networks.Count > 0) menu.Add(Entry.Line);
        foreach (var s in v.Slow) {
            var why = new List<Entry>();
            Say(why, s.Help);
            menu.Add(new Entry { Text = Short(Label(s.Line), 80), Inside = why.Count > 0 ? why : null });
        }
        if (v.Slow.Count > 0) menu.Add(Entry.Line);
        if (v.Machines.Count > 0) menu.Add(new Entry { Text = "&Wake a machine", Inside = v.Machines.Select(m => new Entry { Text = Label(m), Do = () => d.Wake(m) }).ToList() });
        menu.Add(new Entry { Text = "&Join a network…", Do = d.Join });
        if (v.Address.Length > 0) menu.Add(new Entry { Text = "&Copy this machine's address", Do = () => d.Copy(v.Address) });
        menu.Add(new Entry { Text = "&Open the console" + (hasPage ? "" : "…"), Do = d.OpenPage });
        if (hasPage) menu.Add(new Entry { Text = "C&hange the console address…", Do = d.ChangePage });
        menu.Add(Entry.Line);
        menu.Add(new Entry { Text = "&Quit", Do = d.Quit });
        return menu;
    }

    static List<Entry> Inside(Network n, IDeeds d) {
        var menu = new List<Entry> { new Entry { Text = Label(n.Line) } };
        Say(menu, n.Help);
        if (n.On is bool now) { menu.Add(Entry.Line); menu.Add(new Entry { Text = "&On", Ticked = now, Do = () => d.Set(n, "on", !now) }); }
        if (n.Addresses.Count > 0) menu.Add(Entry.Line);
        foreach (var a in n.Addresses) menu.Add(new Entry { Text = "Copy " + Label(a), Do = () => d.Copy(a) });
        menu.Add(Entry.Line);
        Action<string, string, bool> setting = (text, name, on) => menu.Add(new Entry { Text = text, Ticked = on, Do = () => d.Set(n, name, !on) });
        setting("Assign an &address and private routes", "allowManaged", n.AllowManaged);
        setting("Use &public IP ranges", "allowGlobal", n.AllowGlobal);
        setting("Send all &internet traffic through the network", "allowDefault", n.AllowDefault);
        setting("Use the network's D&NS names", "allowDNS", n.AllowDns);
        setting("Prefer this network for &games", "preferForGames", n.ForGames);
        menu.Add(Entry.Line);
        menu.Add(new Entry { Text = "&Leave…", Do = () => d.LeaveNetwork(n) });
        return menu;
    }

    /// <summary>What turning a setting on means, or null if it needs no question.</summary>
    public static string Question(Network n, string setting) {
        const string all = "\n\nThis applies to everybody who uses this machine.";
        if (setting == "allowDefault") return "Send all internet traffic of this machine through " + Title(n) + "?\n\nThe machine at the other end can then see where your traffic goes." + all;
        if (setting == "allowGlobal") return "Let " + Title(n) + " use public IP ranges?\n\nWhoever runs the network can then pick public addresses, and your traffic to them goes through the network." + all;
        return null;
    }

    public static string LeaveQuestion(Network n) { return "Leave " + Title(n) + "?\n\nThis machine is then no longer on the network, for everybody who uses it. To come back, join again with an invite or the network ID: " + Seen(n.Id); }

    /// <summary>The name of a network, which somebody else picked, on one line and not too long.</summary>
    public static string Title(Network n) { return Short(Seen(n.Name), 40); }

    /// <summary>A long text as entries to read. A menu does not break lines itself.</summary>
    static void Say(List<Entry> menu, string text) {
        var line = "";
        foreach (var word in Seen(text).Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) {
            if (line.Length > 0 && line.Length + 1 + word.Length > Wide) { menu.Add(new Entry { Text = Label(line) }); line = ""; }
            line += (line.Length > 0 ? " " : "") + word;
        }
        if (line.Length > 0) menu.Add(new Entry { Text = Label(line) });
    }

    /// <summary>For an entry of a menu, where an "&amp;" would underline the next letter and a tab start a column.</summary>
    static string Label(string text) { return Short(Seen(text), 200).Replace("&", "&&"); }

    /// <summary>Without what cannot be seen, such as the marks that turn the direction of a text around.</summary>
    public static string Seen(string text) {
        var seen = new StringBuilder();
        foreach (var c in text) {
            var kind = char.GetUnicodeCategory(c);
            if (kind == UnicodeCategory.Control || kind == UnicodeCategory.LineSeparator || kind == UnicodeCategory.ParagraphSeparator) seen.Append(' ');
            else if (kind != UnicodeCategory.Format) seen.Append(c);
        }
        return seen.ToString();
    }

    public static string Short(string text, int most) {
        if (text.Length <= most) return text;
        int end = most - 1;
        // Not through the middle of a character that takes two.
        if (char.IsHighSurrogate(text[end - 1])) end--;
        return text.Substring(0, end) + "…";
    }

    /// <summary>The address of a page as the browser should get it, or null if it is none that we open.</summary>
    public static string Page(string text) {
        Uri u;
        if (!Uri.TryCreate(text.Trim(), UriKind.Absolute, out u) || (u.Scheme != "http" && u.Scheme != "https") || u.Host.Length == 0) return null;
        return u.AbsoluteUri;
    }

    /// <summary>What to give to "vein join". A space keeps text that starts with "-" from being an option.</summary>
    public static string Invite(string text) {
        text = text.Trim();
        return text.StartsWith("-", StringComparison.Ordinal) ? " " + text : text;
    }
}
