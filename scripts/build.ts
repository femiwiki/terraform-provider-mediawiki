// Compiles the provider into a single executable for the host platform.
//
// The SDK's NOTICE requires that provider users see its runtime warning and
// that NOTICE ships with the provider, so this script fails if the warning is
// missing from the binary and copies NOTICE next to it.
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
