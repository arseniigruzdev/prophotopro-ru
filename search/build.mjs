// Builds the Pagefind index at Docker build time.
// Pages live in site/_pages/<hash>.html and are mapped to public URLs by
// exact-match locations in nginx.conf, so the index is fed URL + HTML pairs.
import { readFile } from "node:fs/promises";
import * as pagefind from "pagefind";

const [, , confPath = "nginx.conf", siteDir = "site", outDir = "site/pagefind"] = process.argv;
const conf = await readFile(confPath, "utf8");
const re = /^location = "([^"]+)" \{ try_files (\/_pages\/[0-9a-f]+\.html) =404; \}/gm;

const { index } = await pagefind.createIndex({
  rootSelector: "main",
  excludeSelectors: ["nav", "aside", "form", ".date", ".breadcrumbs", "script", "style"],
  forceLanguage: "ru",
});

let added = 0, skipped = 0;
for (const [, url, file] of conf.matchAll(re)) {
  if (/\/page\/\d+$/.test(url)) { skipped++; continue; } // pagination duplicates listings
  const content = await readFile(siteDir + file, "utf8");
  const { errors } = await index.addHTMLFile({ url, content });
  if (errors.length) { console.error(url, errors); process.exitCode = 1; }
  added++;
}
await index.writeFiles({ outputPath: outDir });
await pagefind.close();
console.log(`Pagefind: indexed ${added} pages (skipped ${skipped} pagination pages) -> ${outDir}`);
if (added < 100) { console.error("Too few pages indexed"); process.exit(1); }
