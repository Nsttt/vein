/** What holds for the page in web/example, which people copy. It has the same node behind it as the console. */
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
import { person, signIn } from "./kit.ts";
export { noConsoleErrors, noHttpErrorCodes, noUncaughtExceptions, noUnhandledPromiseRejections } from "@antithesishq/bombadil/browser/defaults/properties";
export { wellFormed } from "./kit.ts";

// Who is not signed in any more gets the login of the console, and comes back from there.
const foreign = extract(({ document, window }) => window.location.pathname === "/" ? document.querySelectorAll("img, b").length : 0);
export const namesAreText = always(() => foreign.current === 0);

export const somebody = person(30, { own: [signIn], away: on => on.href === "/console/" });
