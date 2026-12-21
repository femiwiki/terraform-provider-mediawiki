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
import { Attribute, Schema, types } from "terrably";
import { createAccount, getUser } from "../client/users.js";
import { errorMessage } from "../errors.js";
import type { MediawikiProvider } from "../provider.js";

function optionalString(value: unknown): string | undefined {
	return typeof value === "string" && value !== "" ? value : undefined;
}

// Attributes that are sent only when the account is created
const CREATION_ONLY = ["password", "email", "real_name"] as const;

export class MediawikiUser implements Resource {
	readonly #provider: MediawikiProvider;

	constructor(provider: Provider) {
		this.#provider = provider as MediawikiProvider;
	}

	getName(): string {
		return "user";
	}

	getSchema(): Schema {
		return new Schema([
			new Attribute("id", types.string(), {
				computed: true,
				description: "The user name as the wiki normalizes it.",
			}),
			new Attribute("name", types.string(), {
				required: true,
				requiresReplace: true,
				description: "User name of the account.",
			}),
			new Attribute("password", types.string(), {
				optional: true,
				sensitive: true,
				description:
					"Password of the new account. Required to create an account. Only used at creation: MediaWiki can't change another user's password through the API.",
			}),
			new Attribute("email", types.string(), {
				optional: true,
				description: "Email address. Only used at creation.",
			}),
			new Attribute("real_name", types.string(), {
				optional: true,
				description: "Real name. Only used at creation.",
			}),
			new Attribute("reason", types.string(), {
				optional: true,
				description: "Reason recorded in the account creation log.",
			}),
			new Attribute("user_id", types.number(), { computed: true }),
			new Attribute("registration", types.string(), {
				computed: true,
				description: "When the account was created, as an ISO 8601 timestamp.",
			}),
		]);
	}

	async create(ctx: CreateContext, planned: State): Promise<State> {
		const session = this.#provider.session;
		const name = String(planned.name);
		const failed = { ...planned, id: null, user_id: null, registration: null };
		const password = optionalString(planned.password);
		if (!password) {
			ctx.diagnostics.addError(
				"Missing password",
				`Set password to create the account ${name}.`,
				["password"],
			);
			return failed;
		}
		try {
			if (await getUser(session, name)) {
				ctx.diagnostics.addError(
					"Account already exists",
					`${name} already exists. Import it with terraform import instead.`,
				);
				return failed;
			}
			await createAccount(session, {
				name,
				password,
				email: optionalString(planned.email),
				realName: optionalString(planned.real_name),
				reason: optionalString(planned.reason),
			});
			const user = await getUser(session, name);
			if (!user) {
				throw new Error(`${name} is missing right after it was created`);
			}
			return {
				...planned,
				id: user.name,
				user_id: user.userId,
				registration: user.registration,
			};
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not create the account",
				errorMessage(error),
			);
			return failed;
		}
	}

	plan(ctx: PlanContext, current: State | null, planned: State): State {
		if (!current) {
			return planned;
		}
		for (const name of CREATION_ONLY) {
			// A null value comes from an import, so it may be filled in
			if (current[name] !== null && planned[name] !== current[name]) {
				ctx.diagnostics.addError(
					`${name} can't be changed`,
					`${name} is only used when the account is created, and MediaWiki can't change it on another user's account. Restore the previous value, or remove the resource from the state and import it again.`,
					[name],
				);
			}
		}
		return planned;
	}

	update(_ctx: UpdateContext, current: State, planned: State): State {
		return {
			...planned,
			user_id: current.user_id,
			registration: current.registration,
		};
	}

	async read(ctx: ReadContext, current: State): Promise<State | null> {
		try {
			const user = await getUser(this.#provider.session, String(current.name));
			if (!user) {
				return null;
			}
			return {
				...current,
				id: user.name,
				user_id: user.userId,
				registration: user.registration,
			};
		} catch (error) {
			ctx.diagnostics.addError(
				"Could not read the account",
				errorMessage(error),
			);
			return current;
		}
	}

	delete(ctx: DeleteContext, current: State): void {
		ctx.diagnostics.addWarning(
			"The account is not deleted",
			`MediaWiki can't delete accounts, so ${String(current.name)} was only removed from the state.`,
		);
	}

	async import(ctx: ImportContext, id: string): Promise<State | null> {
		const state = await this.read(ctx, {
			name: id,
			password: null,
			email: null,
			real_name: null,
			reason: null,
		});
		if (state === null) {
			ctx.diagnostics.addError("Account not found", `${id} does not exist.`);
		}
		return state;
	}
}
