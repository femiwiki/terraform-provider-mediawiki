// m3api only declares types for its entry point, so map its other modules
declare module "m3api/core.js" {
	export * from "m3api/types/core.js";
}
declare module "m3api/fetch.js" {
	export * from "m3api/types/fetch.js";
}
