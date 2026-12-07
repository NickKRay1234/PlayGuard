#!/usr/bin/env node
// osx-sign scans all nested binaries concurrently. Queue EMFILE opens before
// loading it: isbinaryfile captures fs.open at import time (builder 26.x).
require("graceful-fs").gracefulify(require("node:fs"));
const { build } = require("electron-builder");
const { readFileSync, writeFileSync } = require("node:fs");
const path = require("node:path");
process.chdir(path.resolve(__dirname, ".."));
const signed = process.env.PLAYGUARD_SIGNED === "1";
const mac = process.platform === "darwin";
// PR trial builds still need an ad-hoc signature after Electron is repackaged.
// This mode never imports a certificate or discovers a signing identity.
if (mac && !signed) {
  for (const key of ["CSC_LINK", "CSC_KEY_PASSWORD", "CSC_NAME", "CSC_KEYCHAIN", "APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD", "APPLE_TEAM_ID"]) delete process.env[key];
  process.env.CSC_IDENTITY_AUTO_DISCOVERY = "false";
  process.env.CSC_FOR_PULL_REQUEST = "true";
}
if (signed) {
  const required = mac
    ? ["CSC_LINK", "CSC_KEY_PASSWORD", "APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD", "APPLE_TEAM_ID"]
    : ["WIN_CSC_LINK", "WIN_CSC_KEY_PASSWORD"];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Signed release requires: ${missing.join(", ")}`);
}
const pkg = JSON.parse(readFileSync("stage/package.json", "utf8"));
pkg.playguardMacUpdates = mac && signed;
writeFileSync("stage/package.json", JSON.stringify(pkg, null, 2) + "\n");
build({
  publish: "never",
  config: {
    extends: path.resolve("electron-builder.yml"),
    forceCodeSigning: signed,
    mac: { identity: signed ? undefined : "-", hardenedRuntime: signed, notarize: signed },
  },
}).catch((error) => { console.error(error); process.exitCode = 1; });
