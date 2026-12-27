# The engine has parts that the compiler keeps apart

What a node knows of a peer was one record with more than a hundred fields, and any function of the engine could write into each of them. So whoever changed one thing had to
know all the others, and a mistake showed in a simulation, if it showed at all.

Now the engine has four parts, for sessions, paths, hearts and networks. Each has a name space of its own, and keeps what it knows of a peer in types whose fields are
private to it. In Blood everybody in a package may read such a field, and only its own name space may write it. So the engine still looks at whatever it needs to decide
something, and then calls a function of the part that says what has happened: this path has answered, a heart does not know that peer. What belongs to one thing, such as how a second
path earns its place, is in one file, and has tests that need no network around them.

What several parts have to do with stays in the engine itself, in the name space `vein`: which heart to take, whether a place lies inside one of our networks, what goes
out after a session has begun.

## Considered options

- **Folders and care.** That is what we had. The folders said what belongs together, and nothing stopped anybody who was in a hurry or saw only a piece of the code.
- **A package for each part.** Then nobody could read the fields of another part either. The engine looks at several parts for each packet, so all of that would need functions as
  well, which add nothing.
- **Parts that send each other messages.** Each could be read by itself. But what happens in one step now, in an order that is easy to follow, would become many steps, and which
  one comes first would matter.
