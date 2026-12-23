# The app in the tray

On a desktop you use Vein from an icon in the menu bar or the tray. It shows whether this machine is connected, and it joins and
leaves networks. It does not manage networks: that is what [the container](CONSOLE.md) is for. On a server without a desktop, the
`vein` commands do the same.

## Join a network

1. Get an invite. It is one line that starts with `vein1/`. Whoever runs the network copies it from the page of the container,
   under *Add a machine*.
2. Click the icon, then *Join a network…*, and paste the invite.
3. A private network has to let your machine in. Until then the app says *Waiting for approval*, and shows the address of your
   machine for whoever has to approve it.

## What is in the menu

- **How it is.** Connected or not, and what to do if not.
- **Each network,** with its state and your address in it. In its own menu you can copy the addresses, leave the network, and say what
  it may do to this machine:

  | | |
  |---|---|
  | Set an address and routes in private ranges | on when you join. Without it this machine has no IPv4 address there |
  | Also use ranges on the public internet | whoever runs the network could then draw in traffic for public addresses they pick |
  | Send all internet traffic through the network | the machine at the other end sees where your traffic goes |
  | Look up names of the network | its name servers then answer for the names of the network |

  These count for the whole machine, so for everybody who uses it.
- **Join a network…**
- **Copy the address of this machine.**
- **Open the page of your networks.** The first time, it asks where your container is, such as `http://localhost:9798`.
- **Quit.** The icon goes away. The machine stays on its networks, since the node is a service of its own.

## Who can use it

Only people whom an administrator has allowed. The installer allows whoever installs Vein. For somebody else:

```sh
sudo vein app allow USER
```

On Windows, leave out `sudo` and use a prompt that you opened with "Run as administrator". `vein app list` shows who is allowed, and
`vein app forbid USER` takes it back.

Think about this on a machine that several people share. A network can change where the traffic of the machine goes, so whoever may
join one can do that to all the others. The same is true for every program that runs as that person. What the app can not do is
touch the networks that this machine controls, or read its keys. [API.md](API.md#the-token-of-users) says how that works.
