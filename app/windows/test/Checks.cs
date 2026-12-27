// The checks that need no window: the words of the menu, reading what vein says, and how arguments are written down.
// "checks.exe echo ARGS" prints its arguments, for the check that they arrive as they were.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.Serialization;
using System.Threading;

static class Checks {
    sealed class Deeds : IDeeds {
        public readonly List<string> Done = new List<string>();
        public void Join() { Done.Add("join"); }
        public void Copy(string text) { Done.Add("copy " + text); }
        public void OpenPage() { Done.Add("page"); }
        public void ChangePage() { Done.Add("change"); }
        public void Set(Network n, string setting, bool on) { Done.Add("set " + n.Id + " " + setting + " " + on); }
        public void LeaveNetwork(Network n) { Done.Add("leave " + n.Id); }
        public void Wake(string machine) { Done.Add("wake " + machine); }
        public void Quit() { Done.Add("quit"); }
    }

    const string One = "{\"id\":\"0123456789abcdefgh00\",\"name\":\"NAME\",\"state\":\"STATE\",\"line\":\"LINE\",\"help\":\"HELP\",\"addresses\":[\"10.77.0.2\",\"fd00::1\"],\"device\":\"vein0\",\"allowManaged\":true,\"allowGlobal\":false,\"allowDefault\":true,\"allowDNS\":false,\"on\":true,\"later\":{\"a\":[1]}}";
    static string Net(string name, string state, string line, string help) { return One.Replace("NAME", name).Replace("STATE", state).Replace("LINE", line).Replace("HELP", help); }
    static View On(params string[] networks) { return View.Read("{\"state\":\"on\",\"line\":\"Connected\",\"help\":\"\",\"address\":\"ab12\",\"problems\":[],\"new field\":7,\"networks\":[" + string.Join(",", networks) + "]}"); }

    static void Same(string what, object is_, object should) { if (!Equals(is_, should)) throw new Exception(what + "\n  is     " + is_ + "\n  should " + should); }
    static string Texts(List<Entry> menu) { return string.Join("\n", menu.Select(e => e == Entry.Line ? "-" : (e.Ticked ? "x " : "") + e.Text + (e.Do == null && e.Inside == null ? " ." : ""))); }

    static int Main(string[] args) {
        if (args.Length > 0 && args[0] == "echo") {
            var b = System.Text.Encoding.UTF8.GetBytes(string.Join("\u0001", args.Skip(1)).Replace("\r", "\u0002").Replace("\n", "\u0003"));
            using (var to = Console.OpenStandardOutput()) to.Write(b, 0, b.Length);
            return 0;
        }
        // Before anything asks where vein is: this program plays it.
        Environment.SetEnvironmentVariable("VEIN", System.Reflection.Assembly.GetExecutingAssembly().Location);
        int done = 0;
        Action<string, Action> check = (name, f) => { f(); done++; Console.WriteLine("ok  " + name); };
        try {
            check("the menu has everything in its order", () => {
                var d = new Deeds();
                var v = On(Net("home", "ok", "Connected", ""), Net("work", "wait", "Waiting for approval", "Whoever runs this network has to let this machine in. Its address is ab12."));
                Same("menu", Texts(Words.Menu(v, false, d)), "Connected .\n-\nhome: Connected (10.77.0.2)\nwork: Waiting for approval\n-\n&Join a network…\n&Copy the address of this machine\n&Open the page of your networks…\n-\n&Quit");
                var inside = Words.Menu(v, true, d)[3].Inside;
                Same("inside", Texts(inside), "Waiting for approval .\nWhoever runs this network has to let this machine in. Its .\naddress is ab12. .\n-\nx &On\n-\nCopy 10.77.0.2\nCopy fd00::1\n-\nx Set an &address and routes in private ranges\nAlso use ranges on the &public internet\nx Send all &internet traffic through the network\nLook up &names of the network\nPrefer this network for &games\n-\n&Leave…");
                foreach (var e in inside.Concat(Words.Menu(v, true, d))) if (e.Do != null) e.Do();
                Same("deeds", string.Join(";", d.Done), "set 0123456789abcdefgh00 on False;copy 10.77.0.2;copy fd00::1;set 0123456789abcdefgh00 allowManaged False;set 0123456789abcdefgh00 allowGlobal True;set 0123456789abcdefgh00 allowDefault False;set 0123456789abcdefgh00 allowDNS True;set 0123456789abcdefgh00 preferForGames True;leave 0123456789abcdefgh00;join;copy ab12;page;change;quit");
            });
            check("a network that is off, and one of a vein that cannot turn it off", () => {
                var d = new Deeds();
                const string settings = "x Set an &address and routes in private ranges\nAlso use ranges on the &public internet\nx Send all &internet traffic through the network\nLook up &names of the network\nPrefer this network for &games\n-\n&Leave…";
                var v = On(Net("home", "off", "Off", "Nothing is sent, and nobody on it sees this machine. It keeps its settings.").Replace("\"on\":true", "\"on\":false").Replace("\"10.77.0.2\",\"fd00::1\"", ""));
                var menu = Words.Menu(v, false, d);
                Same("menu", menu[2].Text, "home: Off");
                Same("inside", Texts(menu[2].Inside), "Off .\nNothing is sent, and nobody on it sees this machine. It keeps its .\nsettings. .\n-\n&On\n-\n" + settings);
                menu[2].Inside.Find(e => e.Text == "&On").Do();
                Same("deeds", string.Join(";", d.Done), "set 0123456789abcdefgh00 on True");
                // Whoever turned it off knows, so the icon asks for nothing.
                Same("look", Words.LookOf(v) + Words.Tip(v), "OnVein: Connected");
                var old = On(Net("home", "ok", "Connected", "").Replace("\"on\":true,", ""));
                Same("old", Texts(Words.Menu(old, false, d)[2].Inside), "Connected .\n-\nCopy 10.77.0.2\nCopy fd00::1\n-\n" + settings);
            });
            check("the name of a network is text and nothing else", () => {
                var bad = On(Net("a&b\\tc\\nd\\u202Ee {0} %s", "ok", "Connected", ""));
                Same("label", Words.Menu(bad, false, new Deeds())[2].Text, "a&&b c de {0} %s: Connected (10.77.0.2)");
                Same("title", Words.Title(bad.Networks[0]), "a&b c de {0} %s");
                var tall = On(Net(string.Concat(Enumerable.Repeat("\\ud83e\\ude78", 30)), "ok", "Connected", ""));
                Same("long", Words.Title(tall.Networks[0]), string.Concat(Enumerable.Repeat("\ud83e\ude78", 19)) + "…");
            });
            check("the icon and its tip", () => {
                Same("on", Words.LookOf(On(Net("home", "ok", "Connected", ""))), Look.On);
                Same("wait", Words.LookOf(On(Net("home", "ok", "Connected", ""), Net("x", "bad", "Refused", ""))), Look.Wait);
                Same("tip", Words.Tip(On(Net("home", "ok", "Connected", ""), Net("x", "bad", "Refused", ""))), "Vein: Connected\nRefused");
                foreach (var s in new[] { "new", "offline", "off", "denied", "something later" }) Same(s, Words.LookOf(View.Read("{\"state\":\"" + s + "\"}")), Look.Off);
                Same("once", Words.Tip(View.Read("{\"state\":\"off\",\"line\":\"Vein is not running\"}")), "Vein is not running");
                var trouble = On(); trouble.Problems.Add("The clock is wrong.");
                Same("problem", Words.LookOf(trouble) + Words.Tip(trouble), "WaitVein: Connected\nThere is a problem");
                Same("problem in menu", Words.Menu(trouble, false, new Deeds())[1].Text, "The clock is wrong.");
            });
            check("a member that is reached through a heart, and why", () => {
                var v = View.Read("{\"state\":\"on\",\"line\":\"Connected\",\"slow\":[{\"name\":\"R&D\",\"line\":\"R&D is reached through a heart\",\"help\":\"Both routers change ports: every place sees another one, so neither side knows where to send.\",\"later\":1},{\"line\":\"x\"}],\"networks\":[" + Net("home", "ok", "Connected", "") + "]}");
                var menu = Words.Menu(v, false, new Deeds());
                Same("menu", Texts(menu), "Connected .\n-\nhome: Connected (10.77.0.2)\n-\nR&&D is reached through a heart\nx .\n-\n&Join a network…\n&Open the page of your networks…\n-\n&Quit");
                Same("why", Texts(menu[4].Inside), "Both routers change ports: every place sees another one, so .\nneither side knows where to send. .");
                // Slower is not broken.
                Same("look", Words.LookOf(v), Look.On);
            });
            check("machines to wake, if there are any", () => {
                var d = new Deeds();
                var menu = Words.Menu(View.Read("{\"state\":\"on\",\"line\":\"Connected\",\"machines\":[\"desk\",\"a&b\"]}"), false, d);
                Same("menu", Texts(menu), "Connected .\n-\n&Wake a machine\n&Join a network…\n&Open the page of your networks…\n-\n&Quit");
                Same("names", Texts(menu[2].Inside), "desk\na&&b");
                foreach (var e in menu[2].Inside) e.Do();
                Same("deeds", string.Join(";", d.Done), "wake desk;wake a&b");
            });
            check("a line that is no answer", () => {
                foreach (var bad in new[] { "", "{", "hello" }) try { View.Read(bad); throw new Exception("took " + bad); } catch (SerializationException) { }
                var little = View.Read("{}");
                Same("little", Texts(Words.Menu(little, false, new Deeds())), " .\n-\n&Join a network…\n&Open the page of your networks…\n-\n&Quit");
            });
            check("questions come only before what is risky", () => {
                var n = On(Net("home", "ok", "Connected", "")).Networks[0];
                Same("asks", string.Join(",", new[] { "on", "allowManaged", "allowGlobal", "allowDefault", "allowDNS", "preferForGames" }.Where(s => Words.Question(n, s) != null)), "allowGlobal,allowDefault");
                foreach (var s in new[] { "allowGlobal", "allowDefault" }) if (!Words.Question(n, s).Contains("home") || !Words.Question(n, s).Contains("everybody")) throw new Exception(s);
            });
            check("only web pages open", () => {
                foreach (var bad in new[] { "", "localhost:9798", "file:///C:/Windows/System32/calc.exe", @"\\server\share", @"C:\Windows\System32\calc.exe", "javascript:alert(1)", "http://", "calc", "ms-settings:network" }) Same(bad, Words.Page(bad), null);
                Same("good", Words.Page(" http://localhost:9798 "), "http://localhost:9798/");
                Same("quotes", Words.Page("https://a.example/\" & calc"), "https://a.example/%22%20&%20calc");
            });
            check("a failure is a sentence", () => {
                Same("one", Vein.Reason("vein: this is not an invite\r\n"), "This is not an invite");
                Same("none", Vein.Reason(""), "Vein failed and did not say why.");
            });
            check("arguments arrive as they were", () => {
                var all = new[] { "echo", "", "two words", "a\"b", "\\", "end\\", "a\\\"b\\\\", "--dir", "%PATH%", "^&|<>", "é…\ud83e\ude78", "line\r\nbreak", "\t" };
                var o = Vein.Run(CancellationToken.None, all).Result;
                Same("args", o.Text, string.Join("\u0001", all.Skip(1)).Replace("\r", "\u0002").Replace("\n", "\u0003"));
                Same("invite", Words.Invite("  --help\n") + Words.Invite(" vein1/a "), " --helpvein1/a");
            });
            Console.WriteLine("checks: " + done + " passed");
            return 0;
        } catch (Exception e) { Console.WriteLine("fail  " + e); return 1; }
    }
}
