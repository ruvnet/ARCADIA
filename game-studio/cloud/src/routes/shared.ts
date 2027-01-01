/** Helpers shared by the route modules: ownership check, R2 prefix deletion, query parsing. */

import { badRequest, notFound } from "../http";
import { requireUuid } from "../ids";
import type { AuthedContext } from "../router";

export interface ProjectRow {
	id: string;
	name: string;
	description: string;
	version: number;
	created_at: number;
	updated_at: number;
	slug: string | null;
	published_version: number | null;
}

export const PROJECT_COLUMNS = `p.id, p.name, p.description, p.version, p.created_at, p.updated_at, pub.slug, pub.version AS published_version`;

/**
 * Loads a project the caller owns. The account id is part of the WHERE clause, so a
 * project of another account and a project that does not exist are indistinguishable:
 * both are a 404.
 */
export async function requireProject(c: AuthedContext, projectId: string | undefined = c.params.id): Promise<ProjectRow> {
	const id = requireUuid(projectId, "project");
	const row = await c.env.DB.prepare(
		`SELECT ${PROJECT_COLUMNS} FROM projects p LEFT JOIN publications pub ON pub.project_id = p.id
		  WHERE p.id = ?1 AND p.account_id = ?2`,
	)
		.bind(id, c.session.accountId)
		.first<ProjectRow>();
	if (!row) throw notFound("project_not_found", "Project not found");
	return row;
}

export function intParam(value: string | null | undefined, fallback: number, name: string): number {
	if (value === null || value === undefined || value === "") return fallback;
	if (!/^\d{1,15}$/.test(value)) throw badRequest("invalid_parameter", `"${name}" must be a non-negative integer`);
	return Number(value);
}


/** Deletes every R2 object under a prefix. Returns how many were removed. */
export async function deletePrefix(env: Env, prefix: string): Promise<number> {
	let removed = 0;
	let cursor: string | undefined;
	do {
		const page = await env.BUCKET.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
		if (page.objects.length > 0) {
			await env.BUCKET.delete(page.objects.map((object) => object.key));
			removed += page.objects.length;
		}
		cursor = page.truncated ? page.cursor : undefined;
	} while (cursor);
	return removed;
}
