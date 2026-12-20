// The API client layer. It must not depend on terrably, so that it can later
// become a library for providers of other extensions.
import { FetchSession } from "m3api/fetch.js";
import { CookieJar } from "tough-cookie";

export const USER_AGENT =
	"terraform-provider-mediawiki (https://github.com/femiwiki/terraform-provider-mediawiki)";

// Keeps cookies itself: m3api's Node session relies on an undici dispatcher,
// which Bun's fetch ignores, so logins would lose their session.
export class Session extends FetchSession {
	readonly #jar = new CookieJar();

	override async fetch(
		resource: URL,
		fetchOptions: RequestInit,
	): Promise<Response> {
		const url = String(resource);
		const headers = new Headers(fetchOptions.headers);
		const cookie = await this.#jar.getCookieString(url);
		if (cookie) {
			headers.set("cookie", cookie);
		}
		const response = await fetch(resource, { ...fetchOptions, headers });
		for (const setCookie of response.headers.getSetCookie()) {
			await this.#jar.setCookie(setCookie, url);
		}
		return response;
	}
}

export interface SessionConfig {
	apiUrl: string;
	/** A bot password user name, like "Admin@terraform". */
	username?: string;
	password?: string;
	/** An OAuth 2.0 access token, for example from an owner-only client. */
	accessToken?: string;
}

export async function createSession(config: SessionConfig): Promise<Session> {
	const session = new Session(
		config.apiUrl,
		{ formatversion: 2, errorformat: "plaintext" },
		{
			userAgent: USER_AGENT,
			...(config.accessToken ? { accessToken: config.accessToken } : {}),
		},
	);

	if (config.username && config.password) {
		const response = await session.request(
			{
				action: "login",
				lgname: config.username,
				lgpassword: config.password,
			},
			{ method: "POST", tokenType: "login", tokenName: "lgtoken" },
		);
		if (response.login?.result !== "Success") {
			throw new Error(
				`Login as ${config.username} failed: ${response.login?.reason?.text ?? response.login?.result}`,
			);
		}
		session.tokens.clear();
	}

	return session;
}
