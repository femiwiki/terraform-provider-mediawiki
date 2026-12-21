import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type {
	CreateContext,
	DeleteContext,
	ImportContext,
	PlanContext,
	Provider,
	ReadContext,
	Resource,
	State,
	UpdateContext,
} from "terrably";
import { Attribute, Schema, types, Unknown } from "terrably";
import type { FileInfo } from "../client/files.js";
import { fileTitle, getFileInfo, uploadFile } from "../client/files.js";
import { deletePage } from "../client/pages.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";
import { optionalString, withoutUnknowns } from "../values.js";

function sha1(content: Buffer): string {
	return createHash("sha1").update(content).digest("hex");
}

function fromInfo(info: FileInfo): State {
	return {
		id: info.title,
		page_id: info.pageId,
		url: info.url,
		size: info.size,
		mime_type: info.mime,
		sha1: info.sha1,
	};
}

export class MediawikiFile implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "file";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("id", types.string(), {
				computed: true,
				description: "Title of the file page, like `File:Logo.png`.",
				descriptionKind: "markdown",
			}),
			new Attribute("filename", types.string(), {
				required: true,
				requiresReplace: true,
				description: "Name of the file on the wiki, like `Logo.png`.",
				descriptionKind: "markdown",
			}),
			new Attribute("source", types.string(), {
				required: true,
				description:
					"Path of the local file to upload. A new version is uploaded when its content differs from the wiki's.",
			}),
			new Attribute("comment", types.string(), {
				optional: true,
				description: "Upload summary for versions uploaded by Terraform.",
			}),
			new Attribute("text", types.string(), {
				optional: true,
				description:
					"Text of the file description page, used only when the file is first uploaded.",
			}),
			new Attribute("sha1", types.string(), {
				computed: true,
				description: "SHA-1 hash of the latest version, in hexadecimal.",
			}),
			new Attribute("size", types.number(), {
				computed: true,
				description: "Size of the latest version in bytes.",
			}),
			new Attribute("mime_type", types.string(), { computed: true }),
			new Attribute("url", types.string(), {
				computed: true,
				description: "URL of the latest version.",
			}),
			new Attribute("page_id", types.number(), { computed: true }),
		]);
	}

	async plan(
		ctx: PlanContext,
		current: State | null,
		planned: State,
	): Promise<State> {
		if (!current || typeof planned.source !== "string") {
			return planned;
		}
		let hash: string;
		try {
			hash = sha1(await readFile(planned.source));
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not read the source file",
				errorMessage(error),
				["source"],
			);
			return planned;
		}
		if (hash === current.sha1) {
			return planned;
		}
		return {
			...planned,
			sha1: hash,
			size: Unknown,
			mime_type: Unknown,
			url: Unknown,
		};
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		return (
			(await this.#upload(ctx, planned, "upload")) ?? withoutUnknowns(planned)
		);
	}

	async update(
		ctx: UpdateContext,
		current: State,
		planned: State,
	): Promise<State> {
		if (planned.sha1 === current.sha1) {
			return planned;
		}
		return (
			(await this.#upload(ctx, planned, "upload a new version of")) ?? current
		);
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const info = await getFileInfo(
				this.#provider.session,
				String(current.filename),
			);
			return info ? { ...current, ...fromInfo(info) } : null;
		} catch (error) {
			ctx.diagnostics.addError("Could not read the file", errorMessage(error));
			return current;
		}
	}

	async delete(ctx: DeleteContext, current: State): Promise<void> {
		try {
			await deletePage(
				this.#provider.session,
				fileTitle(String(current.filename)),
				optionalString(current.comment),
			);
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not delete the file",
				errorMessage(error),
			);
		}
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const filename = id.replace(/^(file|image):/i, "");
		const state = await this.read(ctx, {
			filename,
			// Set it in the configuration; the next apply uploads it if it differs
			source: null,
			comment: null,
			text: null,
		});
		if (state === null) {
			ctx.diagnostics.addError("File not found", `${id} is not uploaded.`);
		}
		return state;
	}

	async #upload(
		ctx: CreateContext,
		planned: State,
		verb: string,
	): Promise<State | null> {
		const session = this.#provider.session;
		const filename = String(planned.filename);
		try {
			const content = await readFile(String(planned.source));
			await uploadFile(session, {
				filename,
				// PHP ignores file parts without a file name
				content: new File([content], filename),
				comment: optionalString(planned.comment),
				text: optionalString(planned.text),
			});
			const info = await getFileInfo(session, filename);
			if (!info) {
				throw new Error(`${filename} is missing right after it was uploaded`);
			}
			return { ...planned, ...fromInfo(info) };
		} catch (error) {
			ctx.diagnostics.addError(
				`Could not ${verb} the file`,
				errorMessage(error),
			);
			return null;
		}
	}
}
