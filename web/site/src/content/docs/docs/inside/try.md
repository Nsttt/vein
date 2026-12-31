---
title: Linux namespace lab
description: Run a heart and two nodes in separate network namespaces on a single Linux machine.
---

This runs three machines inside one Linux machine, as network namespaces. Run it as root, in the directory with the
`vein` you built. On real machines the `vein` commands are the same, without the first two blocks.

Make the machines `heart`, `alice` and `bob`, on one bridge:

```sh
ip link add demo type bridge
ip link set demo up
i=1
for m in heart alice bob; do
  ip netns add $m
  ip link add demo-$m type veth peer name eth0 netns $m
  ip link set demo-$m master demo up
  ip -n $m link set lo up
  ip -n $m link set eth0 up
  ip -n $m addr add 198.51.100.$i/24 dev eth0
  i=$((i + 1))
done
```

A shorthand to run vein on one of them:

```sh
vein() { ip netns exec $1 ./vein --dir /tmp/demo/$1 "${@:2}"; }
```

Start a heart. The others meet through it, so it needs an address they can all reach. They know it by its key.

```sh
vein heart up --serve-heart &
sleep 1
KEY=$(vein heart id | awk '/^key/ {print $2}')
vein alice up --heart $KEY@198.51.100.1:9797 &
vein bob up --heart $KEY@198.51.100.1:9797 &
sleep 2
```

Alice makes a network. That makes her its controller: she decides who is in it. Then both ask to join.

```sh
NET=$(vein alice net new lan 10.77.0.0/24)
vein alice join $NET
vein bob join $NET
sleep 4
vein alice net members lan
```

Both are pending. Approve them, and give Bob a name:

```sh
ALICE=$(vein alice id | awk '/^address/ {print $2}')
BOB=$(vein bob id | awk '/^address/ {print $2}')
vein alice net approve lan $ALICE
vein alice net approve lan $BOB 10.77.0.50
vein alice net name lan $BOB bob
sleep 3
vein bob networks
```

Now they share a switch:

```sh
ip netns exec alice ping -c 3 10.77.0.50
vein alice peers
```

`peers` says `direct` when packets go straight to the other machine, and `relayed` when they go through the heart.
`vein alice path ADDRESS` says why, and what would help.

Block a port for everyone, and look at the rules:

```sh
echo 'drop tcp dport 23' > rules.txt
vein alice net rules lan rules.txt
vein alice net rules lan
```

Clean up:

```sh
for m in heart alice bob; do
  kill $(ip netns pids $m)
  ip netns del $m
done
ip link del demo
rm -r /tmp/demo rules.txt
```
