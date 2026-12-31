#!/usr/bin/env node
/**
 * Local development in one command: starts the mock upstreams (stand-ins for Claude
 * and Pulse) and then the API with `cf dev`. Nothing leaves the machine.
 *
 *   node scripts/dev.mjs                 mock on 127.0.0.1:8799, API on 127.0.0.1:8787
 *   node scripts/dev.mjs --no-mock       API only (set ARCADIA_AI_UPSTREAM_URL / ARCADIA_PULSE_MCP_URL yourself)
 *   node scripts/dev.mjs --host 0.0.0.0  reachable from other devices on the local network
 *
 * Environment: ARCADIA_PORT (8787), ARCADIA_MOCK_PORT (8799).
 */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMockUpstreams } from "./mock-upstreams.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const index = args.indexOf(name);
	return index !== -1 && args[index + 1] ? args[index + 1] : fallback;
};
const port = flag("--port", process.env.ARCADIA_PORT ?? "8787");
const host = flag("--host", "127.0.0.1");

let mock = null;
if (!args.includes("--no-mock")) {
	mock = await startMockUpstreams({ port: Number(process.env.ARCADIA_MOCK_PORT ?? 8799) });
	console.log(`mock upstreams on ${mock.origin}`);
}

const api = spawn(process.execPath, [path.join(here, "cf.mjs"), "dev", "--port", port, "--host", host], { stdio: "inherit" });
let stopping = false;
const stop = (signal) => {
	if (stopping) return;
	stopping = true;
	api.kill(signal);
};
process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
api.on("exit", async (code) => {
	await mock?.close();
	process.exit(stopping ? 0 : (code ?? 1));
});
