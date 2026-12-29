# One controller for each network

One node, the controller, signs the settings and the members of a network. While it is off the network goes on, but nothing about it can change. We keep it that way
on purpose: several controllers would have to agree with each other, and every member would have to know whom to believe when they do not. That is a lot of machinery
for the small teams that Vein is made for.

So a network has to survive the loss of its controller in another way: with a [backup](../CERTIFICATES.md#replace-a-controller) if the machine breaks, or with a
[handover](../CERTIFICATES.md#another-controller-for-a-network) if the key was lost or stolen. Both have to be made ready before that. Nobody should find out too
late that they have neither, so the page and the commands have to say it for as long as it is so.

## Considered options

- **Several controllers at once.** Changes would go on while one of them is off. It needs an agreement between them in the core of the protocol, and a member that is cut
  off from some of them could hear two truths.
- **No network without a handover key.** Nobody would lose one by accident. But the first network would take another step, and a file to keep safe, before anything works.
