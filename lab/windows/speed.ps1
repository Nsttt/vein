#Requires -RunAsAdministrator
<#
How fast Vein is on this Windows, against a member that runs `python3 lab/speed/load.py serve`:
  powershell -ExecutionPolicy Bypass -File speed.ps1 -Tunnel 10.9.0.1 -Bare 192.0.2.7
Tunnel is the address of that member in the network, and Bare the one it has without Vein. Both take turns, so a busy moment hits both.
First TCP with 1 and with 16 connections: when packets are lost on the way, one connection gets slow, whoever loses them. Then UDP at a set rate, which says how much arrives.
Processor time is that of vein.exe alone. What Windows and the adapter's driver do outside of it is not in there.
#>
param([Parameter(Mandatory)][string]$Tunnel, [Parameter(Mandatory)][string]$Bare, [int]$Seconds = 3, [int]$Rounds = 3, [int]$Port = 7001)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Diagnostics; using System.Net.Sockets; using System.Threading;
public class Run {
    public double Mbit, Ping, Cpu;
    static Socket Open(string to, int port, char want) {
        var s = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
        s.NoDelay = true; s.ReceiveTimeout = 10000; s.SendTimeout = 10000; s.Connect(to, port); s.Send(new byte[] { (byte)want }); return s;
    }
    static long Came(string to, int port, byte id) {
        var b = new byte[8]; using (var s = Open(to, port, 'U')) { s.Send(new byte[] { id }); int n = 0; while (n < 8) n += s.Receive(b, n, 8 - n, SocketFlags.None); } return BitConverter.ToInt64(b, 0);
    }
    // Sends packets of 1200 bytes, 45 at a time, and gives the percentage that got lost.
    public static double Lost(string to, int port, byte id, int mbit, int seconds, out double cpu) {
        var b = new byte[1200]; b[0] = id; long sent = 0, before = Came(to, port, id); double gap = 45 * 9600 / (mbit * 1e6), used = Used();
        using (var u = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp)) {
            u.SendBufferSize = 8 << 20; u.Connect(to, port); var w = Stopwatch.StartNew();
            for (double next = 0; next < seconds; next += gap) { while (w.Elapsed.TotalSeconds < next) { } for (int i = 0; i < 45; i++, sent++) u.Send(b); }
            if (w.Elapsed.TotalSeconds > seconds * 1.05) throw new Exception("this machine cannot send that fast");
        }
        cpu = (Used() - used) / (sent * 1200 / 1e9); Thread.Sleep(500);
        return 100.0 - 100.0 * (Came(to, port, id) - before) / sent;
    }
    static double Used() { double t = 0; foreach (var p in Process.GetProcessesByName("vein")) t += p.TotalProcessorTime.TotalSeconds; return t; }
    // The middle of the round trips of one byte, in ms, from when it is connected until `stop` says so, and at least one.
    static double Echo(string to, int port, Func<double, bool> stop) {
        var times = new List<double>(); var b = new byte[1];
        using (var s = Open(to, port, 'E')) for (var all = Stopwatch.StartNew(); times.Count == 0 || !stop(all.Elapsed.TotalSeconds);) {
            var w = Stopwatch.StartNew(); s.Send(b); if (s.Receive(b) != 1) throw new Exception("the other end hung up");
            times.Add(w.Elapsed.TotalMilliseconds); Thread.Sleep(5);
        }
        times.Sort(); return times[times.Count / 2];
    }
    public static double Idle(string to, int port) { return Echo(to, port, t => t > 1); }
    // One connection: how many bytes got through. When it returns, the other end has them all.
    static long Load(string to, int port, bool send, int seconds) {
        var room = new byte[1 << 18]; long count = 0;
        using (var s = Open(to, port, send ? 'T' : 'G')) {
            var w = Stopwatch.StartNew();
            while (w.Elapsed.TotalSeconds < seconds) { int k = send ? s.Send(room) : s.Receive(room); if (k == 0) throw new Exception("the other end hung up"); count += k; }
            if (!send) return count;
            s.Shutdown(SocketShutdown.Send); int n = 0; while (n < 16) { int k = s.Receive(room, n, 16 - n, SocketFlags.None); if (k == 0) throw new Exception("no count"); n += k; }
            return (long)BitConverter.ToUInt64(room, 0);
        }
    }
    public static Run Go(string to, int port, bool send, int seconds, int connections) {
        var r = new Run(); var over = false; var all = new List<Thread>(); long bytes = 0; Exception bad = null; var gate = new object();
        var ping = new Thread(() => { try { Thread.Sleep(300); r.Ping = Echo(to, port, t => over); } catch (Exception e) { bad = e; } });
        var used = Used(); ping.Start();
        for (int i = 0; i < connections; i++) all.Add(new Thread(() => {
            try { long n = Load(to, port, send, seconds); lock (gate) bytes += n; } catch (Exception e) { bad = e; }
        }));
        // All bytes over all of the time. Each connection's own speed added up gives more than the card can carry, since they do not end together.
        var w = Stopwatch.StartNew(); foreach (var t in all) t.Start(); foreach (var t in all) t.Join();
        r.Mbit = bytes * 8 / 1e6 / w.Elapsed.TotalSeconds; r.Cpu = (Used() - used) / (bytes / 1e9); over = true; ping.Join();
        if (bad != null) throw bad;
        return r;
    }
}
'@
function Middle($list) { $s = @($list | Sort-Object); $s[[int][Math]::Floor($s.Count / 2)] }
$all = foreach ($i in 1..$Rounds) { foreach ($way in 'without', 'vein') { foreach ($many in 1, 16) { foreach ($send in $true, $false) {
    $to = if ($way -eq 'vein') { $Tunnel } else { $Bare }
    # What is still on its way from the last one should not count.
    Start-Sleep -Milliseconds 500; $idle = [Run]::Idle($to, $Port); $r = [Run]::Go($to, $Port, $send, $Seconds, $many)
    [pscustomobject]@{ Way = $way; Many = $many; Send = $send; Mbit = $r.Mbit; Ping = $r.Ping; Idle = $idle; Cpu = $r.Cpu }
} } } }
foreach ($way in 'without', 'vein') { foreach ($many in 1, 16) { foreach ($send in $true, $false) {
    $x = @($all | Where-Object { $_.Way -eq $way -and $_.Many -eq $many -and $_.Send -eq $send }); $m = $x.Mbit | Measure-Object -Minimum -Maximum
    '{0,-8} {1,-3} {2,2} connections {3,6:N0} Mbit/s ({4:N0} to {5:N0})   round trip {6:N2} ms, under load {7:N2} ms   processor {8}' -f $way, $(if ($send) { 'out' } else { 'in' }), $many,
        (Middle $x.Mbit), $m.Minimum, $m.Maximum, (Middle $x.Idle), (Middle $x.Ping), $(if ($way -eq 'vein') { '{0:N1} s per GB' -f (Middle $x.Cpu) } else { '-' })
} } }
$id = [byte]0
foreach ($rate in 200, 400, 600, 800) {
    $id++; $cpu = 0.0
    $x = foreach ($i in 1..3) { [pscustomobject]@{ Lost = [Run]::Lost($Tunnel, $Port, $id, $rate, 1, [ref]$cpu); Cpu = $cpu } }
    'UDP out through vein at {0} Mbit/s: {1:N2}% lost   processor {2:N1} s per GB' -f $rate, (Middle $x.Lost), (Middle $x.Cpu)
}
'memory of vein.exe: {0:N1} MB' -f ((Get-Process vein | Measure-Object WorkingSet64 -Sum).Sum / 1MB)
