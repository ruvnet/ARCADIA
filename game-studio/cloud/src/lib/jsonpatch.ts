/**
 * RFC 6902 JSON Patch with RFC 6901 JSON Pointer.
 *
 * `applyPatch` never mutates its input document: containers on the path of each
 * operation are shallow-copied the first time they are touched (copy-on-write),
 * everything else is shared with the previous document. That gives two things the
 * project Durable Object relies on:
 *   - atomicity: if any operation fails, the caller still holds the old document;
 *   - cost proportional to the size of the patch, not the size of the world.
 */

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export interface PatchOperation {
	op: "add" | "remove" | "replace" | "move" | "copy" | "test";
	path: string;
	from?: string;
	value?: JsonValue;
}

export interface PatchLimits {
	/** Maximum number of operations in one patch. */
	maxOps?: number;
	/** Maximum number of reference tokens in one pointer. */
	maxDepth?: number;
}

export class JsonPatchError extends Error {
	/** Index of the failing operation, or -1 when the patch itself is malformed. */
	readonly index: number;
	constructor(message: string, index: number) {
		super(message);
		this.name = "JsonPatchError";
		this.index = index;
	}
}

const ARRAY_INDEX = /^(?:0|[1-9][0-9]*)$/;
const OPS = new Set(["add", "remove", "replace", "move", "copy", "test"]);

type Container = JsonValue[] | { [key: string]: JsonValue };

function isContainer(value: unknown): value is Container {
	return typeof value === "object" && value !== null;
}

/** Parses a JSON Pointer into reference tokens. `""` is the whole document. */
export function parsePointer(pointer: string, maxDepth = 256): string[] {
	if (pointer === "") return [];
	if (pointer[0] !== "/") throw new Error(`pointer must be empty or start with "/": ${JSON.stringify(pointer)}`);
	const tokens = pointer.slice(1).split("/");
	if (tokens.length > maxDepth) throw new Error(`pointer deeper than ${maxDepth} levels`);
	return tokens.map((token) => {
		if (!token.includes("~")) return token;
		if (/~(?![01])/.test(token)) throw new Error(`invalid "~" escape in pointer: ${JSON.stringify(pointer)}`);
		return token.replace(/~1/g, "/").replace(/~0/g, "~");
	});
}

function hasOwn(target: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(target, key);
}

/** Sets an own data property without ever going through a prototype setter (`__proto__`). */
function setOwn(target: { [key: string]: JsonValue }, key: string, value: JsonValue): void {
	Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
}

function arrayIndex(token: string, length: number, allowEnd: boolean): number {
	if (!ARRAY_INDEX.test(token)) throw new Error(`invalid array index ${JSON.stringify(token)}`);
	const index = Number(token);
	if (index > length || (!allowEnd && index === length)) throw new Error(`array index ${token} out of bounds`);
	return index;
}

function getChild(node: Container, token: string): JsonValue {
	if (Array.isArray(node)) return node[arrayIndex(token, node.length, false)] as JsonValue;
	if (!hasOwn(node, token)) throw new Error(`path not found at ${JSON.stringify(token)}`);
	return node[token] as JsonValue;
}

export function deepEqual(a: JsonValue | undefined, b: JsonValue | undefined): boolean {
	if (a === b) return true;
	if (!isContainer(a) || !isContainer(b)) return false;
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
		for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i])) return false;
		return true;
	}
	const keys = Object.keys(a);
	if (keys.length !== Object.keys(b).length) return false;
	for (const key of keys) if (!hasOwn(b, key) || !deepEqual(a[key], b[key])) return false;
	return true;
}

function deepClone<T extends JsonValue>(value: T): T {
	if (!isContainer(value)) return value;
	if (Array.isArray(value)) return value.map((item) => deepClone(item)) as T;
	const out: { [key: string]: JsonValue } = {};
	for (const key of Object.keys(value)) setOwn(out, key, deepClone((value as { [key: string]: JsonValue })[key] as JsonValue));
	return out as T;
}

class Draft {
	root: JsonValue;
	/** Containers created during this patch; only these may be mutated in place. */
	private owned = new WeakSet<object>();

	constructor(root: JsonValue) {
		this.root = root;
	}

	private own<T extends Container>(node: T): T {
		if (this.owned.has(node)) return node;
		const copy = (Array.isArray(node) ? node.slice() : { ...node }) as T;
		this.owned.add(copy);
		return copy;
	}

	get(tokens: string[]): JsonValue {
		let node = this.root;
		for (const token of tokens) {
			if (!isContainer(node)) throw new Error(`path not found at ${JSON.stringify(token)}`);
			node = getChild(node, token);
		}
		return node;
	}

	/** Returns the container holding the last token, copied so that it can be written to. */
	private writableParent(tokens: string[]): Container {
		if (!isContainer(this.root)) throw new Error("document root is not an object or array");
		let node: Container = this.own(this.root);
		this.root = node;
		for (let i = 0; i < tokens.length - 1; i++) {
			const token = tokens[i] as string;
			const child = getChild(node, token);
			if (!isContainer(child)) throw new Error(`path not found at ${JSON.stringify(token)}`);
			const writable = this.own(child);
			if (writable !== child) {
				if (Array.isArray(node)) node[Number(token)] = writable;
				else setOwn(node, token, writable);
			}
			node = writable;
		}
		return node;
	}

	add(tokens: string[], value: JsonValue): void {
		if (tokens.length === 0) {
			this.root = value;
			return;
		}
		const parent = this.writableParent(tokens);
		const key = tokens[tokens.length - 1] as string;
		if (Array.isArray(parent)) {
			if (key === "-") parent.push(value);
			else parent.splice(arrayIndex(key, parent.length, true), 0, value);
		} else {
			setOwn(parent, key, value);
		}
	}

	remove(tokens: string[]): JsonValue {
		if (tokens.length === 0) throw new Error("cannot remove the document root");
		this.get(tokens); // existence check before anything is copied
		const parent = this.writableParent(tokens);
		const key = tokens[tokens.length - 1] as string;
		if (Array.isArray(parent)) return parent.splice(arrayIndex(key, parent.length, false), 1)[0] as JsonValue;
		const removed = parent[key] as JsonValue;
		delete parent[key];
		return removed;
	}

	replace(tokens: string[], value: JsonValue): void {
		if (tokens.length === 0) {
			this.root = value;
			return;
		}
		this.get(tokens);
		const parent = this.writableParent(tokens);
		const key = tokens[tokens.length - 1] as string;
		if (Array.isArray(parent)) parent[arrayIndex(key, parent.length, false)] = value;
		else setOwn(parent, key, value);
	}
}

function requireValue(op: Record<string, unknown>): JsonValue {
	if (!hasOwn(op, "value") || op.value === undefined) throw new Error(`"${String(op.op)}" needs a "value"`);
	return op.value as JsonValue;
}

function isPrefix(prefix: string[], of: string[]): boolean {
	if (prefix.length >= of.length) return false;
	return prefix.every((token, i) => token === of[i]);
}

/**
 * Applies `operations` to `doc` and returns the new document. Throws `JsonPatchError`
 * (with the index of the failing operation) and leaves `doc` untouched on any failure.
 */
export function applyPatch(doc: JsonValue, operations: unknown, limits: PatchLimits = {}): JsonValue {
	const maxOps = limits.maxOps ?? 2000;
	const maxDepth = limits.maxDepth ?? 128;
	if (!Array.isArray(operations)) throw new JsonPatchError("patch must be an array of operations", -1);
	if (operations.length > maxOps) throw new JsonPatchError(`patch has more than ${maxOps} operations`, -1);

	const draft = new Draft(doc);
	for (let index = 0; index < operations.length; index++) {
		const raw = operations[index] as unknown;
		try {
			if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("operation must be an object");
			const op = raw as Record<string, unknown>;
			if (typeof op.op !== "string" || !OPS.has(op.op)) throw new Error(`unknown op ${JSON.stringify(op.op)}`);
			if (typeof op.path !== "string") throw new Error('"path" must be a string');
			const path = parsePointer(op.path, maxDepth);

			switch (op.op) {
				case "add":
					draft.add(path, requireValue(op));
					break;
				case "remove":
					draft.remove(path);
					break;
				case "replace":
					draft.replace(path, requireValue(op));
					break;
				case "test":
					if (!deepEqual(draft.get(path), requireValue(op))) throw new Error("test failed");
					break;
				case "move":
				case "copy": {
					if (typeof op.from !== "string") throw new Error(`"${op.op}" needs a "from" pointer`);
					const from = parsePointer(op.from, maxDepth);
					if (op.op === "copy") {
						// Clone so the two locations never alias a container this patch may still write to.
						draft.add(path, deepClone(draft.get(from)));
					} else {
						if (isPrefix(from, path)) throw new Error('"from" may not be a proper prefix of "path"');
						if (from.length !== path.length || !from.every((token, i) => token === path[i])) {
							draft.add(path, draft.remove(from));
						} else {
							draft.get(from);
						}
					}
					break;
				}
			}
		} catch (error) {
			if (error instanceof JsonPatchError) throw error;
			throw new JsonPatchError(error instanceof Error ? error.message : String(error), index);
		}
	}
	return draft.root;
}
