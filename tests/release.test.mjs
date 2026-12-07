import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, rm, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { collectRelease } from "../apps/desktop/scripts/collect-release.mjs";
const require = createRequire(new URL("../apps/desktop/package.json", import.meta.url));
const { load, dump } = require("js-yaml");
async function fixture(fn) {
  const root = await mkdtemp(path.join(os.tmpdir(), "playguard-release-"));
  const input = path.join(root, "input");
  const output = path.join(root, "output");
  try {
    for (const [platform, exts] of [["mac-arm64", ["dmg", "zip"]], ["mac-x64", ["dmg", "zip"]], ["win-x64", ["exe"]]]) {
      const folder = path.join(input, platform);
      await mkdir(folder, { recursive: true });
      const files = [];
      for (const ext of exts) {
        const url = `PlayGuard-1.2.0-${platform}.${ext}`;
        const bytes = Buffer.from(`fixture ${url}`);
        await writeFile(path.join(folder, url), bytes);
        files.push({ url, size: bytes.length, sha512: createHash("sha512").update(bytes).digest("base64") });
      }
      await writeFile(path.join(folder, platform.startsWith("mac") ? "latest-mac.yml" : "latest.yml"), dump({ version: "1.2.0", files }));
    }
    await fn(input, output);
  } finally { await rm(root, { recursive: true, force: true }); }
}
test("release assembly preserves both Mac update architectures and verifies hashes", async () => fixture(async (input, output) => {
  await collectRelease(input, output);
  const manifest = load(await readFile(path.join(output, "latest-mac.yml"), "utf8"));
  assert.equal(manifest.files.length, 4);
  const sums = await readFile(path.join(output, "SHA256SUMS.txt"), "utf8");
  assert.equal(sums.trim().split("\n").length, 5);
}));
test("a partial platform failure cannot produce a release", async () => fixture(async (input, output) => {
  await unlink(path.join(input, "mac-arm64/PlayGuard-1.2.0-mac-arm64.dmg"));
  await assert.rejects(collectRelease(input, output), /Missing installer/);
}));
test("tampered downloads cannot be published with stale hashes", async () => fixture(async (input, output) => {
  await writeFile(path.join(input, "win-x64/PlayGuard-1.2.0-win-x64.exe"), "corrupt");
  await assert.rejects(collectRelease(input, output), /Invalid update hash or size/);
}));

for (const [mac, windows] of [[false, false], [true, false], [false, true], [true, true]]) {
  test(`release instructions accurately describe signing: mac=${mac}, windows=${windows}`, () => {
    const notes = execFileSync(process.execPath, ["apps/desktop/scripts/release-notes.mjs", "1.1.0"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PLAYGUARD_SIGNED: "0", PLAYGUARD_SIGNED_MAC: mac ? "1" : "0", PLAYGUARD_SIGNED_WINDOWS: windows ? "1" : "0" },
      encoding: "utf8",
    });
    assert.equal(notes.includes("macOS builds are signed and notarized."), mac);
    assert.equal(notes.includes("macOS builds have no Developer ID certificate"), !mac);
    assert.equal(notes.includes("Windows builds are signed."), windows);
    assert.equal(notes.includes("Windows builds are unsigned"), !windows);
  });
}
