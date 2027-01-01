import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// Miniflare otherwise downloads request metadata (cf.json) from the network on first start.
process.env.CLOUDFLARE_CF_FETCH_ENABLED ??= "false";

// `cf dev` and `cf build` run Vite with the Cloudflare plugin, which reads cloudflare.config.ts
// and runs the Worker in workerd. There is no front end in this project.
export default defineConfig({
	plugins: [cloudflare()],
});
