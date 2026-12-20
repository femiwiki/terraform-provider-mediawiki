import type { Session } from "./session.js";

export interface FileInfo {
	/** Full title, like "File:Logo.png". */
	title: string;
	pageId: number;
	url: string;
	descriptionUrl: string;
	size: number;
	mime: string;
	sha1: string;
	timestamp: string;
}

export interface UploadOptions {
	/** Target file name, without the namespace. */
	filename: string;
	/** The content. It needs a name, or PHP ignores it; any name works. */
	content: File;
	comment?: string;
	/** Text of the description page, when the file is new. */
	text?: string;
}

/** Returns the latest version of a file, or null if no file is uploaded. */
export async function getFileInfo(
	session: Session,
	filename: string,
): Promise<FileInfo | null> {
	const response = await session.request({
		action: "query",
		titles: fileTitle(filename),
		prop: "imageinfo",
		iiprop: ["url", "size", "mime", "sha1", "timestamp"],
	});
	const page = response.query?.pages?.[0];
	const info = page?.imageinfo?.[0];
	if (!page || page.invalid || !info) {
		return null;
	}
	return {
		title: page.title,
		pageId: page.pageid ?? 0,
		url: info.url,
		descriptionUrl: info.descriptionurl,
		size: info.size,
		mime: info.mime,
		sha1: info.sha1,
		timestamp: info.timestamp,
	};
}

/** Uploads a file, or a new version of it. Warnings, like duplicates, are ignored. */
export async function uploadFile(
	session: Session,
	options: UploadOptions,
): Promise<void> {
	const response = await session.request(
		{
			action: "upload",
			filename: options.filename,
			file: options.content,
			comment: options.comment,
			text: options.text,
			ignorewarnings: true,
		},
		{ method: "POST", tokenType: "csrf" },
	);
	const result = response.upload?.result;
	if (result !== "Success") {
		throw new Error(
			`Upload of ${options.filename} did not succeed: ${JSON.stringify(response.upload)}`,
		);
	}
}

/** Prefixes a file name with the canonical file namespace, unless it has one. */
export function fileTitle(filename: string): string {
	return /^(file|image):/i.test(filename) ? filename : `File:${filename}`;
}
