import type { Session } from "./session.js";

/**
 * Sends a GET request to the Action API and returns the response. Write
 * actions must be POSTed, so they fail here.
 */
export async function getRequest(
	session: Session,
	params: Record<string, string>,
): Promise<unknown> {
	return session.request({ action: "query", ...params }, { method: "GET" });
}
