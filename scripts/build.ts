// Compiles the provider for the host platform, keeping the SDK's NOTICE terms.
import { copyFile, mkdir } from "node:fs/promises";

import { $ } from "bun";

const outDir = "dist";
const outFile = `${outDir}/terraform-provider-mediawiki`;
const sdkWarning = "TypeScript Terraform Provider SDK by Entropitor";

await mkdir(outDir, { recursive: true });
await $`bun build src/index.ts --compile --outfile ${outFile}`;

const binary = await Bun.file(outFile).text();
if (!binary.includes(sdkWarning)) {
	throw new Error(
		`The SDK runtime warning ("${sdkWarning}") is missing from ${outFile}. The SDK's NOTICE requires keeping it.`,
	);
}

await copyFile("NOTICE", `${outDir}/NOTICE`);
