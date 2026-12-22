FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends clang lld llvm ca-certificates iproute2 iputils-ping iputils-arping iperf3 tcpdump iptables nftables wireguard-tools ethtool procps python3 socat netcat-openbsd jq dnsmasq-base isc-dhcp-client strace bridge-utils git curl bc valgrind && rm -rf /var/lib/apt/lists/*
