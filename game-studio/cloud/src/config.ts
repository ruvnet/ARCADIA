/**
 * Limits and settings. Defaults live here; a deployment overrides individual keys
 * through the `LIMITS` JSON binding in cloudflare.config.ts. Per-account overrides of
 * the rate and budget limits are stored in that account's Durable Object.
 */

export interface Limits {
	/** Sustained API requests per minute per account (token bucket refill rate). */
	ratePerMinute: number;
	/** Token bucket capacity: how many requests an idle account may burst. */
	rateBurst: number;
	/** Claude tokens (input + output) an account may spend per UTC day. */
	dailyTokenBudget: number;
	/** Upper bound for `max_tokens` on one chat request. */
	aiMaxOutputTokens: number;
	/** Largest accepted chat request body, bytes. */
	maxChatBytes: number;
	/** Largest single upload through the Worker, bytes. */
	maxAssetBytes: number;
	/** Total bytes of assets one account may store. */
	storageQuotaBytes: number;
	maxAssetsPerProject: number;
	maxProjects: number;
	/** Largest world document, bytes of JSON. */
	maxWorldBytes: number;
	/** Largest patch request body, bytes. */
	maxPatchBytes: number;
	maxPatchOps: number;
	maxCheckpoints: number;
	/** Simultaneous live editing sockets per project. */
	maxLiveConnections: number;
	/** Largest JSON body on any other route, bytes. */
	maxJsonBytes: number;
	/** Players in a room when the creator does not ask for a number. */
	roomDefaultPlayers: number;
	/** Hard ceiling for players in one room. */
	roomMaxPlayers: number;
	/** Hard ceiling for the optional server tick, Hz. 0 disables ticking entirely. */
	roomMaxTickHz: number;
	roomMaxMessageBytes: number;
	roomMaxMessagesPerSecond: number;
	/** A ticking room stops its timer after this long without input so it can hibernate. */
	roomTickIdleMs: number;
	pulseCacheTtlSeconds: number;
	upstreamTimeoutMs: number;
	sessionTtlSeconds: number;
}

export const DEFAULT_LIMITS: Limits = {
	ratePerMinute: 600,
	rateBurst: 240,
	dailyTokenBudget: 1_000_000,
	aiMaxOutputTokens: 4096,
	maxChatBytes: 1024 * 1024,
	maxAssetBytes: 50 * 1024 * 1024,
	storageQuotaBytes: 1024 * 1024 * 1024,
	maxAssetsPerProject: 500,
	maxProjects: 50,
	maxWorldBytes: 4 * 1024 * 1024,
	maxPatchBytes: 1024 * 1024,
	maxPatchOps: 2000,
	maxCheckpoints: 50,
	maxLiveConnections: 16,
	maxJsonBytes: 64 * 1024,
	roomDefaultPlayers: 8,
	roomMaxPlayers: 32,
	roomMaxTickHz: 20,
	roomMaxMessageBytes: 2048,
	roomMaxMessagesPerSecond: 60,
	roomTickIdleMs: 10_000,
	pulseCacheTtlSeconds: 900,
	upstreamTimeoutMs: 15_000,
	sessionTtlSeconds: 7 * 24 * 3600,
};

const cache = new WeakMap<object, Limits>();

/** Effective limits: defaults overlaid with any numeric overrides from the `LIMITS` binding. */
export function getLimits(env: Env): Limits {
	const cached = cache.get(env);
	if (cached) return cached;
	const merged: Limits = { ...DEFAULT_LIMITS };
	const overrides = (env.LIMITS ?? {}) as Record<string, unknown>;
	for (const key of Object.keys(DEFAULT_LIMITS) as (keyof Limits)[]) {
		const value = overrides[key];
		if (typeof value === "number" && Number.isFinite(value) && value >= 0) merged[key] = value;
	}
	cache.set(env, merged);
	return merged;
}

/** Splits a comma-separated binding into trimmed, non-empty entries. */
export function list(value: string | undefined): string[] {
	return (value ?? "")
		.split(",")
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

export const SERVICE = "arcadia-cloud";
export const API_VERSION = "0.1.0";
