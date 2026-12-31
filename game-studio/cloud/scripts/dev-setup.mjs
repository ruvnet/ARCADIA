#!/usr/bin/env node
/**
 * One-time local setup:
 *   1. creates .dev.vars (git-ignored) from .dev.vars.example with a random, throwaway
 *      session-signing key, if the file does not exist yet;
 *   2. applies the D1 migrations to the local simulator.
 *
 * Nothing here talks to Cloudflare or needs an account.
 */

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const devVars = path.join(root, ".dev.vars");
/** Must match LOCAL_D1_ID in cloudflare.config.ts. */
const LOCAL_D1_ID = "00000000-0000-4000-8000-0000000000d1";

if (existsSync(devVars)) {
	console.log(".dev.vars already exists; leaving it alone.");
} else {
	const template = readFileSync(path.join(root, ".dev.vars.example"), "utf8");
	const filled = template
		.replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET="${randomBytes(32).toString("hex")}"`)
		.replace(/^AI_PROVIDER_KEY=.*$/m, 'AI_PROVIDER_KEY="local-mock-key"');
	writeFileSync(devVars, filled, { mode: 0o600 });
	console.log("Created .dev.vars with a random local session key (git-ignored; never deploy it).");
}

console.log("Applying D1 migrations to the local simulator ...");
const result = spawnSync(process.execPath, [path.join(root, "scripts", "cf.mjs"), "d1", "migrations", "apply", LOCAL_D1_ID, "--local"], {
	cwd: root,
	stdio: "inherit",
	// CI=true makes cf answer its own confirmation prompt instead of waiting for input.
	env: { ...process.env, CI: "true" },
});
if (result.status !== 0) {
	console.error("Applying migrations failed.");
	process.exit(result.status ?? 1);
}
console.log("\nReady. Run:\n  npm run dev     # mock upstreams on 127.0.0.1:8799 and the API on http://127.0.0.1:8787\n  npm run smoke   # in another terminal: drives the running API through the SDK");
