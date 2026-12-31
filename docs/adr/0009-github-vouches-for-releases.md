# GitHub vouches for releases, and no key of ours

Up to 0.2.1 a person signed the list of each release, with a key that GitHub never had, and with a second one that a quantum computer is not known to break. Now nobody does. GitHub builds the packages, publishes them, and
keeps a proof of which commit each of them was built from.

The keys were there for the day when somebody takes over the account at GitHub. They no longer did much on that day. Cloudflare builds the site from the repository, with a login that may change it. So whoever can push to the repository can
also change the scripts that install Vein, and the keys in them. What was left were machines that had Vein already, and people who typed `vein check`.

That had a price each time. Every release needed a person with two keys. The list had to be signed again every two months, or nobody could install Vein with one command any more. And somebody had to keep two more keys in another place for the day when the first are
lost. One person does all that here. A step that is easy to forget and stops everybody is a danger of its own.

It is as good as the account at GitHub, and no better. A machine that has Vein cannot tell a release of somebody who has taken that over from one of ours. Nothing installs itself, so nobody gets it without doing something. The proof names the commit, and the packages for
Linux and Windows come out the same when somebody builds that commit again.

The rule that nothing new may trust a key of today alone is about what nodes say to each other. This is an exception: the proof of GitHub is made with keys of today. It is made anew for each release, so changing the way later costs nothing.

The app for Android keeps its key, since Android wants one. The signatures in networks, and of the lists of hearts, have nothing to do with this.

## Considered options

- **Keep the signature and have GitHub make it.** Then the key is where everything else is, and says no more than the proof of GitHub does. We would still have to look after it.
- **Keep it, and build the site somewhere else.** Then the keys would mean something for new machines again. Somebody would have to publish the site by hand, and every release would still need that person.
- **Sign the list without a last day.** Nobody would have to sign it again, and somebody could show a machine the same old release for ever.
