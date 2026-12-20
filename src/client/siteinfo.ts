import type { Session } from "./session.js";

export interface SiteInfo {
	/** The "general" part of meta=siteinfo, as returned by the API. */
	general: Record<string, unknown>;
	/** Local name of each namespace, by ID. */
	namespaces: Record<string, string>;
	/** Version of each installed extension, by name. */
	extensions: Record<string, string>;
	skins: string[];
}

export async function getSiteInfo(session: Session): Promise<SiteInfo> {
	const response = await session.request({
		action: "query",
		meta: "siteinfo",
		siprop: ["general", "namespaces", "extensions", "skins"],
	});
	const query = response.query;
	const namespaces: Record<string, string> = {};
	for (const ns of Object.values<{ id: number; name: string }>(
		query.namespaces,
	)) {
		namespaces[String(ns.id)] = ns.name;
	}
	const extensions: Record<string, string> = {};
	for (const ext of query.extensions ?? []) {
		extensions[ext.name] = ext.version ?? "";
	}
	return {
		general: query.general,
		namespaces,
		extensions,
		skins: (query.skins ?? []).map((s: { code: string }) => s.code),
	};
}
