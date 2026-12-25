"""Traffic for measuring. Labs start it, and so can a person.

    load.py serve [PORT]     the other end. The first byte of a connection says what it wants: G gets zeros without end, T has what it sends
                             counted, and E gets back each byte. After T it hears how many bytes came, and in how many microseconds.
    load.py turns out|in NAME ADDRESS SPACE[,PID]... [NAME ADDRESS SPACE[,PID]...]...
                             for lab/compare.sh and lab/speed.sh: loads several ways in turns, a quarter of a second each. ADDRESS is reached
                             from the network namespace SPACE. For each it prints NAME, Mbit/s, the seconds that the processes PID have
                             used the processor for each GB, and the round trip of a ping under load in ms: the middle of its four turns.
"""
import os, socket, socketserver, statistics, struct, subprocess, sys, time

PORT, ROOM, TURN = 7001, 1 << 18, 0.25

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
            if want == b"T":
                count = s.recv_into(room)
                start = time.monotonic()
                while (n := s.recv_into(room)): count += n
                s.sendall(struct.pack("<QQ", count, int((time.monotonic() - start) * 1e6)))
        except ConnectionError:
            pass

class Server(socketserver.ForkingMixIn, socketserver.TCPServer):
    allow_reuse_address = True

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

if __name__ == "__main__":
    if sys.argv[1] == "serve": Server(("", int(sys.argv[2]) if len(sys.argv) > 2 else PORT), One).serve_forever()
    else: turns(*sys.argv[2:])
