/** What holds for the demo, in which the engine runs as WebAssembly. */
import { always } from "@antithesishq/bombadil";
import { extract } from "@antithesishq/bombadil/browser";
import { person } from "./kit.ts";
export { noConsoleErrors, noHttpErrorCodes, noUncaughtExceptions, noUnhandledPromiseRejections } from "@antithesishq/bombadil/browser/defaults/properties";
export { typedTextStays, wellFormed } from "./kit.ts";

const fault = extract(({ document }) => { const e = document.getElementById("fault"); return e && !e.hidden ? e.innerText : ""; });
/** The page shows this when the engine has stopped. */
export const engineRuns = always(() => fault.current === "");

const text = extract(({ document }) => /\b(NaN|undefined|Infinity|\[object \w+\])/.exec(document.body.innerText)?.[0] ?? "");
export const numbersAreNumbers = always(() => text.current === "");

export const somebody = person(30);
