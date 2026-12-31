#!/usr/bin/env python3
"""Tries the library of the app without a phone: app/android/test/library.py LIBRARY
Or is the other end for a real app: app/android/test/library.py LIBRARY serve VEIN HOST PORT

With `serve` it runs a heart with a network at HOST:PORT, prints an invite, and answers pings there until it is stopped. VEIN is the program.
LIBRARY is the node as a shared library for this machine, which app/android/test/library.sh builds. Each node runs in a process of its own, and this
script is the app: it makes the interfaces, which are pairs of sockets here, puts packets in and looks where they come out. It needs no root.
"""
import base64, ctypes, ipaddress, json, os, select, shutil, signal, socket, struct, subprocess, sys, tempfile, threading, time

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

    def __init__(self, folder, name, around, heart=False, common=b""):
        self.folder, self.wishes, self.changed = folder, [], threading.Condition()
        os.makedirs(folder, 0o700, exist_ok=True)
        self.tunnel, theirs = socket.socketpair()
        self.spare = [socket.socketpair(socket.AF_UNIX, socket.SOCK_DGRAM) for _ in range(24)]
        ours, line = socket.socketpair()
        fds = [line.fileno(), theirs.fileno()] + [there.fileno() for _, there in self.spare]
        self.child = subprocess.Popen([sys.executable, __file__, LIBRARY, str(line.fileno())], pass_fds=fds, stderr=subprocess.PIPE, text=True)
        threading.Thread(target=lambda: [print(f"{name}: {x}", end="", flush=True) for x in self.child.stderr], daemon=True).start()
        self.line = ours
        ours.sendall((json.dumps({"dir": folder, "words": ["up"], "tunnel": theirs.fileno(), "name": name, "system": "Test", "heart": heart, "common": base64.b64encode(common).decode()}) + "\n").encode())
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


def arrives(sender, receiver, packet, seconds=15, got=None):
    """Sends `packet` until it comes out at the other end, as `got` if that is another one. The first ones may be lost while the two find each other."""
    end = time.time() + seconds
    while time.time() < end:
        sender.packets.send(packet)
        until = time.time() + 0.5
        while select.select([receiver.packets], [], [], max(0, until - time.time()))[0]:
            if receiver.packets.recv(65536) == (got or packet):
                return True
    return False


def question(name, number, kind):
    labels = b"".join(bytes([len(x)]) + x.encode() for x in name.split("."))
    return struct.pack("!HHHHHH", number, 0x0100, 1, 0, 0, 0) + labels + b"\0" + struct.pack("!HH", kind, 1)


def asks(phone, wish, name, kind=1, seconds=5):
    """Asks for a name as the system does. Answers the result code and the addresses, or nothing if no answer comes."""
    me, server = address(wish, next(r for r in wish["routes"] if ":" in r)), wish["names"][0]
    number = int.from_bytes(os.urandom(2), "big")
    phone.packets.send(udp(me, server, 53, question(name, number, kind), 5000 + number % 1000))
    end = time.time() + seconds
    while select.select([phone.packets], [], [], max(0, end - time.time()))[0]:
        p = phone.packets.recv(65536)
        if p[0] >> 4 != 6 or p[6] != 17 or p[8:24] != ipaddress.ip_address(server).packed or p[48:50] != number.to_bytes(2, "big"):
            continue
        assert total(p[8:40] + struct.pack("!II", len(p) - 40, 17) + p[40:]) == 0, "a wrong checksum"
        assert struct.unpack("!HH", p[40:44]) == (53, 5000 + number % 1000), "wrong ports"
        body, found = p[48:], []
        at = 12 + len(name) + 2 + 4
        for _ in range(struct.unpack("!H", body[6:8])[0]):
            size = struct.unpack("!H", body[at + 10:at + 12])[0]
            found.append(str(ipaddress.ip_address(body[at + 12:at + 12 + size])))
            at += 12 + size
        return body[3] & 15, found
    return None


class Resolver(threading.Thread):
    """The name server of the network that the phone is on: every name is at 192.0.2.53."""

    def __init__(self):
        super().__init__(daemon=True)
        self.socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.socket.bind(("127.0.0.1", 0))
        self.place, self.heard = "127.0.0.1:%d" % self.socket.getsockname()[1], []
        self.start()

    def run(self):
        while True:
            q, who = self.socket.recvfrom(4096)
            self.heard.append(q[12:].split(b"\0")[0])
            self.socket.sendto(q[:2] + b"\x81\x80" + q[4:6] + b"\0\1\0\0\0\0" + q[12:] + b"\xc0\x0c\0\1\0\1\0\0\0\x0a\0\4\xc0\0\2\x35", who)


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


def check(what, good, seen=None):
    print(("ok    " if good else "FAIL  ") + what + ("" if good or seen is None else f": {seen}"), flush=True)
    if not good:
        raise SystemExit(1)


def address(wish, inside):
    """Our address on the interface in the range `inside`."""
    where = ipaddress.ip_network(inside)
    return next(a.split("/")[0] for a in wish["addresses"] if (ip := ipaddress.ip_address(a.split("/")[0])).version == where.version and ip in where)


def names(folder, phone, nets, first):
    """`first` is the interface of the other phone. Who asks first gets the first address, so that may be either."""
    resolver = Resolver()
    around = {"addresses": ["127.0.0.1/8"], "gateways": [], "names": [resolver.place]}
    phone.tell(around)
    check("no network answers for names unless the user wants it", not phone.wishes[-1]["names"])
    for net in nets:
        ask(folder, "set", net, "allowDNS=1")
    wish = phone.wish(lambda w: len(w["domains"]) == 2)
    check("then the phone asks us", len(wish["names"]) == 1 and sorted(wish["domains"]) == ["home.internal", "work.internal"])
    said = []
    try:
        until(lambda: said.append(asks(phone, wish, "first.work.internal", seconds=1)) or (said[-1] or (9,))[0] == 0, 10)
    except RuntimeError:
        raise RuntimeError(f"no name: {said[-3:]}, {wish}")
    said = asks(phone, wish, "first.home.internal")
    check("a member has a name", said == (0, [address(first, "10.77.0.0/24")]), said)
    said = asks(phone, wish, "First.WORK.internal")
    check("  and in the other network too", said == (0, [address(first, "10.78.0.0/24")]), said)
    check("  and an IPv6 address", ":" in asks(phone, wish, "first.home.internal", 28)[1][0])
    check("nobody else has one", asks(phone, wish, "nobody.home.internal") == (3, []))
    check("nothing of that went to the server outside", not resolver.heard)
    check("any other name goes to the server outside", asks(phone, wish, "www.example.com") == (0, ["192.0.2.53"]) and len(resolver.heard) == 1)
    phone.tell({**around, "provider": "dns.example"})
    phone.wish(lambda w: not w["names"] and not w["domains"])
    check("with a provider that the user has fixed, the phone does not ask us, and says why", any("dns.example" in p for p in until(lambda: phone.look()["problems"])))
    phone.tell(around)
    wish = phone.wish(lambda w: len(w["domains"]) == 2)
    phone.tell({**around, "names": []})
    check("without one there is an answer at once", until(lambda: (asks(phone, wish, "www.example.com") or (0,))[0] == 2))
    for net in nets:
        ask(folder, "set", net, "allowDNS=0")
    phone.wish(lambda w: not w["names"])


def switches(folder, phone, other, nets, first, second):
    """Each network can be turned off and on by itself."""
    on = lambda: {n["name"]: (n["on"], n["state"]) for n in phone.look()["networks"]}
    packet = lambda net: (udp(address(second, net), address(first, net), 7, b"switched"))
    ask(folder, "switch", nets[0], "off")
    phone.wish(lambda w: "10.77.0.0/24" not in w["routes"] and "10.78.0.0/24" in w["routes"])
    check("a network can be turned off alone", on()["home"] == (False, "off") and until(lambda: on()["work"] == (True, "ok")), on())
    check("  and the other one goes on", arrives(phone, other, packet("10.78.0.0/24")) and not arrives(phone, other, packet("10.77.0.0/24"), 1.5))
    ask(folder, "switch", nets[0], "on")
    phone.wish(lambda w: "10.77.0.0/24" in w["routes"] and "10.78.0.0/24" in w["routes"])
    check("  and it comes back", arrives(phone, other, packet("10.77.0.0/24")) and until(lambda: on()["home"] == (True, "ok")))


def asleep(folder, nets):
    """The same while no node runs, as when all networks are off."""
    seen = json.loads(ask(folder, "look"))
    check("without a node the app still sees the networks", {n["name"] for n in seen["networks"]} == {"home", "work"} and seen["state"] == "off", seen)
    ask(folder, "set", nets[1], "allowDNS=1")
    ask(folder, "rest")
    ask(folder, "switch", nets[1], "on")
    b = Phone(folder, "Second", {"addresses": ["127.0.0.1/8"], "gateways": [], "names": []})
    wish = b.wish(lambda w: len(w["addresses"]) == 2)
    check("one that is turned on then is the only one", "10.78.0.0/24" in wish["routes"] and "10.77.0.0/24" not in wish["routes"], wish)
    check("  with the settings that it was given meanwhile", wish["domains"] == ["work.internal"], wish)
    ask(folder, "set", nets[1], "allowDNS=0")
    return b


def common_heart(top):
    """An app brings the common hearts, so a new phone joins with an invite that names no heart."""
    around = {"addresses": ["127.0.0.1/8"], "gateways": [], "names": []}
    one, two, old = (os.path.join(top, x) for x in ("common", "new", "older"))
    for folder in (one, two, old):
        os.makedirs(folder, 0o700)
    # Its list names a place where nobody is, 203.0.113.5, and nobody has its keys. The file "hearts" leads the phones to the heart.
    signed = base64.b64decode(read(os.path.join(os.path.dirname(os.path.abspath(__file__)), "made-up-aorta.txt")))
    a = Phone(one, "Heart", around, heart=True, common=signed)
    port, key = until(lambda: open(os.path.join(one, "port")).read()), next(w for w in ask(one, "id").split() if len(w) > 40)
    for folder in (two, old):
        with open(os.path.join(folder, "hearts"), "w") as f:
            f.write(f"{key}@127.0.0.1:{port}\n")
    net = next(w for w in ask(one, "net", "new", "home", "10.77.0.0/24", "open").split() if len(w) == 20)
    ask(one, "join", net)
    invite = next(w for w in ask(one, "net", "invite", net).split() if w.startswith("vein"))
    check("an invite names the common hearts", "/aorta/" in invite, invite)
    b = Phone(two, "New", around, common=signed)
    until(lambda: b.look()["state"] in ("new", "on"))
    ask(two, "join", invite)
    b.wish(lambda w: len(w["addresses"]) == 2)
    check("a new phone joins with it", read(os.path.join(two, "aorta")) == signed)
    c = Phone(old, "Older", around)
    until(lambda: c.look()["state"] in ("new", "on"))
    c.stop()
    c = Phone(old, "Older", around, common=signed)
    until(lambda: c.look()["state"] in ("new", "on"))
    ask(old, "join", invite)
    check("  and so does one whose app did not bring them before", read(os.path.join(old, "aorta")) == signed)
    c.stop()
    c = Phone(old, "Older", around, common=b"no list")
    until(lambda: c.look()["state"] in ("new", "on"))
    check("a list that is there stays", read(os.path.join(old, "aorta")) == signed)
    check("they end", all(p.stop() == 1 for p in (a, b, c)))


def read(path):
    with open(path, "rb") as f:
        return f.read()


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
    # For IPv4 the system may take our address in the other network.
    ours, theirs = [address(wb, "10.77.0.0/24"), address(wb, "10.78.0.0/24")], address(wa, "10.77.0.0/24")
    check("a packet with our address in the other network leaves with the right one", arrives(b, a, udp(ours[1], theirs, 7, b"lent"), got=udp(ours[0], theirs, 7, b"lent")))
    check("  and the answer finds its way back", arrives(a, b, udp(theirs, ours[0], 40000, b"back", 7), got=udp(theirs, ours[1], 40000, b"back", 7)))
    for net in nets:
        ask(one, "net", "name", net, a.look()["address"], "First")
    names(two, b, nets, wa)
    networks = until(lambda: [n for n in b.look()["networks"] if n["state"] == "ok"][1:] and b.look()["networks"])
    check("the app hears that it is connected", {n["name"] for n in networks} == {"home", "work"} and b.look()["state"] == "on")
    b.tell({"addresses": ["127.0.0.1/8", "192.0.2.77/24"], "gateways": ["192.0.2.1"], "names": []})
    packet = udp(address(wb, "10.77.0.0/24"), address(wa, "10.77.0.0/24"), 7, b"after a move")
    check("packets arrive after the phone went to another network", arrives(b, a, packet))
    members = ask(one, "net", "members", nets[0])
    check("the controller hears its name", "Second" in members)
    switches(two, b, a, nets, wa, wb)
    check("the node ends", b.stop() == 1)
    b = asleep(two, nets)
    ask(two, "switch", nets[0], "on")
    b.wish(lambda w: len(w["addresses"]) == 4)
    ask(two, "leave", nets[1])
    small = b.wish(lambda w: len(w["addresses"]) == 2)
    check("a network that it leaves goes from the interface", "10.78.0.0/24" not in small["routes"] and arrives(b, a, packet))
    ask(two, "leave", nets[0])
    b.wish(lambda w: not w["addresses"])
    check("without a network there is no interface", True)
    ask(two, "join", nets[0])
    b.wish(lambda w: w["addresses"])
    check("both end when their apps hang up", b.stop() == 1 and a.stop() == 1)
    ask(two, "leave", nets[0])
    check("a network can be left while no node runs", not json.loads(ask(two, "look"))["networks"])


def ping(source, goal):
    """A question for a phone, over IPv4."""
    a, b = ipaddress.ip_address(source).packed, ipaddress.ip_address(goal).packed
    body = struct.pack("!BBHHH", 8, 0, 0, 7, 7) + b"are you there?"
    body = body[:2] + struct.pack("!H", total(body)) + body[4:]
    top = struct.pack("!BBHHHBBH", 0x45, 0, 20 + len(body), 1, 0, 64, 1, 0) + a + b
    return top[:10] + struct.pack("!H", total(top)) + top[12:] + body


def reply(packet):
    """The answer to a ping, or nothing."""
    if packet[0] >> 4 == 4 and packet[9] == 1 and packet[20] == 8:
        body = b"\0\0\0\0" + packet[24:]
        body = b"\0\0" + struct.pack("!H", total(body)) + body[4:]
        return packet[:12] + packet[16:20] + packet[12:16] + body
    if packet[0] >> 4 == 6 and packet[6] == 58 and packet[40] == 128:
        swapped = packet[24:40] + packet[8:24]
        body = b"\x81\0\0\0" + packet[44:]
        body = body[:2] + struct.pack("!H", total(swapped + struct.pack("!II", len(body), 58) + body)) + body[4:]
        return packet[:8] + swapped + body
    return None


def serve(top, vein, host, port):
    vein, one = os.path.abspath(vein), os.path.join(top, "one")
    os.makedirs(one, 0o700)
    with open(os.path.join(one, "vein.conf"), "w") as f:
        json.dump({"port": int(port), "advertise": [f"{host}:{port}"] if ipaddress.ip_address(host).is_global else []}, f)
    a = Phone(one, "Test heart", {"addresses": [f"{host}/24"], "gateways": [], "names": []}, heart=True)
    until(lambda: open(os.path.join(one, "port")).read())

    def run(*words):
        done = subprocess.run([vein, "--dir", one, *words], cwd=top, capture_output=True, text=True)
        if done.returncode:
            raise RuntimeError(f"{words}: {done.stderr}")
        return done.stdout

    run("artery", "init", f"{host}:{port}")
    run("artery", "sign", "artery.json")
    artery = next(f for f in os.listdir(top) if f.endswith(".artery"))
    os.makedirs(os.path.join(one, "arteries.d"), exist_ok=True)
    shutil.copy(os.path.join(top, artery), os.path.join(one, "arteries.d", artery))
    run("graft", artery.removesuffix(".artery"))
    net = next(w for w in ask(one, "net", "new", "home", "10.77.0.0/24").split() if len(w) == 20)
    ask(one, "join", net)
    ask(one, "net", "approve", net, a.look()["address"])
    a.wish(lambda w: len(w["addresses"]) == 2)
    print("invite", next(w for w in ask(one, "net", "invite", net, "hour").split() if w.startswith("vein1")), flush=True)
    print("here", *[x.split("/")[0] for x in a.wishes[-1]["addresses"]], "in", net, "folder", one, flush=True)
    while a.child.poll() is None:
        if select.select([a.packets], [], [], 1)[0]:
            packet = a.packets.recv(65536)
            if answer := reply(packet):
                a.packets.send(answer)
                print("ping", len(packet), "to", ipaddress.ip_address(packet[16:20] if packet[0] >> 4 == 4 else packet[24:40]), flush=True)
                if packet[0] >> 4 == 4:
                    a.packets.send(ping("10.77.0.1", str(ipaddress.ip_address(packet[12:16]))))
            elif packet[0] >> 4 == 4 and packet[9] == 1 and packet[20:22] == b"\0\0":
                print("answer of the phone at", ipaddress.ip_address(packet[12:16]), flush=True)


# Tidies up also when it is told to end, and when it runs in the background, where Ctrl-C does not count.
signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
folder = tempfile.mkdtemp(prefix="vein-phone-")
try:
    if len(sys.argv) == 6:
        serve(folder, *sys.argv[3:])
    else:
        common_heart(folder)
        main(folder)
finally:
    shutil.rmtree(folder, ignore_errors=True)
