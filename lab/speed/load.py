"""Traffic for measuring. Labs start it, and so can a person.

    load.py serve [PORT]     the other end. The first byte of a connection says what it wants: G gets zeros without end, T has what it sends
                             counted, and E gets back each byte. After T it hears how many bytes came, and in how many microseconds.
                             U asks how many UDP packets have come to the same port that start with the byte after the U.
    load.py turns out|in NAME ADDRESS SPACE[,PID]... [NAME ADDRESS SPACE[,PID]...]...
                             for lab/speed/compare.sh and lab/speed/ways.sh: loads several ways in turns, a quarter of a second each. ADDRESS is reached
                             from the network namespace SPACE. For each it prints NAME, Mbit/s, the seconds that the processes PID have
                             used the processor for each GB, and the round trip of a ping under load in ms: the middle of its four turns.
    load.py from TUNNEL BARE [PORT]
                             from a Mac or a Linux machine, against one that runs `load.py serve`: without Vein and through it, with 1 and with
                             16 connections. TUNNEL is the address of that machine in the network, and BARE the one it has without Vein.
                             It takes less than a minute. lab/windows/speed.ps1 does the same on Windows.
"""
import os, re, socket, socketserver, statistics, struct, subprocess, sys, threading, time

PORT, ROOM, TURN = 7001, 1 << 18, 0.25
came = [0] * 256

def count_udp(port):
    s, b = socket.socket(socket.AF_INET, socket.SOCK_DGRAM), bytearray(2048)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 1 << 23)
    s.bind(("", port))
    while True:
        if s.recv_into(b): came[b[0]] += 1

class One(socketserver.BaseRequestHandler):
    def handle(self):
        s = self.request
        s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        want, room = s.recv(1), bytearray(ROOM)
        try:
            if want == b"G":
                while True: s.sendall(room)
            if want == b"E":
                while (b := s.recv(1)): s.sendall(b)
            if want == b"U": s.sendall(struct.pack("<Q", came[s.recv(1)[0]]))
            if want == b"T":
                count = s.recv_into(room)
                start = time.monotonic()
                while (n := s.recv_into(room)): count += n
                s.sendall(struct.pack("<QQ", count, int((time.monotonic() - start) * 1e6)))
        except ConnectionError:
            pass

class Server(socketserver.ForkingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    # Many connections at once, and more than one after the other whose process has not ended yet.
    request_queue_size, max_children = 128, 500

class Side:
    """One way to the other end: how to load it, and what came of it."""
    def __init__(self, name, address, where):
        self.name = name
        space, *self.pids = where.split(",")
        self.address, self.space = address, os.open(f"/run/netns/{space}", os.O_RDONLY)
        os.setns(self.space, os.CLONE_NEWNET)
        self.ping = subprocess.Popen(["ping", "-nD", "-i0.01", address], stdout=subprocess.PIPE, text=True)
        self.mbit, self.cost, self.when = [], [], []

    def used(self):
        """Nanoseconds that its nodes have had the processor."""
        return sum(int(open(f"/proc/{p}/task/{t}/schedstat").read().split()[0]) for p in self.pids for t in os.listdir(f"/proc/{p}/task"))

    def turn(self, out):
        os.setns(self.space, os.CLONE_NEWNET)
        room = bytearray(ROOM)
        with socket.create_connection((self.address, PORT), 5) as s:
            s.sendall(b"T" if out else b"G")
            if not out: s.recv_into(room)
            count, before, wall, start = 0, self.used(), time.time(), time.monotonic()
            while (took := time.monotonic() - start) < TURN: count += s.send(room) if out else s.recv_into(room)
            if out:
                s.shutdown(socket.SHUT_WR)
                count, us = struct.unpack("<QQ", s.recv(16, socket.MSG_WAITALL))
                took = us / 1e6
            self.cost.append((self.used() - before) / count)
            self.mbit.append(count * 8 / 1e6 / took)
            self.when.append((wall, time.time()))

    def result(self):
        self.ping.terminate()
        pings = [(float(l[1:].split("]")[0]), float(l.split("time=")[1].split()[0])) for l in self.ping.stdout if "time=" in l]
        loaded = [ms for at, ms in pings if any(a <= at <= b for a, b in self.when)]
        return " ".join(f"{statistics.median(x):.4f}" for x in (self.mbit, self.cost, loaded))

def turns(to, *what):
    sides = [Side(*what[i:i + 3]) for i in range(0, len(what), 3)]
    # There and back and there and back, so nobody is always first, or always follows the same one.
    for s in (sides + sides[::-1]) * 2: s.turn(to == "out")
    for s in sides: print(s.name, s.result())

def nodes():
    """Seconds of processor time and MB of memory of every node here. `ps` has both for root's programs too, on macOS and on Linux."""
    used = memory = 0
    for line in subprocess.run(["ps", "-axo", "time=,rss=,args="], capture_output=True, text=True).stdout.splitlines():
        took, kb, what = line.split(None, 2)
        if not re.match(r"(\S*/)?vein( --dir \S.*)? (up|service)\b", what): continue
        days, _, clock = took.rpartition("-")
        used += int(days or 0) * 86400 + sum(float(x) * 60 ** i for i, x in enumerate(reversed(clock.split(":"))))
        memory += int(kb) / 1024
    return used, memory

def echo(to, port, stop):
    """The middle of the round trips of one byte in ms, until `stop` is set or has been for a while."""
    took = []
    with socket.create_connection((to, port), 5) as s:
        s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        s.sendall(b"E")
        while not took or not stop():
            start = time.monotonic()
            s.sendall(b"x")
            if not s.recv(1): raise ConnectionError("the other end hung up")
            took.append((time.monotonic() - start) * 1000)
            time.sleep(0.005)
    return statistics.median(took)

def load(to, port, out, seconds, many):
    """Mbit/s of `many` connections together, and the bytes. All bytes over all of the time, since the connections do not end together."""
    counts, wrong = [], []
    def one():
        try:
            room = bytearray(ROOM)
            with socket.create_connection((to, port), 5) as s:
                s.settimeout(10)
                s.sendall(b"T" if out else b"G")
                count, start = 0, time.monotonic()
                while time.monotonic() - start < seconds:
                    n = s.send(room) if out else s.recv_into(room)
                    if not n: raise ConnectionError("the other end hung up")
                    count += n
                if out:
                    s.shutdown(socket.SHUT_WR)
                    count = struct.unpack("<QQ", s.recv(16, socket.MSG_WAITALL))[0]
                counts.append(count)
        except (OSError, struct.error) as e: wrong.append(e)
    all_of_them = [threading.Thread(target=one) for _ in range(many)]
    start = time.monotonic()
    for t in all_of_them: t.start()
    for t in all_of_them: t.join()
    if wrong: raise wrong[0]
    return sum(counts) * 8 / 1e6 / (time.monotonic() - start), sum(counts)

def compare(tunnel, bare, port, rounds=3, seconds=1.0):
    found = {}
    for _ in range(rounds):
        for many in (1, 16):
            for out in (True, False):
                for way, to in (("without", bare), ("vein", tunnel)):
                    until = time.monotonic() + 0.4
                    idle = echo(to, port, lambda: time.monotonic() > until)
                    over, loaded = threading.Event(), []
                    pinger = threading.Thread(target=lambda: loaded.append(echo(to, port, over.is_set)))
                    before = nodes()[0]
                    pinger.start()
                    try: mbit, count = load(to, port, out, seconds, many)
                    finally: over.set(); pinger.join()
                    found.setdefault((way, many, out), []).append((mbit, idle, loaded[0], count, nodes()[0] - before))
    print(f"{'':8} {'':3} {'connections':>11} {'Mbit/s':>7} {'lowest':>7} {'highest':>7} {'ping, ms':>9} {'under load':>10} {'s per GB':>9}")
    for way in ("without", "vein"):
        for many in (1, 16):
            for out in (True, False):
                mbit, idle, loaded, count, used = zip(*found[way, many, out])
                # `ps` counts in hundredths of a second, so one round alone would be too coarse.
                cost = f"{sum(used) / (sum(count) / 1e9):.1f}" if way == "vein" and sum(used) else "-"
                print(f"{way:8} {'out' if out else 'in':3} {many:11} {statistics.median(mbit):7.0f} {min(mbit):7.0f} {max(mbit):7.0f} {statistics.median(idle):9.2f} {statistics.median(loaded):10.2f} {cost:>9}")
    print(f"memory of the nodes here: {nodes()[1]:.1f} MB")

if __name__ == "__main__":
    if sys.argv[1] == "serve":
        port = int(sys.argv[2]) if len(sys.argv) > 2 else PORT
        threading.Thread(target=count_udp, args=[port], daemon=True).start()
        Server(("", port), One).serve_forever()
    elif sys.argv[1] == "from": compare(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else PORT)
    else: turns(*sys.argv[2:])
