import type { DataSource, Provider, ReadDataContext, State } from "terrably";
import { Attribute, Schema, types } from "terrably";
import { getSiteInfo } from "../client/siteinfo.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

function scalars(general: Record<string, unknown>): Record<string, string> {
	const result: Record<string, string> = {};
	for (const [key, value] of Object.entries(general)) {
		if (["string", "number", "boolean"].includes(typeof value)) {
			result[key] = String(value);
		}
	}
	return result;
}

export class MediawikiSiteinfoDataSource implements DataSource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "siteinfo";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("sitename", types.string(), { computed: true }),
			new Attribute("version", types.string(), {
				computed: true,
				description: "MediaWiki version, like `1.45.0`.",
				descriptionKind: "markdown",
			}),
			new Attribute("server", types.string(), { computed: true }),
			new Attribute("main_page", types.string(), { computed: true }),
			new Attribute("language", types.string(), {
				computed: true,
				description: "Content language code.",
			}),
			new Attribute("general", types.map(types.string()), {
				computed: true,
				description:
					"Every plain value of the general site information, as strings.",
			}),
			new Attribute("namespaces", types.map(types.string()), {
				computed: true,
				description:
					'Local name of each namespace, by namespace ID, like `namespaces["4"]` for the project namespace.',
				descriptionKind: "markdown",
			}),
			new Attribute("extensions", types.map(types.string()), {
				computed: true,
				description:
					"Version of each installed extension, by name. The version is empty when unknown.",
			}),
			new Attribute("skins", types.list(types.string()), {
				computed: true,
				description: "Codes of the installed skins.",
			}),
		]);
	}

	async read(ctx: ReadDataContext, _config: State): Promise<State | null> {
		try {
			const info = await getSiteInfo(this.#provider.session);
			const general = info.general;
			return {
				sitename: general.sitename,
				version: String(general.generator).replace(/^MediaWiki /, ""),
				server: general.server,
				main_page: general.mainpage,
				language: general.lang,
				general: scalars(general),
				namespaces: info.namespaces,
				extensions: info.extensions,
				skins: info.skins,
			};
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not read the site information",
				errorMessage(error),
			);
			return null;
		}
	}
}
