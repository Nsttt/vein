#!/usr/bin/env python3
"""queue.py ROUNDS SECS "KINDS" NAME=SPACE:PID ... : loads each version in turns through a slow link of alice's own.
KIND is as in queue.sh. Prints the middle one of the rounds: the ping in ms and its 95th percentile, packets and KB in the queue, the memory of the
socket, drops, Mbit/s, ns of the sender's processor for each byte, the same for the whole machine, and what TCP sent again."""
import json, os, re, statistics as st, subprocess as sp, sys, time
rounds, secs, kinds = int(sys.argv[1]), float(sys.argv[2]), sys.argv[3].split()
sides = [(a.split("=")[0], *a.split("=")[1].split(":")) for a in sys.argv[4:]]
def run(ns, *c): return sp.run(["ip","netns","exec",ns,*c],capture_output=True,text=True)
def shape(ns, kind):
    run(ns,"tc","qdisc","del","dev","eth0","root")
    rate, shaper, q = kind.split("/")
    if shaper == "none": return
    if shaper == "htb":
        run(ns,*"tc qdisc add dev eth0 root handle 1: htb default 1".split())
        run(ns,*f"tc class add dev eth0 parent 1: classid 1:1 htb rate {rate} burst 64k cburst 64k".split())
    else: run(ns,*f"tc qdisc add dev eth0 root handle 1: tbf rate {rate} burst 8k limit 10m".split())
    q = {"pfifo":"pfifo limit 1000"}.get(q, q.replace("_limit"," limit "))
    r = run(ns,*f"tc qdisc add dev eth0 parent 1:1 handle 2: {q}".split())
    if r.returncode: print(kind, r.stderr)
def used(pid): return sum(int(open(f"/proc/{pid}/task/{t}/schedstat").read().split()[0]) for t in os.listdir(f"/proc/{pid}/task"))
def busy(): return sum(int(x) for i,x in enumerate(open("/proc/stat").readline().split()[1:9]) if i not in (3,4))/100
def look(ns):
    qs = json.loads(run(ns,"tc","-s","-j","qdisc","show","dev","eth0").stdout or "[]")
    leaf = [q for q in qs if q.get("handle") == "2:"]
    mem = [int(x) for x in re.findall(r"skmem:\([^)]*,t(\d+)", run(ns,"ss","-Huanm").stdout)]
    return (leaf[0]["qlen"], leaf[0]["backlog"], leaf[0]["drops"]) if leaf else (0,0,0), max(mem or [0])
def one(ns, pid, kind):
    shape(ns, kind); rate, shaper, _ = kind.split("/")
    cap = ["-b", rate.replace("mbit","M")] if shaper == "none" else ["-b", rate2.replace("mbit","M")] if (rate2 := os.environ.get("OFFER")) else []
    warm = 2.0 if shaper != "none" else 0.5
    load = sp.Popen(["ip","netns","exec",ns,"iperf3","-c","10.77.0.2","-t",str(int(warm+secs+1.99)),"-J",*cap],stdout=sp.PIPE,text=True)
    time.sleep(warm)
    c0, s0, t0, b0 = used(pid), busy(), time.time(), int(run(ns,"cat","/sys/class/net/vein0/statistics/tx_bytes").stdout)
    ping = sp.Popen(["ip","netns","exec",ns,"ping","-i0.02","-w",str(int(secs)),"10.77.0.2"],stdout=sp.PIPE,text=True)
    seen, drops = [], None
    while time.time() - t0 < secs:
        q, m = look(ns); seen.append((q[0], q[1], m)); drops = q[2] if drops is None else drops; last = q[2]; time.sleep(0.1)
    c1, s1, t1, b1 = used(pid), busy(), time.time(), int(run(ns,"cat","/sys/class/net/vein0/statistics/tx_bytes").stdout)
    ms = sorted(float(x) for x in re.findall(r"time=([\d.]+)", ping.communicate()[0])); r = json.loads(load.communicate()[0])
    pct = lambda p: ms[int(p*(len(ms)-1))] if ms else float("nan")
    return dict(ping=st.mean(ms) if ms else float("nan"), p95=pct(.95), pkts=st.mean(s[0] for s in seen), KB=st.mean(s[1] for s in seen)/1e3, maxKB=max(s[1] for s in seen)/1e3,
        sockKB=max(s[2] for s in seen)/1e3, drops=last-drops, mbit=(b1-b0)*8/1e6/(t1-t0), cpu=(c1-c0)/max(1,b1-b0), all=(s1-s0)*1e9/max(1,b1-b0), retr=r["end"]["sum_sent"].get("retransmits",0))
out = {}
for r in range(rounds):
    for kind in kinds:
        for name, ns, pid in (sides if r%2==0 else sides[::-1]): out.setdefault((kind,name),[]).append(one(ns,pid,kind))
keys = "ping p95 pkts KB maxKB sockKB drops mbit cpu all retr".split()
print(f"{'':30}"+"".join(f"{k:>10}" for k in keys))
for kind in kinds:
    for name,*_ in sides:
        v = out[kind,name]; print(f"{kind+' '+name:30}"+"".join(f"{st.median(x[k] for x in v):10.2f}" for k in keys)+"   ping "+" ".join(f"{x['ping']:.1f}" for x in v)+" cpu "+" ".join(f"{x['cpu']:.1f}" for x in v))
print("load", open("/proc/loadavg").read().split()[:3])
