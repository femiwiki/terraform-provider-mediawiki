# terraform-provider-mediawiki

A Terraform and OpenTofu provider for [MediaWiki], written in TypeScript.

It is in early development and has no resources yet.

## Scope

This provider covers MediaWiki core and the extensions bundled with MediaWiki.
Other extensions belong in providers of their own. The API client and login
code will be kept apart from the provider code so that it can later become a
library for such providers.

## Development

The provider is built with [terrably]. Dependencies are managed with npm, and
terrably compiles the provider into a single executable with [Bun].

```sh
npm ci
npm run typecheck
npm run build  # writes bin/terraform-provider-mediawiki
```

`npm run check` runs terrably's protocol checks against the provider. It needs
at least one resource, so it fails until the first one is added.

[MediaWiki]: https://www.mediawiki.org/
[terrably]: https://github.com/paambaati/terrably
[Bun]: https://bun.com/
