/** Runs inside workerd before each test file: brings the file's fresh D1 database up to date. */
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
