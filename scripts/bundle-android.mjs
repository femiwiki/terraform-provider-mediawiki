// Builds the android_arm64 release directory: a launcher script that runs a
// JS bundle with Termux's node, since Bun has no Android target.
import { chmod, copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";

const [outDir, executableName] = process.argv.slice(2);
if (!outDir || !executableName) {
	throw new Error("Usage: node scripts/bundle-android.mjs <out-dir> <name>");
}

const require = createRequire(import.meta.url);
// terrably's exports hide package.json; its entry point is dist/src/index.js
const terrablyDir = path.resolve(require.resolve("terrably"), "../../..");
const protobufjsDir = path.dirname(
	createRequire(path.join(terrablyDir, "package.json")).resolve(
		"protobufjs/package.json",
	),
);

await mkdir(path.join(outDir, "proto"), { recursive: true });

// The same esbuild options terrably build uses before bun --compile
await build({
	entryPoints: ["src/main.ts"],
	bundle: true,
	format: "cjs",
	platform: "node",
	target: "node22",
	outfile: path.join(outDir, "provider.cjs"),
	alias: { protobufjs: protobufjsDir },
	logLevel: "warning",
});

const protoDir = path.join(terrablyDir, "proto");
for (const file of await readdir(protoDir)) {
	await copyFile(path.join(protoDir, file), path.join(outDir, "proto", file));
}

const launcher = path.join(outDir, executableName);
await writeFile(
	launcher,
	`#!/data/data/com.termux/files/usr/bin/sh
dir=$(dirname "$0")
if ! command -v node >/dev/null 2>&1; then
	echo "terraform-provider-mediawiki needs Node.js: pkg install nodejs" >&2
	exit 1
fi
TF_PROTO_DIR="$dir/proto" exec node "$dir/provider.cjs" "$@"
`,
);
await chmod(launcher, 0o755);
