/**
 * The auth layer has two independent halves:
 *
 *  1. Identity providers prove who someone is (dev login today; passkeys or OAuth
 *     later) and map that identity to an account row.
 *  2. Sessions carry the resulting account id on every later request.
 *
 * Route handlers only ever see a `Session`. Swapping the provider, or replacing
 * the signed-token session with database-backed sessions, does not touch them.
 */

export interface Session {
	/** The tenant. Every data access is scoped to this id. */
	accountId: string;
	/** Display name, for presence and logs. Not an identifier. */
	name: string;
	/** Which provider authenticated the session ("dev", later "passkey", "github", ...). */
	provider: string;
	/** Unix seconds. */
	expiresAt: number;
}

export interface AuthRouteInput {
	request: Request;
	env: Env;
	url: URL;
}

/**
 * An identity provider. To add one (for example WebAuthn passkeys with a D1
 * credential table, or an OAuth code flow):
 *   - implement `enabled` and `handle` for its own routes under `/api/auth/<id>/`,
 *   - once the identity is verified call `findOrCreateAccount(env, id, subject, name)`
 *     and `issueSession(env, account, id)`,
 *   - add it to the `providers` list in ./index.ts.
 */
export interface AuthProvider {
	readonly id: string;
	/** Whether this provider may be used at all in this deployment for this request. */
	enabled(input: AuthRouteInput): boolean;
	/** Returns a response for the provider's own routes, or null when the path is not one of them. */
	handle(input: AuthRouteInput): Promise<Response | null>;
}

export interface Account {
	id: string;
	name: string;
	plan: string;
	createdAt: number;
}
