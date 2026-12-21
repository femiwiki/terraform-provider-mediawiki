import type {
	CreateContext,
	DeleteContext,
	ImportContext,
	Provider,
	ReadContext,
	Resource,
	State,
	UpdateContext,
} from "terrably";
import { Attribute, Schema, types } from "terrably";
import { getChangeTag, manageChangeTag } from "../client/tags.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";
import { optionalString, withoutUnknowns } from "../values.js";

export class MediawikiChangeTag implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "change_tag";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("id", types.string(), {
				computed: true,
				description: "The tag name.",
			}),
			new Attribute("name", types.string(), {
				required: true,
				requiresReplace: true,
				description:
					"Name of the tag. Its display name and description are the pages `MediaWiki:Tag-<name>` and `MediaWiki:Tag-<name>-description`.",
				descriptionKind: "markdown",
			}),
			new Attribute("reason", types.string(), {
				optional: true,
				description: "Reason logged for changes made by Terraform.",
			}),
			new Attribute("delete_on_destroy", types.bool(), {
				optional: true,
				computed: true,
				default: false,
				description:
					"Whether destroying the resource deletes the tag, removing it from every edit. Otherwise the tag is deactivated, and edits keep it.",
			}),
		]);
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		const session = this.#provider.session;
		const name = String(planned.name);
		try {
			// A deactivated tag that edits still have can't be created again
			const existing = await getChangeTag(session, name);
			await manageChangeTag(
				session,
				existing ? "activate" : "create",
				name,
				optionalString(planned.reason),
			);
			return { ...planned, id: name };
		} catch (error) {
			ctx.diagnostics.addError("Could not create the tag", errorMessage(error));
			return withoutUnknowns(planned);
		}
	}

	update(_ctx: UpdateContext, _current: State, planned: State): State {
		// Only reason and delete_on_destroy can change, and both are kept in state
		return planned;
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const tag = await getChangeTag(
				this.#provider.session,
				String(current.name),
			);
			if (!tag?.defined) {
				return null;
			}
			return { ...current, id: tag.name };
		} catch (error) {
			ctx.diagnostics.addError("Could not read the tag", errorMessage(error));
			return current;
		}
	}

	async delete(ctx: DeleteContext, current: State): Promise<void> {
		try {
			await manageChangeTag(
				this.#provider.session,
				current.delete_on_destroy === true ? "delete" : "deactivate",
				String(current.name),
				optionalString(current.reason),
			);
		} catch (error) {
			ctx.diagnostics.addError("Could not delete the tag", errorMessage(error));
		}
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const state = await this.read(ctx, {
			name: id,
			reason: null,
			delete_on_destroy: false,
		});
		if (state === null) {
			ctx.diagnostics.addError("Tag not found", `${id} is not defined.`);
		}
		return state;
	}
}
