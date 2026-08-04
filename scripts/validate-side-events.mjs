import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pageDir = resolve(repoRoot, "hacker-summer-camp-events");
const homeHtml = readFileSync(resolve(repoRoot, "index.html"), "utf8");
const html = readFileSync(resolve(pageDir, "index.html"), "utf8");
const bundle = readFileSync(resolve(pageDir, "assets/index-eeac2e71.js"), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function documentMetaContent(document, attribute, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return document.match(new RegExp(`<meta\\s+${attribute}="${escaped}"\\s+content="([^"]+)"`))?.[1];
}

function metaContent(attribute, name) {
  return documentMetaContent(html, attribute, name);
}

for (const reference of html.matchAll(/(?:src|href)="(\.\/[^"?#]+)[^\"]*"/g)) {
  assert(existsSync(resolve(pageDir, reference[1])), `Missing local asset: ${reference[1]}`);
}

const ogImage = metaContent("property", "og:image");
const twitterImage = metaContent("name", "twitter:image");
assert(ogImage?.endsWith("/og-image.png"), "Open Graph image must use the PNG thumbnail");
assert(twitterImage === ogImage, "Open Graph and Twitter thumbnails must match");
assert(metaContent("property", "og:image:type") === "image/png", "Incorrect OG image MIME type");
assert(metaContent("property", "og:image:alt"), "Missing OG image alt text");
assert(metaContent("name", "twitter:image:alt"), "Missing Twitter image alt text");

const png = readFileSync(resolve(pageDir, "og-image.png"));
assert(png.subarray(1, 4).toString("ascii") === "PNG", "Invalid PNG signature");
const pngWidth = png.readUInt32BE(16);
const pngHeight = png.readUInt32BE(20);
assert(Number(metaContent("property", "og:image:width")) === pngWidth, "OG width does not match PNG");
assert(Number(metaContent("property", "og:image:height")) === pngHeight, "OG height does not match PNG");

const csp = metaContent("http-equiv", "Content-Security-Policy");
for (const directive of [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "connect-src 'self'",
  "form-action 'none'",
]) {
  assert(csp?.includes(directive), `CSP is missing: ${directive}`);
}
assert(metaContent("name", "referrer") === "no-referrer", "Referrer policy must be no-referrer");

assert(!bundle.includes("r<=n&&(r=n+120)"), "Overnight calendar regression detected");
assert(bundle.includes("r<n?r+=1440:r===n&&(r=n+120)"), "Expected overnight calendar handling is missing");
assert(bundle.includes('role:"status","aria-live":"polite"'), "Dynamic result count is not announced");
assert(bundle.includes('l.jsx("legend",{children:Su[s]})'), "Filter legends must be direct fieldset children");

const eventCount = [...bundle.matchAll(/id:"e\d+",event_name:/g)].length;
const listedCount = Number(bundle.match(/side_event_count:(\d+)/)?.[1]);
const reviewedCount = Number(bundle.match(/source_rows_reviewed:(\d+)/)?.[1]);
const excludedCount = Number(bundle.match(/official_rows_excluded:(\d+)/)?.[1]);
const duplicateCount = Number(bundle.match(/duplicates_removed:(\d+)/)?.[1]);
assert(eventCount === listedCount, `Bundle has ${eventCount} events but metadata lists ${listedCount}`);
assert(reviewedCount - excludedCount - duplicateCount === listedCount, "Dataset count equation is inconsistent");

const rsvpValues = [...bundle.matchAll(/rsvp_url:"([^"]*)"/g)].map((match) => match[1]).filter(Boolean);
const rsvpUrls = rsvpValues.filter((value) => value !== "No link found in source data");
for (const value of rsvpUrls) {
  const url = new URL(value);
  assert(url.protocol === "https:", `Non-HTTPS RSVP URL: ${value}`);
  assert(!/%0d|%0a/i.test(value), `Encoded newline in RSVP URL: ${value}`);
  for (const parameter of url.searchParams.keys()) {
    assert(!/^(?:_ga|_gac|mkt_tok|utm_.+|ref|tk)$/i.test(parameter), `Tracking or access parameter ${parameter} in ${value}`);
  }
}

assert(!/target:"_blank"(?!,rel:"noopener noreferrer(?: nofollow)?")/.test(bundle), "A new-tab link lacks opener protection");
assert(html.includes("./assets/hardening.css"), "Mobile hardening stylesheet is not loaded");
assert(bundle.includes('className:"parent-site-link",href:"/"'), "Parent-site navigation is missing");
assert(
  bundle.includes("Privacy-first aggregate analytics; no accounts or database."),
  "SIDECHANNEL analytics disclosure is missing",
);
assert(!bundle.includes("No tracking, no accounts, no database."), "Stale no-tracking claim remains");

const homeOgImage = documentMetaContent(homeHtml, "property", "og:image");
const homeTwitterImage = documentMetaContent(homeHtml, "name", "twitter:image");
assert(homeOgImage === "https://ayushkhd.com/assets/photo.jpg", "Homepage OG image is missing or incorrect");
assert(homeTwitterImage === homeOgImage, "Homepage Open Graph and Twitter images must match");
assert(existsSync(resolve(repoRoot, "assets/photo.jpg")), "Homepage social image is missing");
assert(documentMetaContent(homeHtml, "name", "referrer") === "no-referrer", "Homepage referrer policy must be no-referrer");

console.log(`Validated ${listedCount} side events, ${rsvpUrls.length} HTTPS RSVP URLs, and ${pngWidth}x${pngHeight} social metadata.`);
