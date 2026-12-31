/** Account rows in D1 and the mapping from external identities to accounts. */

import type { Account } from "./types";

interface AccountRow {
	id: string;
	name: string;
	plan: string;
	created_at: number;
}

const toAccount = (row: AccountRow): Account => ({ id: row.id, name: row.name, plan: row.plan, createdAt: row.created_at });

export async function getAccount(env: Env, accountId: string): Promise<Account | null> {
	const row = await env.DB.prepare("SELECT id, name, plan, created_at FROM accounts WHERE id = ?1").bind(accountId).first<AccountRow>();
	return row ? toAccount(row) : null;
}

async function findByIdentity(env: Env, provider: string, subject: string): Promise<Account | null> {
	const row = await env.DB.prepare(
		`SELECT a.id, a.name, a.plan, a.created_at
		   FROM identities i JOIN accounts a ON a.id = i.account_id
		  WHERE i.provider = ?1 AND i.subject = ?2`,
	)
		.bind(provider, subject)
		.first<AccountRow>();
	return row ? toAccount(row) : null;
}

/**
 * Returns the account linked to (provider, subject), creating both on first sight.
 * The two inserts run as one D1 batch (a transaction), so a concurrent first login
 * for the same identity loses on the primary key, rolls back, and reads the winner.
 */
export async function findOrCreateAccount(env: Env, provider: string, subject: string, displayName: string): Promise<Account> {
	const existing = await findByIdentity(env, provider, subject);
	if (existing) return existing;

	const account: Account = { id: crypto.randomUUID(), name: displayName, plan: "free", createdAt: Date.now() };
	try {
		await env.DB.batch([
			env.DB.prepare("INSERT INTO accounts (id, name, plan, created_at) VALUES (?1, ?2, ?3, ?4)").bind(
				account.id,
				account.name,
				account.plan,
				account.createdAt,
			),
			env.DB.prepare("INSERT INTO identities (provider, subject, account_id, created_at) VALUES (?1, ?2, ?3, ?4)").bind(
				provider,
				subject,
				account.id,
				account.createdAt,
			),
		]);
		return account;
	} catch (error) {
		const winner = await findByIdentity(env, provider, subject);
		if (winner) return winner;
		throw error;
	}
}
