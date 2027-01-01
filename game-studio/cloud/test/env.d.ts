/** Bindings that exist only in tests (added in vitest.config.ts). */
declare namespace Cloudflare {
	interface Env {
		TEST_MIGRATIONS: import("cloudflare:test").D1Migration[];
		MOCK_ORIGIN: string;
	}
}
