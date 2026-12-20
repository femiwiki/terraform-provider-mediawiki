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
import { deletePage, editPage, getPage } from "../client/pages.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

function canonicalJson(text: string): string | undefined {
	try {
		return JSON.stringify(JSON.parse(text));
	} catch {
		return undefined;
	}
}

// Whether two texts are the same once saved. MediaWiki drops trailing
// whitespace, and reformats JSON pages.
function sameText(a: unknown, b: unknown, contentModel: unknown): boolean {
	if (typeof a !== "string" || typeof b !== "string") {
		return false;
	}
	if (a.trimEnd() === b.trimEnd()) {
		return true;
	}
	if (contentModel === "json") {
		const json = canonicalJson(a);
		return json !== undefined && json === canonicalJson(b);
	}
	return false;
}

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

export class MediawikiPage implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "page";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("id", types.string(), {
				computed: true,
				description: "The page title.",
			}),
			new Attribute("title", types.string(), {
				required: true,
				requiresReplace: true,
				description: "Title of the page, including its namespace.",
			}),
			new Attribute("text", types.string(), {
				required: true,
				description: "Content of the page.",
			}),
			new Attribute("content_model", types.string(), {
				optional: true,
				computed: true,
				description:
					"Content model, like `wikitext` or `json`. Defaults to the wiki's default for the title.",
				descriptionKind: "markdown",
			}),
			new Attribute("summary", types.string(), {
				optional: true,
				description: "Edit summary for changes made by Terraform.",
			}),
			new Attribute("page_id", types.number(), { computed: true }),
			new Attribute("revision_id", types.number(), {
				computed: true,
				description: "ID of the latest revision.",
			}),
		]);
	}

	plan(_ctx: PlanContext, current: State | null, planned: State): State {
		if (!current) {
			return planned;
		}
		if (sameText(current.text, planned.text, current.content_model)) {
			planned.text = current.text;
		}
		const changed =
			planned.text !== current.text ||
			planned.content_model !== current.content_model;
		return changed ? { ...planned, revision_id: Unknown } : planned;
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		const saved = await this.#save(ctx, planned, "create");
		// Values must be known even after a failure
		return (
			saved ??
			Object.fromEntries(
				Object.entries(planned).map(([k, v]) => [k, v === Unknown ? null : v]),
			)
		);
	}

	async update(
		ctx: UpdateContext,
		current: State,
		planned: State,
	): Promise<State> {
		return (await this.#save(ctx, planned, "update")) ?? current;
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const page = await getPage(this.#provider.session, String(current.title));
			if (!page) {
				return null;
			}
			return {
				...current,
				id: page.title,
				// Keep the configured spelling, which MediaWiki may normalize
				title: current.title,
				text: sameText(page.text, current.text, page.contentModel)
					? current.text
					: page.text,
				content_model: page.contentModel,
				page_id: page.pageId,
				revision_id: page.revisionId,
			};
		} catch (error) {
			ctx.diagnostics.addError("Could not read the page", errorMessage(error));
			return current;
		}
	}

	async delete(ctx: DeleteContext, current: State): Promise<void> {
		try {
			await deletePage(
				this.#provider.session,
				String(current.title),
				optionalString(current.summary),
			);
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not delete the page",
				errorMessage(error),
			);
		}
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const state = await this.read(ctx, { title: id, summary: null });
		if (state === null) {
			ctx.diagnostics.addError("Page not found", `${id} does not exist.`);
		}
		return state;
	}

	async #save(
		ctx: CreateContext,
		planned: State,
		mode: "create" | "update",
	): Promise<State | null> {
		const session = this.#provider.session;
		const title = String(planned.title);
		const contentModel = optionalString(planned.content_model);
		try {
			await editPage(session, {
				title,
				text: String(planned.text),
				summary: optionalString(planned.summary),
				contentModel,
				mode,
			});
			const page = await getPage(session, title);
			if (!page) {
				throw new Error(`${title} disappeared right after it was saved`);
			}
			return {
				...planned,
				id: page.title,
				content_model: page.contentModel,
				page_id: page.pageId,
				revision_id: page.revisionId,
			};
		} catch (error) {
			ctx.diagnostics.addError(
				`Could not ${mode} the page`,
				errorMessage(error),
			);
			return null;
		}
	}
}
