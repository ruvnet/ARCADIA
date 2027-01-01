#!/usr/bin/env node
// Runs the project-local `cf` CLI with telemetry and background metadata fetches switched off,
// so local development stays offline. Usage: node scripts/cf.mjs <cf arguments...>
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bin = path.join(root, "node_modules", "cf", "bin", "cf");
const env = {
	...process.env,
	DO_NOT_TRACK: process.env.DO_NOT_TRACK ?? "1",
	CF_SEND_TELEMETRY: process.env.CF_SEND_TELEMETRY ?? "false",
	WRANGLER_SEND_METRICS: process.env.WRANGLER_SEND_METRICS ?? "false",
	CLOUDFLARE_CF_FETCH_ENABLED: process.env.CLOUDFLARE_CF_FETCH_ENABLED ?? "false",
};
const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { cwd: root, env, stdio: "inherit" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
