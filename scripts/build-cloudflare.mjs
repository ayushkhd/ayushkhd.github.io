import "./validate-side-events.mjs";

import { cp, copyFile, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const outputDirectory = path.join(repositoryRoot, ".cloudflare-dist");

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(outputDirectory, { recursive: true });

for (const file of ["index.html", "robots.txt", "sitemap.xml"]) {
  await copyFile(
    path.join(repositoryRoot, file),
    path.join(outputDirectory, file),
  );
}

for (const directory of ["assets", "hacker-summer-camp-events"]) {
  await cp(
    path.join(repositoryRoot, directory),
    path.join(outputDirectory, directory),
    { recursive: true },
  );
}

console.log("Built a public-only Cloudflare asset bundle.");
