import type { Session } from "./session.js";

export interface Protection {
	/** Protection level for each action, like { edit: "sysop" }. */
	levels: Record<string, string>;
	/** Expiry for each action, as an ISO 8601 timestamp or "infinity". */
	expiries: Record<string, string>;
	cascade: boolean;
	/** Whether the page exists. Missing pages can only be protected from creation. */
	exists: boolean;
}

export interface ProtectOptions {
	title: string;
	/** Level for each action. An empty string or "all" removes the protection. */
	levels: Record<string, string>;
	/** A timestamp or relative time, like "infinite" or "1 month". */
	expiry?: string;
	cascade?: boolean;
	reason?: string;
}

/** Returns the protection set on the page itself, not cascading from others. */
export async function getProtection(
	session: Session,
	title: string,
): Promise<Protection | null> {
	const response = await session.request({
		action: "query",
		titles: title,
		prop: "info",
		inprop: "protection",
	});
	const page = response.query?.pages?.[0];
	if (!page || page.invalid) {
		return null;
	}
	const protection: Protection = {
		levels: {},
		expiries: {},
		cascade: false,
		exists: !page.missing,
	};
	for (const entry of page.protection ?? []) {
		if (entry.source) {
			// Cascading protection from another page
			continue;
		}
		protection.levels[entry.type] = entry.level;
		protection.expiries[entry.type] = entry.expiry;
		protection.cascade ||= Boolean(entry.cascade);
	}
	return protection;
}

export async function protectPage(
	session: Session,
	options: ProtectOptions,
): Promise<void> {
	const protections = Object.entries(options.levels).map(
		([action, level]) => `${action}=${level === "" ? "all" : level}`,
	);
	if (protections.length === 0) {
		return;
	}
	await session.request(
		{
			action: "protect",
			title: options.title,
			protections,
			expiry: options.expiry ?? "infinite",
			cascade: options.cascade ?? false,
			reason: options.reason,
		},
		{ method: "POST", tokenType: "csrf" },
	);
}
