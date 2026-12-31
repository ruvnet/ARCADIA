/**
 * Minimal Server-Sent Events reader plus an accumulator for Anthropic Messages streams.
 * The chat proxy passes the upstream bytes to the browser untouched and feeds a copy
 * through this to learn the real token usage and the assistant text for the chat log.
 */

export interface SseEvent {
	event: string;
	data: string;
}

/** Incremental SSE parser: feed it decoded text, it calls back once per complete event. */
export class SseParser {
	private buffer = "";
	private event = "";
	private data: string[] = [];

	constructor(private readonly onEvent: (event: SseEvent) => void) {}

	push(text: string): void {
		this.buffer += text;
		let newline: number;
		while ((newline = this.buffer.search(/\r\n|\n|\r/)) !== -1) {
			// A lone "\r" at the very end may be the first half of "\r\n"; wait for more input.
			if (this.buffer[newline] === "\r" && newline === this.buffer.length - 1) break;
			const line = this.buffer.slice(0, newline);
			this.buffer = this.buffer.slice(newline + (this.buffer.startsWith("\r\n", newline) ? 2 : 1));
			this.line(line);
		}
	}

	/** Call once the stream has ended to flush an event that was not followed by a blank line. */
	end(): void {
		if (this.buffer.length > 0) {
			this.line(this.buffer);
			this.buffer = "";
		}
		this.dispatch();
	}

	private line(line: string): void {
		if (line === "") {
			this.dispatch();
			return;
		}
		if (line[0] === ":") return; // comment / keep-alive
		const colon = line.indexOf(":");
		const field = colon === -1 ? line : line.slice(0, colon);
		let value = colon === -1 ? "" : line.slice(colon + 1);
		if (value[0] === " ") value = value.slice(1);
		if (field === "event") this.event = value;
		else if (field === "data") this.data.push(value);
	}

	private dispatch(): void {
		if (this.data.length === 0 && this.event === "") return;
		const event = { event: this.event || "message", data: this.data.join("\n") };
		this.event = "";
		this.data = [];
		this.onEvent(event);
	}
}

export interface TokenUsage {
	inputTokens: number;
	outputTokens: number;
	/** input + cache creation + cache read + output: what the daily budget is charged. */
	totalTokens: number;
}

interface AnthropicUsage {
	input_tokens?: number;
	output_tokens?: number;
	cache_creation_input_tokens?: number;
	cache_read_input_tokens?: number;
}

function num(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Converts an Anthropic `usage` object into the totals this service accounts for. */
export function usageFromAnthropic(usage: AnthropicUsage | undefined | null): TokenUsage {
	const input = num(usage?.input_tokens) + num(usage?.cache_creation_input_tokens) + num(usage?.cache_read_input_tokens);
	const output = num(usage?.output_tokens);
	return { inputTokens: input, outputTokens: output, totalTokens: input + output };
}

/** Collects usage, model and text from an Anthropic Messages event stream. */
export class MessageStreamAccumulator {
	private usage: AnthropicUsage = {};
	private parts: string[] = [];
	private textLength = 0;
	model: string | undefined;
	stopReason: string | undefined;
	/** True once the stream reported final usage (`message_delta`) or ended normally. */
	complete = false;
	sawStart = false;
	error: string | undefined;

	constructor(private readonly maxTextChars = 65_536) {}

	handle(event: SseEvent): void {
		let payload: any;
		try {
			payload = JSON.parse(event.data);
		} catch {
			return;
		}
		if (typeof payload !== "object" || payload === null) return;
		switch (payload.type) {
			case "message_start":
				this.sawStart = true;
				this.model = typeof payload.message?.model === "string" ? payload.message.model : undefined;
				Object.assign(this.usage, payload.message?.usage ?? {});
				break;
			case "content_block_delta":
				if (payload.delta?.type === "text_delta" && typeof payload.delta.text === "string") {
					if (this.textLength < this.maxTextChars) {
						const text = payload.delta.text.slice(0, this.maxTextChars - this.textLength);
						this.parts.push(text);
						this.textLength += text.length;
					}
				}
				break;
			case "message_delta":
				// Usage in message_delta is cumulative; later fields override earlier ones.
				Object.assign(this.usage, payload.usage ?? {});
				if (typeof payload.delta?.stop_reason === "string") this.stopReason = payload.delta.stop_reason;
				if (typeof payload.usage?.output_tokens === "number") this.complete = true;
				break;
			case "message_stop":
				this.complete = true;
				break;
			case "error":
				this.error = typeof payload.error?.message === "string" ? payload.error.message : "upstream stream error";
				break;
		}
	}

	get text(): string {
		return this.parts.join("");
	}

	get tokenUsage(): TokenUsage {
		return usageFromAnthropic(this.usage);
	}
}
