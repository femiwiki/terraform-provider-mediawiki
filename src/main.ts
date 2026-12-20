import { serve } from "terrably";
import { MediawikiProvider } from "./provider.js";

// serve() doesn't read TF_PLUGIN_DEBUG itself, though terrably check relies on it
const dev =
	process.argv.includes("--dev") || process.env.TF_PLUGIN_DEBUG === "1";

serve(new MediawikiProvider(), { dev }).catch((err) => {
	process.stderr.write(`Fatal: ${String(err)}\n`);
	process.exit(1);
});
