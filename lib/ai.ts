import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";

// Holds API keys: never import this into client code.
if (typeof window !== "undefined") {
	throw new Error("lib/ai.ts is server-only and was imported into client code.");
}

const CLAUDE_MODEL = "claude-haiku-5-5";
const GEMINI_MODEL = "gemini-2.5-flash";

export type AiQuestion = {
	system: string;
	message: string;
	/** JSON Schema the answer has to follow. Without one the answer is free text. */
	schema?: Record<string, unknown>;
	timeoutMs: number;
};

/**
 * Longest answer, thinking included: a full week takes 7,000 to 13,000 tokens for a
 * team of 14. It also caps what one request can cost.
 */
const MAX_TOKENS = 28_000;

/** `backupReason` says why Claude didn't answer when Google did. */
export type AiReply = { text: string; model: string; backupReason?: string };

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : "Unknown error");

const isBusy = (e: unknown) => /\b(503|529)\b|UNAVAILABLE|overloaded/i.test(reasonOf(e));

const isOverLimit = (e: unknown) => /\b429\b|RESOURCE_EXHAUSTED|quota/i.test(reasonOf(e));

export const aiIsSetUp = () => !!(process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY);

/** The model asked first, for the log. */
export const firstAiModel = () => (process.env.ANTHROPIC_API_KEY ? CLAUDE_MODEL : GEMINI_MODEL);

/** What to log and what to tell the manager when nobody answered. */
export function explainAiError(e: unknown) {
	if (isOverLimit(e)) {
		return {
			outcome: "rate_limited" as const,
			reason: reasonOf(e),
			message: "The AI can't take more requests right now. You can still plan by hand or use Quick fill.",
		};
	}
	return {
		outcome: "error" as const,
		reason: reasonOf(e),
		message: isBusy(e)
			? "The AI service is very busy right now. Please try again in a minute."
			: "The AI didn't answer. Please try again.",
	};
}

async function askClaude(q: AiQuestion): Promise<string> {
	const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
	const answer = await client.messages.create(
		{
			model: CLAUDE_MODEL,
			max_tokens: MAX_TOKENS,
			system: q.system,
			messages: [{ role: "user", content: q.message }],
			output_config: {
				// Both prompts already hold the worked-out facts, so long thinking only costs time.
				effort: "low",
				...(q.schema ? { format: { type: "json_schema" as const, schema: q.schema } } : {}),
			},
		},
		{ timeout: q.timeoutMs, maxRetries: 1 },
	);
	// Anything else is a refusal or an answer that was cut off.
	if (answer.stop_reason !== "end_turn") throw new Error(`Claude stopped: ${answer.stop_reason}`);
	return answer.content.map((block) => (block.type === "text" ? block.text : "")).join("");
}

async function askGemini(q: AiQuestion): Promise<string> {
	const ai = new GoogleGenAI({
		apiKey: process.env.GEMINI_API_KEY,
		httpOptions: { timeout: q.timeoutMs },
	});
	const ask = () =>
		ai.models.generateContent({
			model: GEMINI_MODEL,
			contents: q.message,
			config: {
				systemInstruction: q.system,
				// Measured on a real week: thinking took 270s instead of 30s and planned worse.
				thinkingConfig: { thinkingBudget: 0 },
				...(q.schema
					? { responseMimeType: "application/json", responseJsonSchema: q.schema, temperature: 0 }
					: {}),
			},
		});
	const answer = await ask().catch(async (e) => {
		// Short peaks at Google are common and usually over a moment later.
		if (!isBusy(e)) throw e;
		await new Promise((resolve) => setTimeout(resolve, 1500));
		return ask();
	});
	return answer.text ?? "";
}

/** Asks Claude, and Google when Claude isn't set up or doesn't answer. */
export async function askAi(q: AiQuestion): Promise<AiReply> {
	if (!process.env.ANTHROPIC_API_KEY) return { text: await askGemini(q), model: GEMINI_MODEL };

	try {
		return { text: await askClaude(q), model: CLAUDE_MODEL };
	} catch (e) {
		const reason = reasonOf(e);
		console.error("Claude didn't answer:", reason);
		if (!process.env.GEMINI_API_KEY) throw e;
		return { text: await askGemini(q), model: GEMINI_MODEL, backupReason: `Claude: ${reason}` };
	}
}
