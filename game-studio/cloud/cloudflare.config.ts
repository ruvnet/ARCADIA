/**
 * Arcadia cloud: Cloudflare project configuration (read by `cf dev`, `cf build`,
 * `cf deploy` and by the Vitest integration).
 *
 * The configuration depends on the mode:
 *   development  `cf dev`            local simulators, dev login on, upstreams -> local mock
 *   test         `vitest`            same, with test bindings added in vitest.config.ts
 *   production   `cf build/deploy`   dev login off, everything else from ARCADIA_* variables
 *
 * Nothing in this file is a secret. Secrets are declared with `bindings.secret()` and
 * set outside the repository (`.dev.vars` locally, `cf workers secrets` when deployed).
 *
 * BEFORE A FIRST DEPLOY read README.md, section "Before a first deploy".
 */

import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

/** Reads a variable from the shell that runs `cf` (not available inside the Worker). */
const shell = (name: string): string | undefined => {
	const value = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.[name];
	return value === undefined || value === "" ? undefined : value;
};

/**
 * Identifiers used only by the local simulators. `cf d1 migrations apply --local`
 * needs a database UUID, so local development uses these fixed placeholder values.
 * They do not exist in any Cloudflare account.
 */
export const LOCAL_D1_ID = "00000000-0000-4000-8000-0000000000d1";
const LOCAL_KV_ROUTES_ID = "000000000000400080000000000000a1";
const LOCAL_KV_CACHE_ID = "000000000000400080000000000000a2";

/** Port of scripts/mock-upstreams.mjs, the stand-in for Claude and Pulse during local development. */
const MOCK_PORT = shell("ARCADIA_MOCK_PORT") ?? "8799";

/**
 * Which credentials the chat upstream needs. `cf deploy` refuses to deploy while a
 * declared secret has no value, so only the ones in use are declared:
 *   provider-key   AI_PROVIDER_KEY only (the key travels with each request)
 *   gateway-token  AI_GATEWAY_TOKEN only (the gateway holds the key: BYOK or Unified Billing)
 *   both           an authenticated gateway plus a provider key per request
 */
type AiAuth = "provider-key" | "gateway-token" | "both";

export default defineConfig(({ mode }) => {
	const local = mode === "development" || mode === "test";
	const aiAuth: AiAuth = local ? "both" : ((shell("ARCADIA_AI_AUTH") as AiAuth | undefined) ?? "provider-key");
	if (!["provider-key", "gateway-token", "both"].includes(aiAuth)) {
		throw new Error(`ARCADIA_AI_AUTH must be provider-key, gateway-token or both (got "${aiAuth}")`);
	}

	return {
		// Decide per deployment: set CLOUDFLARE_ACCOUNT_ID in the shell rather than committing an id here.
		worker: {
			name: shell("ARCADIA_WORKER_NAME") ?? "arcadia-cloud",
			entrypoint,
			compatibilityDate: "2026-12-01",
			observability: { enabled: true },
			env: {
				// --- storage ---------------------------------------------------------
				// Without an id, `cf deploy` provisions the resource. Give ids to use existing ones.
				DB: bindings.d1({ id: local ? LOCAL_D1_ID : shell("ARCADIA_D1_ID"), name: shell("ARCADIA_D1_NAME") ?? "arcadia" }),
				BUCKET: bindings.r2({ name: shell("ARCADIA_R2_BUCKET") ?? "arcadia-assets" }),
				ROUTES: bindings.kv({ id: local ? LOCAL_KV_ROUTES_ID : shell("ARCADIA_KV_ROUTES_ID") }),
				CACHE: bindings.kv({ id: local ? LOCAL_KV_CACHE_ID : shell("ARCADIA_KV_CACHE_ID") }),

				// --- auth ------------------------------------------------------------
				// The dev login (no password) is on only in the two local modes. The provider
				// additionally refuses any request that did not arrive on a local hostname.
				DEV_AUTH: bindings.text(local ? "true" : "false"),
				SESSION_SECRET: bindings.secret(),

				// --- browser access --------------------------------------------------
				// Comma-separated origins of the studio. ":*" = any port, "*." = subdomains.
				CORS_ORIGINS: bindings.text(shell("ARCADIA_CORS_ORIGINS") ?? (local ? "http://localhost:*,http://127.0.0.1:*" : "")),

				// --- chat (Claude through an AI Gateway-style upstream) -----------------
				// Production example: https://gateway.ai.cloudflare.com/v1/<ACCOUNT_ID>/<GATEWAY_ID>/anthropic/v1/messages
				AI_UPSTREAM_URL: bindings.text(shell("ARCADIA_AI_UPSTREAM_URL") ?? (local ? `http://127.0.0.1:${MOCK_PORT}/ai/v1/messages` : "")),
				// Model id as the upstream expects it. Left empty in production on purpose: the owner chooses.
				AI_MODEL: bindings.text(shell("ARCADIA_AI_MODEL") ?? (local ? "mock-claude" : "")),
				// Extra model ids a client may ask for, comma-separated. Empty = only AI_MODEL.
				AI_ALLOWED_MODELS: bindings.text(shell("ARCADIA_AI_ALLOWED_MODELS") ?? ""),
				// Provider key, sent upstream as x-api-key (see ARCADIA_AI_AUTH above).
				...(aiAuth !== "gateway-token" ? { AI_PROVIDER_KEY: bindings.secret() } : {}),
				// Token of an authenticated gateway, sent as cf-aig-authorization.
				...(aiAuth !== "provider-key" ? { AI_GATEWAY_TOKEN: bindings.secret() } : {}),

				// --- Pulse Studio (public MCP endpoint, proxied server-side) ----------
				PULSE_MCP_URL: bindings.text(
					shell("ARCADIA_PULSE_MCP_URL") ?? (local ? `http://127.0.0.1:${MOCK_PORT}/pulse/api/mcp` : "https://pulse.ruv.io/api/mcp"),
				),

				// --- misc ------------------------------------------------------------
				// Version of the WebGPU runtime that published games are told to load.
				RUNTIME_VERSION: bindings.text(shell("ARCADIA_RUNTIME_VERSION") ?? "0.1.0"),
				// Overrides for individual keys of DEFAULT_LIMITS in src/config.ts, for example
				// { dailyTokenBudget: 250000, maxAssetBytes: 26214400 }.
				LIMITS: bindings.json({} as Record<string, number>),
			},
			exports: {
				// Three SQLite-backed Durable Object classes. The Worker reaches them through
				// ctx.exports, so they need no entry under `env`.
				ProjectDO: exports.durableObject({ storage: "sqlite" }),
				AccountDO: exports.durableObject({ storage: "sqlite" }),
				RoomDO: exports.durableObject({ storage: "sqlite" }),
			},
		},
	};
});
