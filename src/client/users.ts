import type { Session } from "./session.js";

export interface User {
	name: string;
	userId: number;
	/** ISO 8601 timestamp, or null for very old accounts. */
	registration: string | null;
	/** Explicit group memberships, without implicit groups like "user". */
	groups: string[];
	blocked: boolean;
}

export interface CreateAccountOptions {
	name: string;
	password: string;
	email?: string;
	realName?: string;
	reason?: string;
}

/** Returns a user account, or null if it doesn't exist. */
export async function getUser(
	session: Session,
	name: string,
): Promise<User | null> {
	const response = await session.request({
		action: "query",
		list: "users",
		ususers: name,
		usprop: ["blockinfo", "groupmemberships", "registration"],
	});
	const user = response.query?.users?.[0];
	if (!user || user.missing || user.invalid) {
		return null;
	}
	return {
		name: user.name,
		userId: user.userid,
		registration: user.registration ?? null,
		groups: (user.groupmemberships ?? [])
			.map((m: { group: string }) => m.group)
			.sort(),
		blocked: user.blockid !== undefined,
	};
}

/** Creates an account through the API's authentication framework. */
export async function createAccount(
	session: Session,
	options: CreateAccountOptions,
): Promise<void> {
	const response = await session.request(
		{
			action: "createaccount",
			username: options.name,
			password: options.password,
			retype: options.password,
			email: options.email,
			realname: options.realName,
			reason: options.reason,
			// Required, but only used by providers that redirect, like OAuth logins
			createreturnurl: "http://localhost/",
		},
		{ method: "POST", tokenType: "createaccount", tokenName: "createtoken" },
	);
	const result = response.createaccount;
	if (result?.status !== "PASS") {
		const message = result?.message ?? result?.messagecode;
		throw new Error(
			`Account creation returned ${result?.status}${message ? `: ${message}` : ""}`,
		);
	}
}

/** Adds and removes explicit group memberships of a user. */
export async function changeGroups(
	session: Session,
	name: string,
	add: string[],
	remove: string[],
	reason?: string,
): Promise<void> {
	if (add.length === 0 && remove.length === 0) {
		return;
	}
	await session.request(
		{
			action: "userrights",
			user: name,
			add: add.length > 0 ? add : undefined,
			remove: remove.length > 0 ? remove : undefined,
			reason,
		},
		{ method: "POST", tokenType: "userrights" },
	);
}

/** Blocks a user from editing indefinitely. */
export async function blockUser(
	session: Session,
	name: string,
	reason?: string,
): Promise<void> {
	await session.request(
		{ action: "block", user: name, expiry: "infinite", reason },
		{ method: "POST", tokenType: "csrf" },
	);
}
