import { providerBuilder, schema, tf } from "@entropitor/terraform-provider-sdk";
import { Effect } from "effect";

export const mediawikiProviderBuilder = providerBuilder({
  schema: schema({
    api_url: tf.required.string(),
  }),

  configure({ config }) {
    return Effect.succeed({
      $state: { apiUrl: config.api_url },
    });
  },
});
