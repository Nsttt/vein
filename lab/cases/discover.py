"""Programs that find each other, for lab/cases/discover.sh.
  discover.py here WORD PORT [GROUP ADDRESS]   answers every datagram to PORT with WORD. Joins GROUP at the interface with ADDRESS
  discover.py who TO PORT [ADDRESS]            asks TO, and prints who answers. From ADDRESS, or from where the system likes
  discover.py ssdp ADDRESS                     asks for every UPnP device from ADDRESS, and prints where each describes itself
"""
import socket, struct, sys, time

SSDP = b'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ssdp:all\r\n\r\n'


def ask(to, port, what, address):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 2)
    if address:
        s.bind((address, 0))
        s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(address))
    s.sendto(what, (to, port))
    end = time.time() + 2
    while (left := end - time.time()) > 0:
        s.settimeout(left)
        try:
            yield s.recvfrom(2048)
        except socket.timeout:
            return


mode, args = sys.argv[1], sys.argv[2:]
if mode == "here":
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind(("", int(args[1])))
    if args[2:]:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton(args[2]) + socket.inet_aton(args[3]))
    while True:
        s.sendto(args[0].encode(), s.recvfrom(2048)[1])
found = set()
if mode == "who":
    found = {f"{word.decode()} {at[0]}" for word, at in ask(args[0], int(args[1]), b"who is there?", args[2] if args[2:] else None)}
if mode == "ssdp":
    for text, at in ask("239.255.255.250", 1900, SSDP, args[0]):
        found |= {line.split(b":", 1)[1].strip().decode() for line in text.split(b"\r\n") if line.lower().startswith(b"location:")}
print("\n".join(sorted(found)))
sys.exit(not found)
