import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, readdirSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../release");
const executable = process.platform === "win32"
  ? path.join(root, "win-unpacked/PlayGuard.exe")
  : path.join(root, readdirSync(root).find((name) => name === "mac" || name === "mac-arm64"), "PlayGuard.app/Contents/MacOS/PlayGuard");
const data = mkdtempSync(path.join(os.tmpdir(), "playguard-smoke-"));
const child = spawn(executable, [`--user-data-dir=${data}`], { stdio: "inherit", env: { ...process.env, PLAYGUARD_SMOKE: "1", PLAYGUARD_SMOKE_DATA: data, HUB_PORT: String(18000 + Math.floor(Math.random() * 10000)) } });
const timeout = setTimeout(() => { child.kill(); process.exitCode = 1; }, 120_000);
child.on("error", (error) => { clearTimeout(timeout); console.error(error); process.exitCode = 1; });
child.on("exit", (code) => { clearTimeout(timeout); rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); process.exitCode = code === 0 ? 0 : 1; });
