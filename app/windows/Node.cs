// What the app knows about Vein: it runs vein.exe, and reads what that prints. It never talks to the node itself.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

/// <summary>One line of "vein watch". Fields that a later vein adds are left out.</summary>
[DataContract]
sealed class View {
    [DataMember(Name = "state")] public string State;
    [DataMember(Name = "line")] public string Line;
    [DataMember(Name = "help")] public string Help;
    [DataMember(Name = "address")] public string Address;
    [DataMember(Name = "problems")] public List<string> Problems;
    [DataMember(Name = "slow")] public List<Slow> Slow;
    [DataMember(Name = "networks")] public List<Network> Networks;
    /// <summary>The names of machines that "vein wake" can wake.</summary>
    [DataMember(Name = "machines")] public List<string> Machines;

    /// <summary>Fields that are missing are empty and not null.</summary>
    [OnDeserialized] void Fill(StreamingContext _) {
        State = State ?? ""; Line = Line ?? ""; Help = Help ?? ""; Address = Address ?? "";
        Problems = Problems ?? new List<string>(); Slow = Slow ?? new List<Slow>(); Networks = Networks ?? new List<Network>(); Machines = Machines ?? new List<string>();
    }

    public static View Read(string json) {
        using (var s = new MemoryStream(Encoding.UTF8.GetBytes(json))) return (View)new DataContractJsonSerializer(typeof(View)).ReadObject(s);
    }

    /// <summary>For when vein says nothing, which is the only time that the words are ours.</summary>
    public static View Off(string line, string help) {
        var v = new View { State = "off", Line = line, Help = help };
        v.Fill(default(StreamingContext));
        return v;
    }
}

/// <summary>A member that is reached through a heart, and why.</summary>
[DataContract]
sealed class Slow {
    [DataMember(Name = "line")] public string Line;
    [DataMember(Name = "help")] public string Help;

    [OnDeserialized] void Fill(StreamingContext _) { Line = Line ?? ""; Help = Help ?? ""; }
}

[DataContract]
sealed class Network {
    [DataMember(Name = "id")] public string Id;
    [DataMember(Name = "name")] public string Name;
    [DataMember(Name = "state")] public string State;
    [DataMember(Name = "line")] public string Line;
    [DataMember(Name = "help")] public string Help;
    [DataMember(Name = "addresses")] public List<string> Addresses;
    [DataMember(Name = "allowManaged")] public bool AllowManaged;
    [DataMember(Name = "allowGlobal")] public bool AllowGlobal;
    [DataMember(Name = "allowDefault")] public bool AllowDefault;
    [DataMember(Name = "allowDNS")] public bool AllowDns;
    [DataMember(Name = "preferForGames")] public bool ForGames;
    /// <summary>Whether the user has it on here, or null from a vein that cannot turn a network off.</summary>
    [DataMember(Name = "on")] public bool? On;

    [OnDeserialized] void Fill(StreamingContext _) {
        Id = Id ?? ""; Name = Name ?? Id; State = State ?? ""; Line = Line ?? ""; Help = Help ?? ""; Addresses = Addresses ?? new List<string>();
    }
}

/// <summary>How a command of vein ended: what it printed, or why it failed as a sentence.</summary>
sealed class Outcome {
    public bool Good;
    public string Text;
}

static class Vein {
    /// <summary>The installed program and no other, so that nobody can put one in front of it. VEIN names one for tests.</summary>
    public static readonly string Program = Named() ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Vein\vein.exe");

    static string Named() {
        var name = Environment.GetEnvironmentVariable("VEIN");
        return string.IsNullOrEmpty(name) ? null : name;
    }

    /// <summary>Runs one command. It never throws. Whoever cancels it ends the program.</summary>
    public static Task<Outcome> Run(CancellationToken cancel, params string[] args) {
        return Task.Run(() => {
            try {
                using (var p = Start(args)) {
                    // Both at once: a program that fills one pipe while we wait for the other would never end.
                    var said = p.StandardOutput.ReadToEndAsync();
                    var why = p.StandardError.ReadToEndAsync();
                    using (cancel.Register(() => End(p))) {
                        if (!p.WaitForExit(60000)) { End(p); return Failed("Vein took too long to answer."); }
                    }
                    if (cancel.IsCancellationRequested) return Failed("");
                    return p.ExitCode == 0 ? new Outcome { Good = true, Text = said.Result } : Failed(Reason(why.Result));
                }
            } catch (Exception e) when (e is System.ComponentModel.Win32Exception || e is IOException || e is InvalidOperationException) { return Failed(Missing(e)); }
        });
    }

    static Outcome Failed(string why) { return new Outcome { Text = why }; }

    static string Missing(Exception e) { return "Cannot run " + Program + ": " + e.Message; }

    /// <summary>"vein: MESSAGE" as a sentence.</summary>
    public static string Reason(string error) {
        var text = error.Trim();
        if (text.StartsWith("vein: ", StringComparison.Ordinal)) text = text.Substring(6);
        if (text.Length == 0) return "Vein did not say what went wrong.";
        return char.ToUpperInvariant(text[0]) + text.Substring(1);
    }

    public static Process Start(params string[] args) {
        return Process.Start(new ProcessStartInfo(Program, Line(args)) {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8, WorkingDirectory = Environment.SystemDirectory,
        });
    }

    public static void End(Process p) {
        try { p.Kill(); } catch (Exception e) when (e is InvalidOperationException || e is System.ComponentModel.Win32Exception) { }
    }

    /// <summary>
    /// The arguments as one line, which is all that Windows has. Programs take it apart by the rules of CommandLineToArgvW: backslashes
    /// count only before a quote, where each has to be there twice.
    /// </summary>
    public static string Line(params string[] args) {
        var line = new StringBuilder();
        foreach (var a in args) {
            if (line.Length > 0) line.Append(' ');
            line.Append('"');
            int slashes = 0;
            foreach (var c in a) {
                if (c == '\\') { slashes++; continue; }
                line.Append('\\', c == '"' ? 2 * slashes + 1 : slashes).Append(c);
                slashes = 0;
            }
            line.Append('\\', 2 * slashes).Append('"');
        }
        return line.ToString();
    }
}

/// <summary>Follows "vein watch" for as long as the app runs, and starts it again when it ends.</summary>
sealed class Watch : IDisposable {
    /// <summary>It says something at least every 15 seconds, so after this it hangs.</summary>
    const int Quiet = 40000, Pause = 3000;

    readonly Action<View> tell;
    readonly ManualResetEvent done = new ManualResetEvent(false);
    volatile Process now;

    /// <summary>Calls "tell" on a thread of its own, for each line and when vein does not run.</summary>
    public Watch(Action<View> tell) {
        this.tell = tell;
        new Thread(Follow) { IsBackground = true, Name = "vein watch" }.Start();
    }

    void Follow() {
        do {
            try {
                using (var p = Vein.Start("watch"))
                using (var alarm = new Timer(_ => Vein.End(p), null, Quiet, Timeout.Infinite)) {
                    now = p;
                    if (done.WaitOne(0)) Vein.End(p);
                    p.ErrorDataReceived += (s, e) => { };
                    p.BeginErrorReadLine();
                    for (string line; (line = p.StandardOutput.ReadLine()) != null;) {
                        alarm.Change(Quiet, Timeout.Infinite);
                        try { tell(View.Read(line)); } catch (SerializationException) { tell(View.Off("Vein gave an answer that cannot be read", "If Vein was just updated, restart the machine.")); }
                    }
                    Vein.End(p);
                }
                if (!done.WaitOne(0)) tell(View.Off("Vein does not answer", "This app tries again every few seconds. If that does not help, restart the machine."));
            } catch (Exception e) when (e is System.ComponentModel.Win32Exception || e is IOException || e is InvalidOperationException) {
                tell(View.Off("Vein is not installed", Vein.Program + " is missing. Install Vein again."));
            }
        } while (!done.WaitOne(Pause));
    }

    public void Dispose() {
        done.Set();
        var p = now;
        if (p != null) Vein.End(p);
    }
}
