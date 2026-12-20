import type { State } from "terrably";
import { Unknown } from "terrably";

export function optionalString(value: unknown): string | undefined {
	return typeof value === "string" ? value : undefined;
}

/** Replaces unknown values, which must not be left in a state after apply. */
export function withoutUnknowns(state: State): State {
	return Object.fromEntries(
		Object.entries(state).map(([k, v]) => [k, v === Unknown ? null : v]),
	);
}
