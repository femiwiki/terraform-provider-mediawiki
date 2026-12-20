import type { Session } from "./session.js";

export interface ChangeTag {
	name: string;
	/**
	 * Whether the tag is defined. A deactivated tag is no longer defined, and
	 * is only listed while edits still have it.
	 */
	defined: boolean;
	active: boolean;
	/** Where the tag comes from: "manual" for tags made on the wiki, or "extension". */
	source: string[];
	hitCount: number;
}

/** Returns a tag that is defined or used on the wiki, or null. */
export async function getChangeTag(
	session: Session,
	name: string,
): Promise<ChangeTag | null> {
	// m3api declares the generator's return type as {}
	const responses = session.requestAndContinue({
		action: "query",
		list: "tags",
		tgprop: ["active", "defined", "source", "hitcount"],
		tglimit: "max",
	}) as AsyncIterable<TagsResponse>;
	for await (const response of responses) {
		for (const tag of response.query?.tags ?? []) {
			if (tag.name !== name) {
				continue;
			}
			return {
				name: tag.name,
				defined: Boolean(tag.defined),
				active: Boolean(tag.active),
				source: tag.source ?? [],
				hitCount: tag.hitcount ?? 0,
			};
		}
	}
	return null;
}

interface TagsResponse {
	query?: {
		tags?: {
			name: string;
			defined?: boolean;
			active?: boolean;
			source?: string[];
			hitcount?: number;
		}[];
	};
}

export type ManageTagsOperation =
	"create" | "delete" | "activate" | "deactivate";

/**
 * Creates, deletes, activates or deactivates a tag. Deactivating undefines
 * the tag, and drops it if no edit has it. Needs the managechangetags right,
 * and deletechangetags to delete.
 */
export async function manageChangeTag(
	session: Session,
	operation: ManageTagsOperation,
	name: string,
	reason?: string,
): Promise<void> {
	await session.request(
		{
			action: "managetags",
			operation,
			tag: name,
			reason,
			ignorewarnings: true,
		},
		{ method: "POST", tokenType: "csrf" },
	);
}
