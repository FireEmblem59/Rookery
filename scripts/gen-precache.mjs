// Writes precache.json (the list of app files the service worker stores at install so the app boots offline).
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs"; import { join } from "node:path";
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = ["./", "index.html", "manifest.webmanifest", "icon.svg", ...walk("css"), ...walk("js"), ...(existsSync("assets") ? walk("assets") : [])].map(f => f.replaceAll("\\", "/"));
writeFileSync("precache.json", JSON.stringify({ version: Date.now().toString(36), files }, null, 1));
console.log(`precache.json: ${files.length} files`);
