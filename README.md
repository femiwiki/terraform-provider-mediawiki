# terraform-provider-mediawiki

A Terraform and OpenTofu provider for [MediaWiki], written in TypeScript.

It is in early development and has no resources yet.

## Scope

This provider covers MediaWiki core and the extensions bundled with MediaWiki.
Other extensions belong in providers of their own. The API client and login
code will be kept apart from the provider code so that it can later become a
library for such providers.

## Development

Dependencies are managed with npm, and the provider is compiled into a single
executable with [Bun].

```sh
npm ci
npm run typecheck
npm run build  # writes dist/terraform-provider-mediawiki
```

## SDK

The provider is built with the [TypeScript Terraform Provider SDK] by
entropitor BV. Upstream does not publish it, so it is installed from git from
the [terraform-provider-sdk-ts] and [hashicorp-plugin-ts] mirrors.

The SDK's [NOTICE](NOTICE) is part of its license terms:

- Every provider user sees a warning from the SDK that credits it. Do not
  remove or change it. `npm run build` fails if the warning is missing from the
  binary.
- NOTICE ships with the provider. `npm run build` copies it next to the binary.

[MediaWiki]: https://www.mediawiki.org/
[Bun]: https://bun.com/
[TypeScript Terraform Provider SDK]: https://github.com/entropitor/terraform-providers
[terraform-provider-sdk-ts]: https://github.com/chaotic-ground/terraform-provider-sdk-ts
[hashicorp-plugin-ts]: https://github.com/chaotic-ground/hashicorp-plugin-ts
