import type { DataSource, Provider, ReadDataContext, State } from "terrably";
import { Attribute, Schema, types } from "terrably";
import { getRequest } from "../client/query.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

export class MediawikiApiRequestDataSource implements DataSource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "api_request";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("parameters", types.map(types.string()), {
				required: true,
				description:
					'Action API parameters, like `{ list = "allpages", apnamespace = "4" }`. `action` defaults to `query`. Separate multiple values with `|`. The request is sent with GET, so only read actions work.',
				descriptionKind: "markdown",
			}),
			new Attribute("result", types.string(), {
				computed: true,
				description:
					"The response as JSON, in format version 2. Decode it with `jsondecode`.",
				descriptionKind: "markdown",
			}),
		]);
	}

	async read(ctx: ReadDataContext, config: State): Promise<State | null> {
		const parameters = (config.parameters ?? {}) as Record<string, string>;
		try {
			const result = await getRequest(this.#provider.session, parameters);
			return { parameters, result: JSON.stringify(result) };
		} catch (error) {
			ctx.diagnostics.addError("API request failed", errorMessage(error));
			return null;
		}
	}
}
