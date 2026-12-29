# Each member gets its part of the list

This replaces [0002](0002-every-member-has-the-full-list.md) for networks that hide their members.

A network can hide its members from each other. Then a member has the certificates of those that the rules let it talk to, and of nobody else. The controller still
signs once for each change. All other networks stay as they were: everybody has the whole list. New networks that are closed hide their members from the start, since whoever says what may pass has
said who has to do with whom.

We wanted to wait until somebody needs this. Two things speak against that. A guest who may use one printer gets the names, keys and IP addresses of all machines, and can
have each of them tell its address on the internet, whatever the rules say. That is as bad with five machines as with five thousand. And there is a limit of 1024 members only
because each change goes to everybody. When it goes to those who see the member that changed, what counts is how many one machine sees, and not how large the network is.

So a network that hides its members can have 16,384 of them, as long as each sees 1024 others on average. That is the old limit in other words: where 1024 members all see all, each sees that many. A change that would show more machines to each
other is refused then. Nothing else is, and above all not that somebody is revoked.

Who sees whom follows from the rules, and is no list of its own. Two lists that say almost the same would soon contradict each other.

It has a price. While the controller is out of reach, members can pass on less to each other, since each knows less. And a controller that is lost, without a
[backup](../CERTIFICATES.md#replace-a-controller), can only be followed by a member that has the whole list. So whoever makes no backups has to give one member that right.
[CERTIFICATES.md](../CERTIFICATES.md#networks-that-hide-their-members) has the design.

## Considered options

- **Certificates that members show each other,** as ZeroTier has them. A member then holds almost nothing, and a network can have any size. But nobody is hidden, since members
  find each other by asking. Whoever is revoked still has a certificate that was good a moment ago. That takes a list of its own, or certificates that end all the time, and
  those cut off whoever cannot reach the controller for a while. And nodes would have to answer the handshakes of strangers.
- **A higher limit, and nothing else.** A list of 16,384 members works. But with 10,000 of them the controller sends 175 MB for each change, and everybody still sees everybody.
- **A member asks when it needs somebody.** While the controller is off nobody could answer.
- **The operator says who sees whom.** One more thing to set for each group, and to keep in step with the rules.
