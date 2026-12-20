// Copies only the public website files into dist/ for Cloudflare Pages.
// Mirrors the exclusions of the main GitHub Pages publish workflow.
import fs from "node:fs";
import path from "node:path";

const out = "dist";
const skipTop = new Set([".git", ".github", "android-phone", "android-tv", "cloudflare", "scripts", "windows-app", "node_modules", "_site", "dist"]);
const skipExt = new Set([".zip", ".md", ".py"]);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

function copy(src, dest) {
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (src === "." && skipTop.has(entry.name)) continue;
    if (entry.name === ".git") continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copy(from, to);
    } else if (!skipExt.has(path.extname(entry.name).toLowerCase())) {
      fs.copyFileSync(from, to);
    }
  }
}

copy(".", out);
fs.writeFileSync(path.join(out, ".nojekyll"), "");
console.log("Built beta site into", out);
