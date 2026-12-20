import { ApiErrors } from "m3api/core.js";

/** Formats an error, including every error from a MediaWiki API response. */
export function errorMessage(error: unknown): string {
	if (error instanceof ApiErrors) {
		return error.errors
			.map((e: { code: string; text?: string }) =>
				e.text ? `${e.code}: ${e.text}` : e.code,
			)
			.join("\n");
	}
	return error instanceof Error ? error.message : String(error);
}
