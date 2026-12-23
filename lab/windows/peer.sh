#!/bin/bash
# The other end for a test of the Windows client: a heart and a second member in a small container on a Proxmox host.
# HOST=ADDRESS peer.sh up BIN | down | run COMMAND...
# It creates one container, with number 9797 and tag vein-test, and `down` removes a container only if it has both.
ID=9797
: "${HOST:?set it to the Proxmox host}"
on() { ssh -o BatchMode=yes -o ConnectTimeout=8 "root@$HOST" "$@"; }
case $1 in
up)
  on "set -e; ! pct status $ID >/dev/null 2>&1 || { echo 'number $ID is taken'; exit 1; }
    pct create $ID local:vztmpl/debian-12-standard_12.7-1_amd64.tar.zst --hostname vein-peer --tags vein-test --unprivileged 1 \
      --cores 4 --memory 1024 --swap 0 --rootfs local-zfs:4 --net0 name=eth0,bridge=vmbr0,ip=dhcp --dev0 /dev/net/tun --onboot 0 >/dev/null
    pct start $ID
    for i in \$(seq 40); do pct exec $ID -- ip -4 route | grep -q default && break; sleep 0.5; done
    cat >/tmp/vein-test-bin; pct push $ID /tmp/vein-test-bin /usr/local/bin/vein --perms 755; rm -f /tmp/vein-test-bin
    pct exec $ID -- bash -c 'apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends iperf3 iputils-ping python3 dnsmasq-base tcpdump' >/dev/null 2>&1
    pct exec $ID -- ip -br -4 addr show eth0" <"$2" ;;
run) shift; on pct exec $ID -- env PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin $(printf '%q ' "$@") ;;
push) on "cat >/tmp/vein-test-file && pct push $ID /tmp/vein-test-file $3 --perms 755; rm -f /tmp/vein-test-file" <"$2" ;;
down)
  on "pct config $ID 2>/dev/null | grep -q '^tags: vein-test' || { echo 'no container of ours'; exit 0; }
    pct stop $ID; pct destroy $ID --purge" | tail -1 ;;
esac
