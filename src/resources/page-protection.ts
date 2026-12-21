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
import { getProtection, protectPage } from "../client/protection.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";
import { optionalString, withoutUnknowns } from "../values.js";

function levels(value: unknown): Record<string, string> {
	return value && typeof value === "object"
		? (value as Record<string, string>)
		: {};
}

export class MediawikiPageProtection implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "page_protection";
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
				description:
					"Title of the page, including its namespace. A page that doesn't exist can only be protected from creation.",
			}),
			new Attribute("protections", types.map(types.string()), {
				required: true,
				description:
					'Protection level for each action, like `{ edit = "sysop", move = "sysop" }`. Actions left out are unprotected.',
				descriptionKind: "markdown",
			}),
			new Attribute("expiry", types.string(), {
				optional: true,
				computed: true,
				default: "infinite",
				description:
					"When the protection expires, as a timestamp or a relative time like `1 month`. Applied only when the protection is changed.",
				descriptionKind: "markdown",
			}),
			new Attribute("cascade", types.bool(), {
				optional: true,
				computed: true,
				default: false,
				description:
					"Whether pages transcluded in this page are protected too. Works only with `sysop` edit protection.",
				descriptionKind: "markdown",
			}),
			new Attribute("reason", types.string(), {
				optional: true,
				description: "Reason logged for changes made by Terraform.",
			}),
			new Attribute("expiries", types.map(types.string()), {
				computed: true,
				description:
					"When each protection expires, as an ISO 8601 timestamp or `infinity`.",
				descriptionKind: "markdown",
			}),
		]);
	}

	plan(ctx: PlanContext, _current: State | null, planned: State): State {
		const changed = ["protections", "expiry", "cascade"].some((k) =>
			ctx.changedFields.has(k),
		);
		return changed ? { ...planned, expiries: Unknown } : planned;
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		return (
			(await this.#apply(ctx, planned, levels(planned.protections))) ??
			withoutUnknowns(planned)
		);
	}

	async update(
		ctx: UpdateContext,
		current: State,
		planned: State,
	): Promise<State> {
		const protectionChanged = ["protections", "expiry", "cascade"].some((k) =>
			ctx.changedFields.has(k),
		);
		if (!protectionChanged) {
			return planned;
		}
		const changes = { ...levels(planned.protections) };
		for (const action of Object.keys(levels(current.protections))) {
			changes[action] ??= "";
		}
		return (await this.#apply(ctx, planned, changes)) ?? current;
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const protection = await getProtection(
				this.#provider.session,
				String(current.title),
			);
			if (!protection) {
				return null;
			}
			return {
				...current,
				id: current.title,
				protections: protection.levels,
				cascade: protection.cascade,
				expiries: protection.expiries,
			};
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not read the page protection",
				errorMessage(error),
			);
			return current;
		}
	}

	async delete(ctx: DeleteContext, current: State): Promise<void> {
		const changes = Object.fromEntries(
			Object.keys(levels(current.protections)).map((action) => [action, ""]),
		);
		try {
			await protectPage(this.#provider.session, {
				title: String(current.title),
				levels: changes,
				reason: optionalString(current.reason),
			});
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not unprotect the page",
				errorMessage(error),
			);
		}
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const state = await this.read(ctx, {
			title: id,
			expiry: "infinite",
			reason: null,
		});
		if (state === null) {
			ctx.diagnostics.addError("Invalid title", `${id} is not a valid title.`);
		}
		return state;
	}

	async #apply(
		ctx: CreateContext,
		planned: State,
		changes: Record<string, string>,
	): Promise<State | null> {
		const session = this.#provider.session;
		const title = String(planned.title);
		try {
			await protectPage(session, {
				title,
				levels: changes,
				expiry: optionalString(planned.expiry),
				cascade: planned.cascade === true,
				reason: optionalString(planned.reason),
			});
			const protection = await getProtection(session, title);
			return {
				...planned,
				id: title,
				expiries: protection?.expiries ?? {},
			};
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not protect the page",
				errorMessage(error),
			);
			return null;
		}
	}
}
