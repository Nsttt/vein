# WireGuard's packets, without WireGuard's apps

From outside a session of Vein looks exactly like one of WireGuard: the same handshake and the same packets. We took them because they are proven, and because we can check
ours against the WireGuard in the Linux kernel. What is inside is our own: Ethernet frames, and messages about paths and networks. So a WireGuard app cannot join a network,
although it may look as if it could. Working together with other VPNs is no goal of Vein.

## Considered options

- **A member that lets devices with a WireGuard app in.** Phones would need no app of ours. But that member could read everything such a device sends, and the device would
  be cut off whenever the member is off. Phones have [an app](../ANDROID.md) instead.
- **ZeroTier's protocol beside ours.** Two protocols to keep safe, and one of them would change when somebody else wants it to.
