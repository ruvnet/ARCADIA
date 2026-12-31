/**
 * Content-type allow-list for uploads, with a cheap magic-byte check so a file
 * cannot be stored under a type it obviously is not (for example HTML labelled as PNG).
 */

export type AssetKind = "asset" | "audio";

interface TypeRule {
	/** Canonical type stored and served. */
	type: string;
	kinds: AssetKind[];
	/** Returns true when the first bytes are plausible for this type. Absent = not checked. */
	sniff?: (head: Uint8Array) => boolean;
	/** If set, the file name must end with one of these (used for the catch-all binary type). */
	extensions?: string[];
}

const ascii = (head: Uint8Array, offset: number, text: string): boolean => {
	if (head.length < offset + text.length) return false;
	for (let i = 0; i < text.length; i++) if (head[offset + i] !== text.charCodeAt(i)) return false;
	return true;
};

const bytes = (head: Uint8Array, expected: number[]): boolean =>
	head.length >= expected.length && expected.every((byte, i) => head[i] === byte);

const looksLikeJson = (head: Uint8Array): boolean => {
	let i = bytes(head, [0xef, 0xbb, 0xbf]) ? 3 : 0;
	while (i < head.length && (head[i] === 0x20 || head[i] === 0x09 || head[i] === 0x0a || head[i] === 0x0d)) i++;
	return head[i] === 0x7b || head[i] === 0x5b; // { or [
};

const isMp3 = (head: Uint8Array): boolean =>
	ascii(head, 0, "ID3") || (head.length >= 2 && head[0] === 0xff && ((head[1] as number) & 0xe0) === 0xe0);

const RULES: TypeRule[] = [
	{ type: "model/gltf-binary", kinds: ["asset"], sniff: (h) => ascii(h, 0, "glTF") },
	{ type: "model/gltf+json", kinds: ["asset"], sniff: looksLikeJson },
	{ type: "application/json", kinds: ["asset"], sniff: looksLikeJson },
	{ type: "image/png", kinds: ["asset"], sniff: (h) => bytes(h, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
	{ type: "image/jpeg", kinds: ["asset"], sniff: (h) => bytes(h, [0xff, 0xd8, 0xff]) },
	{ type: "image/webp", kinds: ["asset"], sniff: (h) => ascii(h, 0, "RIFF") && ascii(h, 8, "WEBP") },
	{ type: "image/ktx2", kinds: ["asset"], sniff: (h) => bytes(h, [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]) },
	{ type: "audio/wav", kinds: ["asset", "audio"], sniff: (h) => ascii(h, 0, "RIFF") && ascii(h, 8, "WAVE") },
	{ type: "audio/mpeg", kinds: ["asset", "audio"], sniff: isMp3 },
	{ type: "audio/ogg", kinds: ["asset", "audio"], sniff: (h) => ascii(h, 0, "OggS") },
	{ type: "audio/flac", kinds: ["asset", "audio"], sniff: (h) => ascii(h, 0, "fLaC") },
	{ type: "audio/mp4", kinds: ["asset", "audio"], sniff: (h) => ascii(h, 4, "ftyp") },
	// Raw buffers that glTF and texture pipelines reference. Never rendered by a browser:
	// served as an attachment with nosniff and a sandboxing CSP.
	{ type: "application/octet-stream", kinds: ["asset"], extensions: [".bin", ".glb", ".ktx2", ".basis", ".drc"] },
];

const ALIASES: Record<string, string> = {
	"audio/x-wav": "audio/wav",
	"audio/wave": "audio/wav",
	"audio/vnd.wave": "audio/wav",
	"audio/mp3": "audio/mpeg",
	"audio/x-flac": "audio/flac",
	"audio/x-m4a": "audio/mp4",
	"audio/m4a": "audio/mp4",
	"image/jpg": "image/jpeg",
};

/** Number of leading bytes `checkContent` wants to see. */
export const SNIFF_BYTES = 16;

export function normalizeContentType(header: string | null): string {
	const base = (header ?? "").split(";")[0]!.trim().toLowerCase();
	return ALIASES[base] ?? base;
}

export function allowedTypes(kind: AssetKind): string[] {
	return RULES.filter((rule) => rule.kinds.includes(kind)).map((rule) => rule.type);
}

export type ContentCheck = { ok: true; type: string } | { ok: false; reason: "type_not_allowed" | "extension_not_allowed" | "content_mismatch" };

/** Validates declared type, file name and leading bytes for an upload of the given kind. */
export function checkContent(kind: AssetKind, contentType: string | null, name: string, head: Uint8Array): ContentCheck {
	const type = normalizeContentType(contentType);
	const rule = RULES.find((candidate) => candidate.type === type && candidate.kinds.includes(kind));
	if (!rule) return { ok: false, reason: "type_not_allowed" };
	if (rule.extensions && !rule.extensions.some((ext) => name.toLowerCase().endsWith(ext))) {
		return { ok: false, reason: "extension_not_allowed" };
	}
	if (rule.sniff && !rule.sniff(head)) return { ok: false, reason: "content_mismatch" };
	return { ok: true, type: rule.type };
}

/** Types a browser may display in place; everything else is sent as a download. */
export function isInlineSafe(type: string): boolean {
	return type.startsWith("image/") || type.startsWith("audio/") || type.startsWith("model/");
}
