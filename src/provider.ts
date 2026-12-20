import type {
	DataSource,
	DataSourceClass,
	Diagnostics,
	Provider,
	Resource,
	ResourceClass,
	State,
} from "terrably";
import { Attribute, Schema, types } from "terrably";

export class MediawikiProvider implements Provider {
	apiUrl = "";

	getFullName(): string {
		// Must match the source in required_providers
		return "registry.terraform.io/femiwiki/mediawiki";
	}

	getModelPrefix(): string {
		return "mediawiki";
	}

	getProviderSchema(_diags: Diagnostics): Schema {
		return new Schema([
			new Attribute("api_url", types.string(), {
				required: true,
				description: "URL of the wiki's api.php.",
			}),
		]);
	}

	validateConfig(_diags: Diagnostics, _config: State): void {}

	configure(_diags: Diagnostics, config: State): void {
		this.apiUrl = String(config.api_url);
	}

	getResources(): ResourceClass[] {
		return [];
	}

	getDataSources(): DataSourceClass[] {
		return [];
	}

	newResource(cls: ResourceClass): Resource {
		return new cls(this);
	}

	newDataSource(cls: DataSourceClass): DataSource {
		return new cls(this);
	}
}
