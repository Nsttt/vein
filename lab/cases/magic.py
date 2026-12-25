"""Wake-on-LAN for lab/cases/wake.sh.
  magic.py sleep INTERFACE [MAC]  a network card of a machine that is off: says each magic packet for its own MAC, in whatever frame it
                                  comes. With MAC it looks for that one
  magic.py wake MAC ADDRESS       an ordinary Wake-on-LAN tool: sends the packet to a broadcast address by UDP
"""
import socket, sys

if sys.argv[1] == "wake":
    mac = bytes.fromhex(sys.argv[2].replace(":", ""))
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
    s.sendto(b"\xff" * 6 + mac * 16, (sys.argv[3], 9))
    sys.exit()
name = sys.argv[2]
mac = bytes.fromhex((sys.argv[3] if sys.argv[3:] else open(f"/sys/class/net/{name}/address").read().strip()).replace(":", ""))
s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(3))
s.bind((name, 0))
print("asleep", flush=True)
while True:
    frame, at = s.recvfrom(9000)
    # What this machine sends itself does not wake it.
    if at[2] != socket.PACKET_OUTGOING and (b"\xff" * 6 + mac * 16) in frame:
        print("woken by", frame[6:12].hex(":"), frame[12:14].hex(), flush=True)
