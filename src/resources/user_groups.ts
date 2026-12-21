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
import { changeGroups, getUser } from "../client/users.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value !== "" ? value : undefined;
}

function stringArray(value: unknown): string[] {
	return Array.isArray(value)
		? value.filter((v): v is string => typeof v === "string")
		: [];
}

export class MediawikiUserGroups implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "user_groups";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("id", types.string(), {
				computed: true,
				description: "The user name as the wiki normalizes it.",
			}),
			new Attribute("user", types.string(), {
				required: true,
				requiresReplace: true,
				description: "User name whose groups are managed.",
			}),
			new Attribute("groups", types.set(types.string()), {
				required: true,
				description:
					"Every explicit group the user belongs to, like `bot` or `sysop`. Groups not listed are removed. Implicit groups like `user` and `autoconfirmed` are not listed.",
				descriptionKind: "markdown",
			}),
			new Attribute("reason", types.string(), {
				optional: true,
				description: "Reason recorded in the user rights log.",
			}),
		]);
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		return (await this.#apply(ctx, planned)) ?? { ...planned, id: null };
	}

	async update(
		ctx: UpdateContext,
		current: State,
		planned: State,
	): Promise<State> {
		return (await this.#apply(ctx, planned)) ?? current;
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const user = await getUser(this.#provider.session, String(current.user));
			if (!user) {
				return null;
			}
			return { ...current, id: user.name, groups: user.groups };
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not read the user's groups",
				errorMessage(error),
			);
			return current;
		}
	}

	async delete(ctx: DeleteContext, current: State): Promise<void> {
		try {
			const session = this.#provider.session;
			const name = String(current.user);
			const user = await getUser(session, name);
			if (!user) {
				return;
			}
			const managed = new Set(stringArray(current.groups));
			await changeGroups(
				session,
				name,
				[],
				user.groups.filter((g) => managed.has(g)),
				optionalString(current.reason),
			);
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not remove the user's groups",
				errorMessage(error),
			);
		}
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const state = await this.read(ctx, { user: id, groups: [], reason: null });
		if (state === null) {
			ctx.diagnostics.addError("User not found", `${id} does not exist.`);
		}
		return state;
	}

	async #apply(ctx: CreateContext, planned: State): Promise<State | null> {
		const session = this.#provider.session;
		const name = String(planned.user);
		const wanted = stringArray(planned.groups);
		try {
			const user = await getUser(session, name);
			if (!user) {
				throw new Error(`${name} does not exist`);
			}
			const current = new Set(user.groups);
			const wantedSet = new Set(wanted);
			await changeGroups(
				session,
				name,
				wanted.filter((g) => !current.has(g)),
				user.groups.filter((g) => !wantedSet.has(g)),
				optionalString(planned.reason),
			);
			const after = await getUser(session, name);
			const missing = wanted.filter((g) => !after?.groups.includes(g));
			if (missing.length > 0) {
				// userrights skips groups the caller can't add without an error
				throw new Error(
					`Could not add ${name} to ${missing.join(", ")}. Check that the groups exist and that the provider may change them: bot passwords need a grant with the userrights right, which MediaWiki core doesn't define.`,
				);
			}
			return { ...planned, id: after?.name ?? name };
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not change the user's groups",
				errorMessage(error),
			);
			return null;
		}
	}
}
