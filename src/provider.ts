import type {
	DataSource,
	DataSourceClass,
	Diagnostics,
	Provider,
	Resource,
	ResourceClass,
	State,
} from "terrably";
import { Attribute, Schema, types } from "terrably";
import type { Session } from "./client/session.js";
import { createSession } from "./client/session.js";
import { MediawikiApiRequestDataSource } from "./data-sources/api-request.js";
import { MediawikiPageDataSource } from "./data-sources/page.js";
import { MediawikiSiteinfoDataSource } from "./data-sources/siteinfo.js";
import { errorMessage } from "./errors.js";
import { MediawikiChangeTag } from "./resources/change-tag.js";
import { MediawikiFile } from "./resources/file.js";
import { MediawikiPage } from "./resources/page.js";
import { MediawikiPageProtection } from "./resources/page-protection.js";
import { MediawikiUser } from "./resources/user.js";
import { MediawikiUserGroups } from "./resources/user_groups.js";

function setting(config: State, name: string, env: string): string | undefined {
	const value = config[name];
	if (typeof value === "string" && value !== "") {
		return value;
	}
	return process.env[env] || undefined;
}

export class MediawikiProvider implements Provider {
	#session: Session | undefined;

	get session(): Session {
		if (!this.#session) {
			throw new Error("The provider is not configured yet");
		}
		return this.#session;
	}

	getFullName(): string {
		// Must match the source in required_providers
		return "registry.terraform.io/femiwiki/mediawiki";
	}

	getModelPrefix(): string {
		return "mediawiki";
	}

	getProviderSchema(_diags: Diagnostics): Schema {
		return new Schema([
			new Attribute("api_url", types.string(), {
				optional: true,
				description:
					"URL of the wiki's api.php. Defaults to the MEDIAWIKI_API_URL environment variable.",
			}),
			new Attribute("username", types.string(), {
				optional: true,
				description:
					"Bot password user name, like `Admin@terraform`. Defaults to MEDIAWIKI_USERNAME.",
				descriptionKind: "markdown",
			}),
			new Attribute("password", types.string(), {
				optional: true,
				sensitive: true,
				description: "Bot password. Defaults to MEDIAWIKI_PASSWORD.",
			}),
			new Attribute("access_token", types.string(), {
				optional: true,
				sensitive: true,
				description:
					"OAuth 2.0 access token, used instead of a bot password. Defaults to MEDIAWIKI_ACCESS_TOKEN.",
			}),
		]);
	}

	validateConfig(_diags: Diagnostics, _config: State): void {}

	async configure(diags: Diagnostics, config: State): Promise<void> {
		const apiUrl = setting(config, "api_url", "MEDIAWIKI_API_URL");
		if (!apiUrl) {
			diags.addError(
				"Missing API URL",
				"Set api_url in the provider block or the MEDIAWIKI_API_URL environment variable.",
				["api_url"],
			);
			return;
		}
		const username = setting(config, "username", "MEDIAWIKI_USERNAME");
		const password = setting(config, "password", "MEDIAWIKI_PASSWORD");
		if (Boolean(username) !== Boolean(password)) {
			diags.addError(
				"Incomplete bot password",
				"Set both username and password, or neither.",
			);
			return;
		}
		try {
			this.#session = await createSession({
				apiUrl,
				username,
				password,
				accessToken: setting(config, "access_token", "MEDIAWIKI_ACCESS_TOKEN"),
			});
		} catch (error) {
			diags.addError("Could not connect to the wiki", errorMessage(error));
		}
	}

	getResources(): ResourceClass[] {
		return [
			MediawikiChangeTag,
			MediawikiFile,
			MediawikiPage,
			MediawikiPageProtection,
			MediawikiUser,
			MediawikiUserGroups,
		];
	}

	getDataSources(): DataSourceClass[] {
		return [
			MediawikiApiRequestDataSource,
			MediawikiPageDataSource,
			MediawikiSiteinfoDataSource,
		];
	}

	newResource(cls: ResourceClass): Resource {
		return new cls(this);
	}

	newDataSource(cls: DataSourceClass): DataSource {
		return new cls(this);
	}
}
