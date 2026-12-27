# Every member has the full list of members, up to 1024

**Replaced by [0007](0007-each-member-gets-its-part-of-the-list.md)** for networks that hide their members. All others are as it says here, and the limit is the same for both so far.

Each member of a network holds the certificates of all others, so everybody sees everybody, and a network has at most 1024 members. In return a member knows without asking
who belongs, who has which IP address and who was put out, also while the controller is off. That fits small teams, and Vein 1.0 stays with it.

Networks with more members, or with members that do not see each other, wait until somebody needs one. They need
[a design of their own](../CERTIFICATES.md#networks-that-hide-their-members), and nothing is built ahead for them. One thing was: up to config version 4
each certificate had a signature of its own, for the day when a member has to prove alone that it belongs. Nothing checked it, since the head vouches for all certificates, so it is gone.

## Considered options

- **Keep the limit, and change the format now so that larger networks fit in later.** We would guess what they need, and carry it along until then.
- **Certificates that members show each other,** as ZeroTier has them. Then putting somebody out needs a list of its own that reaches everybody, or certificates that
  end all the time.
