import type { Session } from "./session.js";

export interface Page {
	title: string;
	pageId: number;
	text: string;
	contentModel: string;
	revisionId: number;
}

export interface EditOptions {
	title: string;
	text: string;
	summary?: string;
	contentModel?: string;
	/** "create" fails if the page exists; "update" fails if it doesn't. */
	mode: "create" | "update";
}

/** Returns the latest revision of a page, or null if the page doesn't exist. */
export async function getPage(
	session: Session,
	title: string,
): Promise<Page | null> {
	const response = await session.request({
		action: "query",
		titles: title,
		prop: "revisions",
		rvprop: ["ids", "content", "contentmodel"],
		rvslots: "main",
	});
	const page = response.query?.pages?.[0];
	if (!page || page.missing || page.invalid) {
		return null;
	}
	const revision = page.revisions[0];
	return {
		title: page.title,
		pageId: page.pageid,
		text: revision.slots.main.content,
		contentModel: revision.slots.main.contentmodel,
		revisionId: revision.revid,
	};
}

/** Saves a page and returns the new revision ID. */
export async function editPage(
	session: Session,
	options: EditOptions,
): Promise<number> {
	const response = await session.request(
		{
			action: "edit",
			title: options.title,
			text: options.text,
			summary: options.summary,
			contentmodel: options.contentModel,
			createonly: options.mode === "create",
			nocreate: options.mode === "update",
		},
		{ method: "POST", tokenType: "csrf" },
	);
	return response.edit.newrevid ?? response.edit.oldrevid;
}

export async function deletePage(
	session: Session,
	title: string,
	reason?: string,
): Promise<void> {
	await session.request(
		{ action: "delete", title, reason },
		{ method: "POST", tokenType: "csrf" },
	);
}
