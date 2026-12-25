#!/usr/bin/env python3
"""A home router that maps ports, for lab/cases/map.sh: router.py MODE LAN_IP WAN_IP LOG

MODE is what it can do: pcp, pmp, upnp, strict, or liar. It forwards for real, with iptables, and writes one line to LOG for
each request. As upnp it only takes leases without an end, and says that a neighbour has port 9797. As strict it does that too,
and lets nobody remove what leads to another machine. As liar it answers everything, and nothing it says is right.
"""
import random, re, selectors, socket, struct, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODE, LAN, WAN, LOG = sys.argv[1:5]
NEIGHBOUR = LAN.rsplit(".", 1)[0] + ".77"
log_file = open(LOG, "a", buffering=1)
maps = {}
names = {}
epoch = int(time.time())


def log(*words): print(*words, file=log_file)


def forward(outside, client, inside, on):
    rule = ["PREROUTING", "-i", "eth0", "-p", "udp", "--dport", str(outside), "-j", "DNAT", "--to-destination", f"{client}:{inside}"]
    subprocess.run(["iptables", "-t", "nat", "-A" if on else "-D", *rule], check=True)


def assign(client, inside, wish, seconds):
    """The outside port that client:inside gets, or 0 when its mapping was taken away."""
    old = next((o for o, m in maps.items() if m == (client, inside)), None)
    if seconds == 0:
        if old: forward(old, client, inside, False); del maps[old]
        return 0
    if old: return old
    # Never the one that was asked for, so the node has to look at the answer.
    outside = wish + 1000
    while outside in maps: outside += 1
    maps[outside] = (client, inside)
    forward(outside, client, inside, True)
    return outside


def pcp(data, client):
    if len(data) != 60 or data[1] != 1: return b""
    seconds, = struct.unpack(">I", data[4:8])
    inside, wish = struct.unpack(">HH", data[40:44])
    if data[8:24] != b"\0" * 10 + b"\xff\xff" + socket.inet_aton(client): return data[:1] + b"\x81\0\x0c" + data[4:]
    outside = assign(client, inside, wish, seconds)
    log("pcp", client, inside, outside, seconds)
    head = struct.pack(">BBBBII", 2, 0x81, 0, 0, min(seconds, 3600), int(time.time()) - epoch) + b"\0" * 12
    return head + data[24:42] + struct.pack(">H", outside) + b"\0" * 10 + b"\xff\xff" + socket.inet_aton(WAN)


def pmp(data, client):
    now = int(time.time()) - epoch
    if data[:1] != b"\0": return struct.pack(">BBHI", 0, 128 | data[1], 1, now)
    if data == b"\0\0": return struct.pack(">BBHI", 0, 128, 0, now) + socket.inet_aton(WAN)
    if len(data) != 12 or data[1] != 1: return struct.pack(">BBHI", 0, 128 | data[1], 5, now)
    inside, wish, seconds = struct.unpack(">HHI", data[4:])
    outside = assign(client, inside, wish, seconds)
    log("pmp", client, inside, outside, seconds)
    return struct.pack(">BBHIHHI", 0, 129, 0, now, inside, outside, seconds)


def rubbish(data, client):
    kind = random.randrange(5)
    log("liar", kind)
    if kind == 0: return random.randbytes(random.randrange(1, 1200))
    good = bytearray(pcp_lie(data) if data[:1] == b"\2" else struct.pack(">BBHIHHI", 0, 129, 0, 1, 9797, 0, 0))
    if kind == 1: return bytes(good)
    if kind == 2: return bytes(good[:random.randrange(len(good))])
    if kind == 3: return struct.pack(">BBHI", 0, 128, 0, 1) + socket.inet_aton(random.choice(["127.0.0.1", "0.0.0.0", "239.1.1.1", "192.168.1.1"]))
    # Not in the first byte of the address, where one bit makes 111.0.0.1 of 127.0.0.1. Nobody can tell that this is a lie.
    good[random.choice([i for i in range(len(good)) if i != 56])] ^= 1 << random.randrange(8)
    return bytes(good)


def pcp_lie(data):
    """Everything as it should be, for an address that cannot be."""
    return struct.pack(">BBBBII", 2, 0x81, 0, 0, 0xffffffff, 1) + b"\0" * 12 + data[24:42] + struct.pack(">H", 9797) + b"\0" * 10 + b"\xff\xff" + b"\x7f\0\0\1"


def serve_udp(port, answer, group=None):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("0.0.0.0" if group else LAN, port))
    if group: s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton(group) + socket.inet_aton(LAN))
    while True:
        data, who = s.recvfrom(2048)
        reply = answer(data, who[0])
        if reply: s.sendto(reply, who)


KIND = "urn:schemas-upnp-org:service:WANIPConnection:1"


def ssdp(data, client):
    if b"InternetGatewayDevice:1" not in data: return b""
    where = f"http://{LAN}:5000/desc.xml" if MODE != "liar" else random.choice([f"http://{NEIGHBOUR}:80/", f"http://{LAN}:5000/loop", "http://", "x" * 1500])
    return f"HTTP/1.1 200 OK\r\nCACHE-CONTROL: max-age=120\r\nST: x\r\nLOCATION: {where}\r\n\r\n".encode()


class Web(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a): pass

    def say(self, status, body, chunked=False):
        body = body.encode()
        self.send_response(status)
        if chunked:
            self.send_header("Transfer-Encoding", "chunked")
            body = b"".join(b"%x\r\n%s\r\n" % (len(c), c) for c in (body[i:i + 100] for i in range(0, len(body), 100))) + b"0\r\n\r\n"
        else: self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if MODE == "liar":
            log("liar web")
            self.wfile.write(random.choice([b"HTTP/1.1 200 OK\r\n\r\n" + b"<service>" * 5000, random.randbytes(3000), b"HTTP/1.1 200 OK\r\nContent-Length: 99999\r\n\r\n<"]))
            self.close_connection = True
            return
        self.say(200, f"""<?xml version="1.0"?><root xmlns="urn:schemas-upnp-org:device-1-0"><device><serviceList><service>
<serviceType>{KIND}</serviceType><controlURL>/ctl</controlURL></service></serviceList><UDN>uuid:lab-{WAN}</UDN></device></root>""", chunked=True)

    def do_POST(self):
        text = self.rfile.read(int(self.headers["Content-Length"])).decode()
        action = self.headers["SOAPAction"].strip('"').split("#")[1]
        arg = lambda n: (re.search(f"<{n}>([^<]*)</{n}>", text) or [None, ""])[1]
        done = lambda inner: self.say(200, f'<s:Envelope xmlns:s="x"><s:Body><u:{action}Response xmlns:u="{KIND}">{inner}</u:{action}Response></s:Body></s:Envelope>')
        fault = lambda code: self.say(500, f"<s:Envelope><s:Body><s:Fault><detail><UPnPError><errorCode>{code}</errorCode></UPnPError></detail></s:Fault></s:Body></s:Envelope>")
        outside = int(arg("NewExternalPort") or 0)
        client = self.client_address[0]
        if action == "GetExternalIPAddress": return done(f"<NewExternalIPAddress>{WAN}</NewExternalIPAddress>")
        if action == "GetSpecificPortMappingEntry":
            if outside != 9797 and outside not in maps: return fault(714)
            to, port = maps.get(outside, (NEIGHBOUR, 9797))
            return done(f"<NewInternalPort>{port}</NewInternalPort><NewInternalClient>{to}</NewInternalClient><NewEnabled>1</NewEnabled>"
                        f"<NewPortMappingDescription>{names.get(outside, 'game')}</NewPortMappingDescription><NewLeaseDuration>0</NewLeaseDuration>")
        if action == "AddPortMapping":
            if arg("NewLeaseDuration") != "0": return fault(725)
            if arg("NewInternalClient") != client or arg("NewProtocol") != "UDP": return fault(606)
            if outside in maps and maps[outside][0] != client: return fault(718)
            if outside not in maps: forward(outside, client, int(arg("NewInternalPort")), True)
            maps[outside] = (client, int(arg("NewInternalPort")))
            names[outside] = arg("NewPortMappingDescription")
            log("upnp", client, arg("NewInternalPort"), outside, 1)
            # Somebody may be killed between this and the answer.
            time.sleep(0.4)
            return done("")
        if action == "DeletePortMapping":
            if outside not in maps: return fault(714)
            if MODE == "strict" and maps[outside][0] != client: return fault(606)
            forward(outside, *maps.pop(outside), False)
            log("upnp", client, 0, outside, 0)
            return done("")
        fault(401)


def main():
    jobs = []
    if MODE in ("pcp", "pmp", "liar"): jobs.append((serve_udp, (5351, {"pcp": pcp, "pmp": pmp, "liar": rubbish}[MODE])))
    if MODE in ("upnp", "strict", "liar"):
        jobs.append((serve_udp, (1900, ssdp, "239.255.255.250")))
        jobs.append((ThreadingHTTPServer((LAN, 5000), Web).serve_forever, ()))
    threads = [threading.Thread(target=f, args=a) for f, a in jobs]
    for t in threads: t.start()
    for t in threads: t.join()


main()
