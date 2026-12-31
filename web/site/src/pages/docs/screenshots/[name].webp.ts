// Opening a full-size screenshot is a navigation. Serve it within the app's scope
// as well as at the original address used by the packaged Markdown.
import type { APIRoute } from "astro";
import { readFileSync, readdirSync } from "node:fs";
import { basename } from "node:path";

export const getStaticPaths = () => readdirSync("public/screenshots")
  .filter(file => file.endsWith(".webp"))
  .map(file => ({ params: { name: basename(file, ".webp") }, props: { file } }));

export const GET: APIRoute = ({ props }) =>
  new Response(readFileSync(`public/screenshots/${props.file}`), { headers: { "Content-Type": "image/webp" } });
