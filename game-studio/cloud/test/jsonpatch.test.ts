import { describe, expect, it } from "vitest";
import { applyPatch, deepEqual, JsonPatchError, parsePointer, type JsonValue } from "../src/lib/jsonpatch";

const apply = (doc: JsonValue, ops: unknown) => applyPatch(doc, ops);

describe("JSON Pointer (RFC 6901)", () => {
	it("parses tokens and escapes", () => {
		expect(parsePointer("")).toEqual([]);
		expect(parsePointer("/")).toEqual([""]);
		expect(parsePointer("/a/b")).toEqual(["a", "b"]);
		expect(parsePointer("/a~1b/m~0n")).toEqual(["a/b", "m~n"]);
		expect(parsePointer("/~01")).toEqual(["~1"]);
	});

	it("rejects malformed pointers", () => {
		expect(() => parsePointer("a/b")).toThrow();
		expect(() => parsePointer("/a~2")).toThrow();
		expect(() => parsePointer("/a~")).toThrow();
	});
});

describe("JSON Patch (RFC 6902, appendix A examples)", () => {
	it("A.1 adds an object member", () => {
		expect(apply({ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux" }])).toEqual({ baz: "qux", foo: "bar" });
	});
	it("A.2 adds an array element", () => {
		expect(apply({ foo: ["bar", "baz"] }, [{ op: "add", path: "/foo/1", value: "qux" }])).toEqual({ foo: ["bar", "qux", "baz"] });
	});
	it("A.3 removes an object member", () => {
		expect(apply({ baz: "qux", foo: "bar" }, [{ op: "remove", path: "/baz" }])).toEqual({ foo: "bar" });
	});
	it("A.4 removes an array element", () => {
		expect(apply({ foo: ["bar", "qux", "baz"] }, [{ op: "remove", path: "/foo/1" }])).toEqual({ foo: ["bar", "baz"] });
	});
	it("A.5 replaces a value", () => {
		expect(apply({ baz: "qux", foo: "bar" }, [{ op: "replace", path: "/baz", value: "boo" }])).toEqual({ baz: "boo", foo: "bar" });
	});
	it("A.6 moves a value", () => {
		expect(apply({ foo: { bar: "baz", waldo: "fred" }, qux: { corge: "grault" } }, [{ op: "move", from: "/foo/waldo", path: "/qux/thud" }])).toEqual({
			foo: { bar: "baz" },
			qux: { corge: "grault", thud: "fred" },
		});
	});
	it("A.7 moves an array element", () => {
		expect(apply({ foo: ["all", "grass", "cows", "eat"] }, [{ op: "move", from: "/foo/1", path: "/foo/3" }])).toEqual({ foo: ["all", "cows", "eat", "grass"] });
	});
	it("A.8 tests a value: success", () => {
		const doc = { baz: "qux", foo: ["a", 2, "c"] };
		expect(
			apply(doc, [
				{ op: "test", path: "/baz", value: "qux" },
				{ op: "test", path: "/foo/1", value: 2 },
			]),
		).toEqual(doc);
	});
	it("A.9 tests a value: error", () => {
		expect(() => apply({ baz: "qux" }, [{ op: "test", path: "/baz", value: "bar" }])).toThrow(JsonPatchError);
	});
	it("A.10 adds a nested member object", () => {
		expect(apply({ foo: "bar" }, [{ op: "add", path: "/child", value: { grandchild: {} } }])).toEqual({ foo: "bar", child: { grandchild: {} } });
	});
	it("A.11 ignores unrecognized elements", () => {
		expect(apply({ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux", xyz: 123 }])).toEqual({ foo: "bar", baz: "qux" });
	});
	it("A.12 adding to a nonexistent target fails", () => {
		expect(() => apply({ foo: "bar" }, [{ op: "add", path: "/baz/bat", value: "qux" }])).toThrow(JsonPatchError);
	});
	it("A.14 ~ escape ordering", () => {
		const doc = { "/": 9, "~1": 10 };
		expect(apply(doc, [{ op: "test", path: "/~01", value: 10 }])).toEqual(doc);
	});
	it("A.15 comparing strings and numbers fails", () => {
		expect(() => apply({ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: "10" }])).toThrow(JsonPatchError);
	});
	it("A.16 adds an array value", () => {
		expect(apply({ foo: ["bar"] }, [{ op: "add", path: "/foo/-", value: ["abc", "def"] }])).toEqual({ foo: ["bar", ["abc", "def"]] });
	});
});

describe("JSON Patch behaviour the server relies on", () => {
	it("never mutates the input document, also when a later operation fails", () => {
		const doc = { entities: [{ id: 1, pos: [0, 0, 0] }], settings: { gravity: 9.8 } };
		const before = JSON.stringify(doc);
		const next = apply(doc, [
			{ op: "replace", path: "/entities/0/pos/1", value: 5 },
			{ op: "add", path: "/settings/fog", value: true },
		]) as typeof doc;
		expect(JSON.stringify(doc)).toBe(before);
		expect(next.entities[0]!.pos).toEqual([0, 5, 0]);

		expect(() =>
			apply(doc, [
				{ op: "replace", path: "/settings/gravity", value: 1 },
				{ op: "remove", path: "/nope" },
			]),
		).toThrow(JsonPatchError);
		expect(JSON.stringify(doc)).toBe(before);
	});

	it("shares untouched subtrees with the previous document", () => {
		const doc = { a: { big: [1, 2, 3] }, b: { n: 1 } };
		const next = apply(doc, [{ op: "replace", path: "/b/n", value: 2 }]) as typeof doc;
		expect(next.a).toBe(doc.a);
		expect(next.b).not.toBe(doc.b);
	});

	it("reports the index of the failing operation", () => {
		try {
			apply({ a: 1 }, [
				{ op: "add", path: "/b", value: 2 },
				{ op: "replace", path: "/missing", value: 0 },
			]);
			expect.unreachable();
		} catch (error) {
			expect(error).toBeInstanceOf(JsonPatchError);
			expect((error as JsonPatchError).index).toBe(1);
		}
	});

	it("copy produces an independent value", () => {
		const next = apply({ a: { list: [1] } }, [
			{ op: "add", path: "/a/list/-", value: 2 },
			{ op: "copy", from: "/a", path: "/b" },
			{ op: "add", path: "/b/list/-", value: 3 },
		]);
		expect(next).toEqual({ a: { list: [1, 2] }, b: { list: [1, 2, 3] } });
	});

	it("validates array indices", () => {
		expect(() => apply({ a: [1, 2] }, [{ op: "add", path: "/a/3", value: 0 }])).toThrow(JsonPatchError);
		expect(() => apply({ a: [1, 2] }, [{ op: "add", path: "/a/01", value: 0 }])).toThrow(JsonPatchError);
		expect(() => apply({ a: [1, 2] }, [{ op: "remove", path: "/a/2" }])).toThrow(JsonPatchError);
		expect(() => apply({ a: [1, 2] }, [{ op: "replace", path: "/a/-", value: 0 }])).toThrow(JsonPatchError);
		expect(apply({ a: [1, 2] }, [{ op: "add", path: "/a/2", value: 3 }])).toEqual({ a: [1, 2, 3] });
	});

	it("refuses to move a value into itself and rejects malformed operations", () => {
		expect(() => apply({ a: { b: 1 } }, [{ op: "move", from: "/a", path: "/a/b/c" }])).toThrow(JsonPatchError);
		expect(() => apply({}, "nope")).toThrow(JsonPatchError);
		expect(() => apply({}, [{ op: "frobnicate", path: "/a" }])).toThrow(JsonPatchError);
		expect(() => apply({}, [{ op: "add", path: "/a" }])).toThrow(JsonPatchError);
		expect(() => apply({}, [{ op: "copy", path: "/a" }])).toThrow(JsonPatchError);
		expect(() => apply({}, [null])).toThrow(JsonPatchError);
	});

	it("can replace the whole document and enforces the operation limit", () => {
		expect(apply({ a: 1 }, [{ op: "replace", path: "", value: [1, 2] }])).toEqual([1, 2]);
		const many = Array.from({ length: 5 }, (_, i) => ({ op: "add", path: `/k${i}`, value: i }));
		expect(() => applyPatch({}, many, { maxOps: 4 })).toThrow(JsonPatchError);
	});

	it("treats __proto__ as an ordinary key and cannot pollute prototypes", () => {
		const next = apply({}, [{ op: "add", path: "/__proto__", value: { polluted: true } }]) as Record<string, unknown>;
		expect(Object.prototype.hasOwnProperty.call(next, "__proto__")).toBe(true);
		expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
		expect(Object.getPrototypeOf(next)).toBe(Object.prototype);
		expect(() => apply({}, [{ op: "add", path: "/constructor/prototype/x", value: 1 }])).toThrow(JsonPatchError);
		expect(JSON.parse(JSON.stringify(next))).toEqual(JSON.parse('{"__proto__":{"polluted":true}}'));
	});

	it("deepEqual ignores key order but not types", () => {
		expect(deepEqual({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
		expect(deepEqual([1, 2], [2, 1])).toBe(false);
		expect(deepEqual({ a: 1 }, { a: 1, b: undefined as unknown as JsonValue })).toBe(false);
		expect(deepEqual(null, {})).toBe(false);
	});
});
