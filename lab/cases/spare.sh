#!/bin/bash
# The controller breaks, and another machine goes on from an encrypted backup of it. The backup is older than the last change, and nothing of that is lost.
# Members do nothing. Then somebody switches the old controller on again, beside the new one: it notices, and changes nothing.
LAB=${LAB:-spare}; . "$(dirname "$0")/../lib.sh"; trap finish EXIT
backbone
nat gw1 11; nat gw2 12; nat gw3 13
behind alice gw1 2; behind bob gw2 2; behind carol gw3 2
member alice 1; member bob 2
CTL=$(address_of ctl); CAROL_IP=10.77.0.3

# Another machine, which runs no node.
check "the owner makes a key for backups" owner backup init
KEY=$(sed -n 's/.*vein backup key //p' "$STATE/last")
check "in a file that only they can read" [ "$(stat -c %a "$STATE/owner/backup.key")" = 600 ]
refute "the controller does not take the secret one" vein_in ctl backup key "$(tail -1 "$STATE/owner/backup.key")"
check "it takes the public one" vein_in ctl backup key "$KEY"
backups() { ls "$STATE"/ctl/backups/*.age; }
check "and makes a backup at once" wait_for 5 backups
BACKUP=$(backups | tail -1); cp "$BACKUP" "$STATE/owner/"; BACKUP=$STATE/owner/$(basename "$BACKUP")
opens() { python3 "$(dirname "$0")/../vectors/age.py" "$BACKUP" "$STATE/owner/backup.key" | tar -tf - >"$STATE/names" && grep -q "^hosted/$NET.json$" "$STATE/names" && grep -q '^identity$' "$STATE/names" && ! grep -qE 'token|port|vein.conf' "$STATE/names"; }
check "a program that is not ours opens it with the secret key, and has the network" opens
# Words that are long enough not to turn up in random bytes: three letters did, once in some hundred runs.
refute "nobody reads it without that" grep -qaE "\"name\"|$NET|hosted|identity" "$BACKUP"

# Something changes after the backup.
member carol 3
background talk bob ping -D -i0.1 $CAROL_IP
TALK=$LAST_PID
newest() { network_says bob netconfRevision; }
sleep 2; LAST=$(newest)
crash ctl

public spare 4
node spare --heart "$HEART"
wait_for 5 vein_in spare status
START=$(seconds)
check "another machine restores the backup while it runs" vein_in spare backup restore "$BACKUP" "$STATE/owner/backup.key"
is_ctl() { vein_in spare status --json | grep -q "\"address\":\"$CTL\""; }
check "and is the controller a moment later" wait_for 10 is_ctl
echo "      $(since "$START") s after the command"
behind_it() { vein_in spare net rival "$NET" | tee "$STATE/rival" | grep -q "Approved carol"; }
check "it hears from a member that somebody came after the backup, and says who" wait_for 60 behind_it
echo "      $(since "$START") s after the command"
sed 's/^/      /' "$STATE/rival"
refute "until it is told how to go on it changes nothing" vein_in spare net broadcast "$NET" off
check "carol is on the network all the same" wait_for 2 has_addresses carol 3
check "it goes on with that" vein_in spare net rival "$NET" theirs
check "and controls the network" vein_in spare net broadcast "$NET" off
newer_than() { [ "$(network_says "$1" netconfRevision)" -gt "$2" ]; }
for m in alice bob carol; do check "$m follows, and has done nothing for it" wait_for 65 newer_than $m "$LAST"; done
kill -INT "$TALK"; wait "$TALK"
check "bob and carol noticed nothing" unbroken "$STATE/talk"
sed 's/^/      /' "$STATE/last"

# The old one was only without power.
LAST=$(newest)
node ctl --heart "$HEART"
wait_for 5 vein_in ctl status
START=$(seconds)
stopped() { vein_in ctl net rival "$NET" | grep -q "signed revision"; }
check "the old controller hears that there is another one" wait_for 90 stopped
echo "      $(since "$START") s after its start"
refute "and changes nothing" vein_in ctl net revoke "$NET" "$(address_of bob)"
says_so() { vein_in ctl status | grep -q "Another controller uses the same key"; }
check "its status says so" says_so
for m in alice bob carol; do check "$m still has what the new one signed" [ "$(network_says $m netconfRevision)" -ge "$LAST" ]; done
check "carol is still on it" pings_to bob $CAROL_IP direct carol
complete
