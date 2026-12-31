/**
 * AccountDO: one instance per account ("account:<id>"), the control plane for that tenant.
 *
 * It owns the two limits that must be exact:
 *   - the API rate limit (token bucket), and
 *   - the daily Claude token budget.
 *
 * Both are decided inside this single-threaded object against its own storage, so
 * two requests can never both spend the last unit. The Workers rate-limit binding and
 * AI Gateway policies are useful outer layers but are approximate by design (local,
 * eventually consistent counters; estimated cost; fail-open), so they cannot be the
 * only gate. See README "Limits and costs".
 */

import { DurableObject } from "cloudflare:workers";
import { getLimits } from "../config";

export interface AccountLimitOverrides {
	dailyTokenBudget?: number;
	ratePerMinute?: number;
	rateBurst?: number;
}

export interface RateDecision {
	allowed: boolean;
	/** Whole requests left in the bucket after this decision. */
	remaining: number;
	limit: number;
	/** Seconds until a request of the same cost would be allowed (0 when allowed). */
	retryAfterSeconds: number;
}

export interface BudgetDecision {
	ok: boolean;
	/** UTC day the charge was booked on, "YYYY-MM-DD". Pass it back to `settle`. */
	day: string;
	/** Tokens counted against the day after this decision. */
	used: number;
	limit: number;
	/** Unix milliseconds of the next UTC midnight, when the budget starts again. */
	resetAt: number;
}

export interface AccountUsage {
	day: string;
	tokens: number;
	requests: number;
	resetAt: number;
	limits: Required<AccountLimitOverrides>;
}

const DAY_MS = 86_400_000;
const USAGE_RETENTION_DAYS = 35;

export function utcDay(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

function nextUtcMidnight(ms: number): number {
	return (Math.floor(ms / DAY_MS) + 1) * DAY_MS;
}

function cleanNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export class AccountDO extends DurableObject<Env> {
	private bucket: { tokens: number; ts: number } | null = null;
	private overrides: AccountLimitOverrides | null = null;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		const sql = ctx.storage.sql;
		sql.exec("CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
		sql.exec("CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, tokens INTEGER NOT NULL DEFAULT 0, requests INTEGER NOT NULL DEFAULT 0)");
	}

	private setting(key: string): string | null {
		const rows = this.ctx.storage.sql.exec<{ v: string }>("SELECT v FROM settings WHERE k = ?", key).toArray();
		return rows.length > 0 ? (rows[0] as { v: string }).v : null;
	}

	private putSetting(key: string, value: string): void {
		this.ctx.storage.sql.exec("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v", key, value);
	}

	private effective(): Required<AccountLimitOverrides> {
		if (this.overrides === null) {
			const stored = this.setting("limits");
			this.overrides = stored ? (JSON.parse(stored) as AccountLimitOverrides) : {};
		}
		const defaults = getLimits(this.env);
		return {
			dailyTokenBudget: this.overrides.dailyTokenBudget ?? defaults.dailyTokenBudget,
			ratePerMinute: this.overrides.ratePerMinute ?? defaults.ratePerMinute,
			rateBurst: this.overrides.rateBurst ?? defaults.rateBurst,
		};
	}

	/**
	 * Token-bucket rate limit. `cost` lets expensive routes weigh more than cheap ones.
	 * The bucket is persisted on every allowed request: in-memory state alone would be
	 * lost whenever the object is evicted, which would hand out a fresh burst each time.
	 * (`nowMs` exists so tests can move the clock.)
	 */
	hit(cost = 1, nowMs = Date.now()): RateDecision {
		const { ratePerMinute, rateBurst } = this.effective();
		if (this.bucket === null) {
			const stored = this.setting("bucket");
			this.bucket = stored ? (JSON.parse(stored) as { tokens: number; ts: number }) : { tokens: rateBurst, ts: nowMs };
		}
		const elapsed = Math.max(0, nowMs - this.bucket.ts);
		// Multiply before dividing, and always refill from the last stored state in one step:
		// adding up many small fractions would lose a little to rounding each time.
		const tokens = Math.min(rateBurst, this.bucket.tokens + (elapsed * ratePerMinute) / 60_000);
		// A route can never cost more than a full bucket, or a small plan could not use it at all.
		cost = Math.min(Math.max(0, cost), rateBurst);

		if (rateBurst > 0 && tokens + 1e-9 >= cost) {
			this.bucket = { tokens: Math.max(0, tokens - cost), ts: nowMs };
			this.putSetting("bucket", JSON.stringify(this.bucket));
			return { allowed: true, remaining: Math.floor(this.bucket.tokens + 1e-9), limit: rateBurst, retryAfterSeconds: 0 };
		}
		// A denied request changes nothing, in memory or in storage: someone hammering a
		// limited account costs no storage rows.
		const retryAfterSeconds = ratePerMinute > 0 ? Math.max(1, Math.ceil(((cost - tokens) * 60) / ratePerMinute - 1e-9)) : 3600;
		return { allowed: false, remaining: Math.floor(tokens + 1e-9), limit: rateBurst, retryAfterSeconds };
	}

	/**
	 * Books `estimate` tokens against today's budget before a model call, or refuses.
	 * The estimate is an upper bound for the request, so the budget can never be
	 * overshot, not even by concurrent requests. `settle` corrects it afterwards.
	 */
	charge(estimate: number, nowMs = Date.now()): BudgetDecision {
		const sql = this.ctx.storage.sql;
		const day = utcDay(nowMs);
		const limit = this.effective().dailyTokenBudget;
		const amount = Math.max(0, Math.ceil(estimate));
		const rows = sql.exec<{ tokens: number }>("SELECT tokens FROM usage WHERE day = ?", day).toArray();
		const used = rows.length > 0 ? (rows[0] as { tokens: number }).tokens : 0;
		const resetAt = nextUtcMidnight(nowMs);
		if (used + amount > limit) return { ok: false, day, used, limit, resetAt };

		if (rows.length === 0) {
			sql.exec("DELETE FROM usage WHERE day < ?", utcDay(nowMs - USAGE_RETENTION_DAYS * DAY_MS));
		}
		sql.exec(
			"INSERT INTO usage (day, tokens, requests) VALUES (?, ?, 1) ON CONFLICT(day) DO UPDATE SET tokens = tokens + excluded.tokens, requests = requests + 1",
			day,
			amount,
		);
		return { ok: true, day, used: used + amount, limit, resetAt };
	}

	/** Replaces an earlier `charge(estimate)` with what the request really used. */
	settle(day: string, estimate: number, actual: number): void {
		const delta = Math.max(0, Math.ceil(actual)) - Math.max(0, Math.ceil(estimate));
		if (delta === 0) return;
		this.ctx.storage.sql.exec("UPDATE usage SET tokens = MAX(0, tokens + ?) WHERE day = ?", delta, day);
	}

	usage(nowMs = Date.now()): AccountUsage {
		const day = utcDay(nowMs);
		const rows = this.ctx.storage.sql.exec<{ tokens: number; requests: number }>("SELECT tokens, requests FROM usage WHERE day = ?", day).toArray();
		const row = rows[0] ?? { tokens: 0, requests: 0 };
		return { day, tokens: row.tokens, requests: row.requests, resetAt: nextUtcMidnight(nowMs), limits: this.effective() };
	}

	/**
	 * Sets per-account limits (a plan). There is deliberately no HTTP route for this:
	 * it is called by operators or a billing webhook, and by tests. `null` clears them.
	 */
	setLimits(overrides: AccountLimitOverrides | null): Required<AccountLimitOverrides> {
		const clean: AccountLimitOverrides = {};
		if (overrides) {
			for (const key of ["dailyTokenBudget", "ratePerMinute", "rateBurst"] as const) {
				const value = cleanNumber(overrides[key]);
				if (value !== undefined) clean[key] = value;
			}
		}
		this.putSetting("limits", JSON.stringify(clean));
		this.overrides = clean;
		// A changed burst size takes effect from a full bucket.
		this.bucket = null;
		this.ctx.storage.sql.exec("DELETE FROM settings WHERE k = 'bucket'");
		return this.effective();
	}
}
