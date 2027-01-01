import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Miniflare otherwise downloads request metadata (cf.json) from the network on first start.
process.env.CLOUDFLARE_CF_FETCH_ENABLED ??= "false";

/**
 * Tests run inside workerd (the Workers runtime) against the real Worker and Durable
 * Objects, with local D1, R2 and KV. The only things replaced are the two outside
 * services, which point at the mock server started in test/global-setup.ts.
 */
export default defineConfig({
	plugins: [
		cloudflareTest(async ({ inject }) => {
			const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
			const mock = inject("mockUpstreamOrigin");
			return {
				// Loads cloudflare.config.ts in mode "test".
				config: true,
				miniflare: {
					bindings: {
						// Test-only helpers.
						TEST_MIGRATIONS: migrations,
						MOCK_ORIGIN: mock,
						// Fixed synthetic values, so the suite never depends on a developer's .dev.vars.
						SESSION_SECRET: "test-only-session-secret-0123456789abcdef",
						AI_PROVIDER_KEY: "test-only-provider-key",
						AI_GATEWAY_TOKEN: "test-only-gateway-token",
						AI_UPSTREAM_URL: `${mock}/ai/v1/messages`,
						AI_MODEL: "mock-claude",
						AI_ALLOWED_MODELS: "mock-claude-large",
						PULSE_MCP_URL: `${mock}/pulse/api/mcp`,
						CORS_ORIGINS: "https://studio.example.test,http://localhost:*,https://*.preview.example.test",
						// Small limits so the suite can reach them with small payloads.
						LIMITS: {
							maxAssetBytes: 64 * 1024,
							storageQuotaBytes: 160 * 1024,
							maxAssetsPerProject: 6,
							maxProjects: 4,
							maxCheckpoints: 3,
							maxWorldBytes: 128 * 1024,
							maxPatchBytes: 32 * 1024,
							maxPatchOps: 100,
							maxJsonBytes: 8 * 1024,
							maxChatBytes: 16 * 1024,
							maxLiveConnections: 3,
							roomMaxPlayers: 4,
							roomDefaultPlayers: 3,
							roomMaxMessageBytes: 256,
							roomMaxMessagesPerSecond: 20,
							roomTickIdleMs: 400,
							dailyTokenBudget: 100_000,
						},
					},
				},
			};
		}),
	],
	test: {
		globalSetup: ["./test/global-setup.ts"],
		setupFiles: ["./test/setup.ts"],
		include: ["test/**/*.test.ts"],
		testTimeout: 15_000,
		hookTimeout: 15_000,
	},
});
