import { readdir, readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load, dump } from "js-yaml";

// Matrix jobs produce different latest-mac.yml files. Merge their file lists;
// silently overwriting one would break updates for half of the Macs.
export async function collectRelease(input, output) {
  const assets = new Map();
  const manifests = new Map();
  for (const dir of await readdir(input, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const name of await readdir(path.join(input, dir.name))) {
      const file = path.join(input, dir.name, name);
      if (/^latest.*\.yml$/.test(name)) {
        const doc = load(await readFile(file, "utf8"));
        const previous = manifests.get(name);
        if (previous && previous.version !== doc.version) throw new Error("Mixed release versions");
        manifests.set(name, { ...doc, files: [...(previous?.files || []), ...(doc.files || [])] });
      } else if (/\.(dmg|exe|zip|blockmap)$/.test(name)) {
        if (assets.has(name)) throw new Error(`Duplicate asset: ${name}`);
        assets.set(name, file);
      }
    }
  }
  for (const suffix of ["mac-arm64.dmg", "mac-x64.dmg", "win-x64.exe", "mac-arm64.zip", "mac-x64.zip"]) {
    if (![...assets.keys()].some((name) => name.endsWith(suffix))) throw new Error(`Missing installer/update: ${suffix}`);
  }
  if (!manifests.has("latest.yml") || !manifests.has("latest-mac.yml")) throw new Error("Missing update metadata");
  for (const [name, doc] of manifests) {
    const seen = new Set();
    doc.files = doc.files.filter((file) => { if (seen.has(file.url)) return false; seen.add(file.url); return true; });
    for (const entry of doc.files) {
      const source = assets.get(entry.url);
      if (!source) throw new Error(`${name} references missing ${entry.url}`);
      const bytes = await readFile(source);
      if (entry.size !== bytes.length || entry.sha512 !== createHash("sha512").update(bytes).digest("base64")) {
        throw new Error(`Invalid update hash or size: ${entry.url}`);
      }
    }
    if (!doc.files.length) throw new Error(`Empty update metadata: ${name}`);
    if (name === "latest-mac.yml" && !["arm64", "x64"].every((arch) => doc.files.some((f) => f.url.endsWith(`mac-${arch}.zip`)))) {
      throw new Error("Both Mac architectures must have update ZIPs");
    }
  }
  await mkdir(output, { recursive: true });
  const sums = [];
  for (const [name, source] of [...assets].sort()) {
    await copyFile(source, path.join(output, name));
    sums.push(`${createHash("sha256").update(await readFile(source)).digest("hex")}  ${name}`);
  }
  for (const [name, doc] of manifests) await writeFile(path.join(output, name), dump(doc));
  await writeFile(path.join(output, "SHA256SUMS.txt"), sums.join("\n") + "\n");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2] || !process.argv[3]) throw new Error("Usage: collect-release.mjs <artifacts> <output>");
  await collectRelease(path.resolve(process.argv[2]), path.resolve(process.argv[3]));
}
