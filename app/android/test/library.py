#!/usr/bin/env python3
"""Tries the library of the app without a phone: app/android/test/library.py LIBRARY

LIBRARY is the node as a shared library for this machine, which app/android/test/library.sh builds. Each node runs in a process of its own, and this
script is the app: it makes the interfaces, which are pairs of sockets here, puts packets in and looks where they come out. It needs no root.
"""
import ctypes, ipaddress, json, os, select, shutil, socket, struct, subprocess, sys, tempfile, threading, time

LIBRARY = os.path.abspath(sys.argv[1])


def call(fd):
    return ctypes.CDLL(LIBRARY).Java_vein_app_Node_call(None, None, fd)


if len(sys.argv) == 3:
    sys.exit(call(int(sys.argv[2])))


def start(words, folder, **more):
    """Runs one call in a process. Answers it and our end of the line."""
    ours, theirs = socket.socketpair()
    passed = [theirs.fileno()] + ([more["tunnel"]] if "tunnel" in more else [])
    child = subprocess.Popen([sys.executable, __file__, LIBRARY, str(theirs.fileno())], pass_fds=passed, stdout=subprocess.DEVNULL)
    theirs.close()
    ours.sendall((json.dumps({"dir": folder, "words": words, **more}) + "\n").encode())
    return child, ours


def ask(folder, *words):
    child, line = start(list(words), folder)
    text = b""
    while part := line.recv(65536):
        text += part
    if (code := child.wait()) != 1:
        raise RuntimeError(f"{words}: {code} {text.decode()}")
    return text.decode()


class Phone:
    """A node with an app. The descriptor of an interface cannot go to another process as a number, so a few pairs are there from the start."""

    def __init__(self, folder, name, around, heart=False):
        self.folder, self.wishes, self.changed = folder, [], threading.Condition()
        os.makedirs(folder, 0o700, exist_ok=True)
        self.tunnel, theirs = socket.socketpair()
        self.spare = [socket.socketpair(socket.AF_UNIX, socket.SOCK_DGRAM) for _ in range(6)]
        ours, line = socket.socketpair()
        fds = [line.fileno(), theirs.fileno()] + [there.fileno() for _, there in self.spare]
        self.child = subprocess.Popen([sys.executable, __file__, LIBRARY, str(line.fileno())], pass_fds=fds)
        self.line = ours
        ours.sendall((json.dumps({"dir": folder, "words": ["up"], "tunnel": theirs.fileno(), "name": name, "system": "Test", "heart": heart}) + "\n").encode())
        self.tell(around)
        line.close(), theirs.close()
        self.packets = None
        threading.Thread(target=self.make, daemon=True).start()

    def tell(self, around):
        self.line.sendall((json.dumps({"around": around}) + "\n").encode())

    def make(self):
        for text in self.tunnel.makefile():
            wish, answer = json.loads(text), {}
            answer["number"] = wish["number"]
            with self.changed:
                if wish["addresses"]:
                    self.packets, there = self.spare.pop(0)
                    answer["fd"] = there.fileno()
                self.wishes.append(wish)
                self.changed.notify_all()
            self.tunnel.sendall((json.dumps(answer) + "\n").encode())

    def wish(self, fits, seconds=20):
        """Waits until the last interface that the node wanted fits."""
        with self.changed:
            if not self.changed.wait_for(lambda: self.wishes and fits(self.wishes[-1]), seconds):
                raise RuntimeError(f"{self.folder}: no such interface, only {self.wishes}")
            return self.wishes[-1]

    def look(self):
        return json.loads(ask(self.folder, "look"))

    def stop(self):
        self.line.close()
        return self.child.wait(15)


def total(data):
    data += b"\0" * (len(data) % 2)
    s = sum(struct.unpack(f"!{len(data) // 2}H", data))
    while s > 0xFFFF:
        s = (s & 0xFFFF) + (s >> 16)
    return 0xFFFF - s


def udp(source, goal, port, body, from_port=40000):
    a, b = ipaddress.ip_address(source), ipaddress.ip_address(goal)
    size = 8 + len(body)
    pseudo = a.packed + b.packed + (struct.pack("!BBH", 0, 17, size) if a.version == 4 else struct.pack("!II", size, 17))
    head = struct.pack("!HHH", from_port, port, size)
    sent = head + struct.pack("!H", total(pseudo + head + b"\0\0" + body) or 0xFFFF) + body
    if a.version == 6:
        return struct.pack("!IHBB", 0x60000000, size, 17, 64) + a.packed + b.packed + sent
    top = struct.pack("!BBHHHBBH", 0x45, 0, 20 + size, 1, 0, 64, 17, 0) + a.packed + b.packed
    return top[:10] + struct.pack("!H", total(top)) + top[12:] + sent


def arrives(sender, receiver, packet, seconds=15):
    """Sends `packet` until it comes out at the other end. The first ones may be lost while the two find each other."""
    end = time.time() + seconds
    while time.time() < end:
        sender.packets.send(packet)
        until = time.time() + 0.5
        while select.select([receiver.packets], [], [], max(0, until - time.time()))[0]:
            if receiver.packets.recv(65536) == packet:
                return True
    return False


def until(what, seconds=20):
    end = time.time() + seconds
    while time.time() < end:
        try:
            if got := what():
                return got
        except (RuntimeError, ValueError, OSError):
            pass
        time.sleep(0.1)
    raise RuntimeError("it took too long")


def check(what, good):
    print(("ok    " if good else "FAIL  ") + what, flush=True)
    if not good:
        raise SystemExit(1)


def address(wish, inside):
    """Our address on the interface in the range `inside`."""
    where = ipaddress.ip_network(inside)
    return next(a.split("/")[0] for a in wish["addresses"] if (ip := ipaddress.ip_address(a.split("/")[0])).version == where.version and ip in where)


def main(top):
    around = {"addresses": ["127.0.0.1/8"], "gateways": [], "names": []}
    one, two = os.path.join(top, "one"), os.path.join(top, "two")
    os.makedirs(one, 0o700), os.makedirs(two, 0o700)
    # The first one is the heart of the second, and has the networks. An app does neither, but it spares a third program.
    a = Phone(one, "First", around, heart=True)
    port = until(lambda: open(os.path.join(one, "port")).read())
    key = next(w for w in ask(one, "id").split() if len(w) > 40)
    with open(os.path.join(two, "hearts"), "w") as f:
        f.write(f"{key}@127.0.0.1:{port}\n")
    b = Phone(two, "Second", around)
    until(lambda: b.look()["state"] == "new" or b.look()["state"] == "on")
    check("both nodes run", True)
    nets = []
    for name, subnet in (("home", "10.77.0.0/24"), ("work", "10.78.0.0/24")):
        net = next(w for w in ask(one, "net", "new", name, subnet, "open").split() if len(w) == 20)
        ask(one, "join", net), ask(two, "join", net)
        nets.append(net)
    wide = lambda w: len(w["addresses"]) == 4
    wa, wb = a.wish(wide), b.wish(wide)
    check("one interface has both networks", "10.77.0.0/24" in wb["routes"] and "10.78.0.0/24" in wb["routes"] and wb["mtu"] >= 1280)
    for start_of in ("10.77.0.0/24", "10.78.0.0/24", next(r for r in wa["routes"] if ":" in r)):
        packet = udp(address(wb, start_of), address(wa, start_of), 7, b"to one")
        check(f"a packet arrives over {'IPv6' if ':' in start_of else 'IPv4, ' + start_of}", arrives(b, a, packet))
        back = udp(address(wa, start_of), address(wb, start_of), 7, b"to two" * 200)
        check("  and one comes back", arrives(a, b, back))
    networks = until(lambda: [n for n in b.look()["networks"] if n["state"] == "ok"][1:] and b.look()["networks"])
    check("the app hears that it is connected", {n["name"] for n in networks} == {"home", "work"} and b.look()["state"] == "on")
    b.tell({"addresses": ["127.0.0.1/8", "192.0.2.77/24"], "gateways": ["192.0.2.1"], "names": []})
    packet = udp(address(wb, "10.77.0.0/24"), address(wa, "10.77.0.0/24"), 7, b"after a move")
    check("packets arrive after the phone went to another network", arrives(b, a, packet))
    members = ask(one, "net", "members", nets[0])
    check("the controller hears its name", "Second" in members)
    ask(two, "leave", nets[1])
    small = b.wish(lambda w: len(w["addresses"]) == 2)
    check("a network that it leaves goes from the interface", "10.78.0.0/24" not in small["routes"] and arrives(b, a, packet))
    ask(two, "leave", nets[0])
    b.wish(lambda w: not w["addresses"])
    check("without a network there is no interface", True)
    check("both end when their apps hang up", b.stop() == 1 and a.stop() == 1)


folder = tempfile.mkdtemp(prefix="vein-phone-")
try:
    main(folder)
finally:
    shutil.rmtree(folder, ignore_errors=True)
