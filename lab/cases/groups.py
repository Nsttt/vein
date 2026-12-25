#!/usr/bin/env python3
"""Sends and counts multicast frames, for lab/cases/groups.sh. Runs inside a machine of the lab.

  groups.py join4 IFACE GROUP          listens to an IPv4 group until it is killed
  groups.py join6 IFACE GROUP          the same for IPv6
  groups.py joinmac IFACE MAC          the same for any group of Ethernet
  groups.py watch IFACE FILE           writes "TIME DESTINATION TEXT" for each frame of ours that arrives. It joins nothing
  groups.py send IFACE MAC TEXT COUNT SECONDS
  groups.py answer IFACE COUNT         joins 239.7.20.1 and on, and answers there whoever asks there, at once
  groups.py ask IFACE COUNT            joins one of these after the other, asks in it at once, and prints how often it was answered
"""
import socket
import struct
import sys
import time

KIND = 0x88B5  # for experiments, IEEE 802


def mac_bytes(text):
    return bytes(int(x, 16) for x in text.split(":"))


def program(iface):
    """A socket that sends to groups at the interface `iface`, and does not hear itself."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("", 7060))
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_LOOP, 0)
    s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, struct.pack("4s4si", bytes(4), bytes(4), iface))
    return s


def join(s, iface, group):
    s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, struct.pack("4s4si", socket.inet_aton(group), bytes(4), iface))


def answer(iface, count):
    s = program(iface)
    s.setsockopt(socket.IPPROTO_IP, 8, 1)  # IP_PKTINFO: the group that somebody asked in
    for k in range(1, count + 1):
        join(s, iface, f"239.7.20.{k}")
    print("ready", flush=True)
    while True:
        _, about, _, _ = s.recvmsg(2000, 64)
        s.sendto(b"here", (socket.inet_ntoa(about[0][2][8:12]), 7060))


def ask(iface, count):
    good = 0
    for k in range(1, count + 1):
        with program(iface) as s:
            s.settimeout(0.5)
            join(s, iface, f"239.7.20.{k}")
            s.sendto(b"who", (f"239.7.20.{k}", 7060))
            try:
                good += s.recv(100) == b"here"
            except socket.timeout:
                pass
        # The next one is another program at another moment, not one more of a burst.
        time.sleep(0.2)
    print(f"{good} of {count}")


def main():
    what, iface = sys.argv[1:3]
    index = socket.if_nametoindex(iface)
    if what in ("answer", "ask"):
        return {"answer": answer, "ask": ask}[what](index, int(sys.argv[3]))
    if what == "join4":
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, struct.pack("4s4si", socket.inet_aton(sys.argv[3]), bytes(4), index))
    elif what == "join6":
        s = socket.socket(socket.AF_INET6, socket.SOCK_DGRAM)
        s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_JOIN_GROUP, struct.pack("16si", socket.inet_pton(socket.AF_INET6, sys.argv[3]), index))
    elif what == "joinmac":
        s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, 0)
        mac = mac_bytes(sys.argv[3])
        # SOL_PACKET, PACKET_ADD_MEMBERSHIP, PACKET_MR_MULTICAST.
        s.setsockopt(263, 1, struct.pack("iHH8s", index, 0, len(mac), mac))
    elif what == "watch":
        # Only frames of this kind, so that the system does not take the interface for one that wants everything.
        s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(KIND))
        s.bind((iface, KIND))
        with open(sys.argv[3], "w", buffering=1) as out:
            while True:
                f, at = s.recvfrom(4096)
                if at[2] == 4:  # PACKET_OUTGOING
                    continue
                print(f"{time.time():.3f}", f[:6].hex(":"), f[14:].split(b"\0")[0].decode(), file=out)
    elif what == "send":
        s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW)
        s.bind((iface, 0))
        with open(f"/sys/class/net/{iface}/address") as own:
            head = mac_bytes(sys.argv[3]) + mac_bytes(own.read().strip()) + struct.pack(">H", KIND)
        for _ in range(int(sys.argv[5])):
            s.send((head + sys.argv[4].encode()).ljust(60, b"\0"))
            time.sleep(float(sys.argv[6]))
        return
    print("ready", flush=True)
    time.sleep(3600)


main()
