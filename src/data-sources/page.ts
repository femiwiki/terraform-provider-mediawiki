import type { DataSource, Provider, ReadDataContext, State } from "terrably";
import { Attribute, Schema, types } from "terrably";
import { getPage } from "../client/pages.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

export class MediawikiPageDataSource implements DataSource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "page";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("title", types.string(), {
				required: true,
				description: "Title of the page, including its namespace.",
			}),
			new Attribute("id", types.string(), {
				computed: true,
				description: "The normalized page title.",
			}),
			new Attribute("text", types.string(), {
				computed: true,
				description: "Content of the latest revision.",
			}),
			new Attribute("content_model", types.string(), { computed: true }),
			new Attribute("page_id", types.number(), { computed: true }),
			new Attribute("revision_id", types.number(), { computed: true }),
		]);
	}

	async read(ctx: ReadDataContext, config: State): Promise<State | null> {
		const title = String(config.title);
		try {
			const page = await getPage(this.#provider.session, title);
			if (!page) {
				ctx.diagnostics.addError("Page not found", `${title} does not exist.`, [
					"title",
				]);
				return null;
			}
			return {
				title,
				id: page.title,
				text: page.text,
				content_model: page.contentModel,
				page_id: page.pageId,
				revision_id: page.revisionId,
			};
		} catch (error) {
			ctx.diagnostics.addError("Could not read the page", errorMessage(error));
			return null;
		}
	}
}
