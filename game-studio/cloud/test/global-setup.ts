/** Runs in Node before the suite: starts the mock for Claude and Pulse on a free local port. */
import type { TestProject } from "vitest/node";
import { startMockUpstreams } from "../scripts/mock-upstreams.mjs";

declare module "vitest" {
	export interface ProvidedContext {
		mockUpstreamOrigin: string;
	}
}

export default async function setup(project: TestProject) {
	const mock = await startMockUpstreams({ port: 0 });
	project.provide("mockUpstreamOrigin", mock.origin);
	return async () => {
		await mock.close();
	};
}
