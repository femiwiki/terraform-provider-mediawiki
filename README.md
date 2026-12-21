# terraform-provider-mediawiki

A Terraform and OpenTofu provider for [MediaWiki], written in TypeScript.

It is in early development.

## Usage

```hcl
terraform {
  required_providers {
    mediawiki = {
      source = "femiwiki/mediawiki"
    }
  }
}

provider "mediawiki" {
  api_url = "https://example.org/w/api.php"
  # Or set MEDIAWIKI_USERNAME and MEDIAWIKI_PASSWORD.
  username = "Admin@terraform"
  password = var.bot_password
}

resource "mediawiki_page" "rules" {
  title   = "Project:Rules"
  text    = file("rules.wikitext")
  summary = "Updated by Terraform"
}
```

The provider logs in with a [bot password] (`username` and `password`), or
sends an OAuth 2.0 `access_token`. Each setting falls back to an environment
variable: `MEDIAWIKI_API_URL`, `MEDIAWIKI_USERNAME`, `MEDIAWIKI_PASSWORD` and
`MEDIAWIKI_ACCESS_TOKEN`.

### `mediawiki_page`

| Attribute | | |
| --- | --- | --- |
| `title` | required | Title including the namespace. Changing it replaces the page. |
| `text` | required | Content. Trailing whitespace, and formatting of JSON pages, are not treated as changes. |
| `content_model` | optional | Like `wikitext` or `json`. Defaults to the wiki's choice for the title. |
| `summary` | optional | Edit summary for changes, and the reason for deletion. |
| `page_id`, `revision_id` | computed | |

Destroying the resource deletes the page. Import a page by its title:
`terraform import mediawiki_page.rules "Project:Rules"`.

Editing site CSS, JS or JSON pages needs the bot password's "Edit sitewide
and user CSS/JS/JSON" grant.

### `mediawiki_user`

Creates an account, for example for a bot.

```hcl
resource "mediawiki_user" "bot" {
  name     = "Example bot"
  password = var.bot_account_password
}
```

| Attribute | | |
| --- | --- | --- |
| `name` | required | User name. Changing it replaces the resource. |
| `password` | optional, sensitive | Needed to create the account. |
| `email`, `real_name` | optional | |
| `reason` | optional | Reason for the account creation log. |
| `user_id`, `registration` | computed | |

`password`, `email` and `real_name` are only sent when the account is
created. MediaWiki has no API for changing them on another user's account, so
changing them later fails at plan time. Values filled in after an import are
accepted.

MediaWiki can't delete accounts. Destroying the resource only removes it from
the state. Creating an account that already exists fails;
import it instead: `terraform import mediawiki_user.bot "Example bot"`.

Creating accounts needs the bot password's "Create accounts" grant.

### `mediawiki_user_groups`

Sets the groups a user explicitly belongs to.

```hcl
resource "mediawiki_user_groups" "bot" {
  user   = mediawiki_user.bot.name
  groups = ["bot"]
}
```

| Attribute | | |
| --- | --- | --- |
| `user` | required | User name. Changing it replaces the resource. |
| `groups` | required | Set of groups, like `bot` or `sysop`. |
| `reason` | optional | Reason for the user rights log. |

The resource owns all of the user's explicit groups: groups that are not
listed are removed. Implicit groups like `user` and `autoconfirmed` are never
listed. Destroying the resource removes the listed groups. Import by user
name: `terraform import mediawiki_user_groups.bot "Example bot"`.

MediaWiki core has no bot password grant for changing user groups. Either log
in with the account's main password (a `username` without `@`), or give the
wiki a grant for it:

```php
$wgGrantPermissions['userrights']['userrights'] = true;
```

### `mediawiki_page_protection`

```hcl
resource "mediawiki_page_protection" "rules" {
  title       = mediawiki_page.rules.title
  protections = { edit = "sysop", move = "sysop" }
}
```

| Attribute | | |
| --- | --- | --- |
| `title` | required | Title including the namespace. A page that doesn't exist can only be protected from `create`. |
| `protections` | required | Level for each action. Actions left out are unprotected. |
| `expiry` | optional | Like `1 month` or a timestamp. Defaults to `infinite`. |
| `cascade` | optional | Protect pages transcluded in this page too. Needs `sysop` edit protection. |
| `reason` | optional | Logged with changes. |
| `expiries` | computed | When each protection expires. |

`expiry` is applied only when the protection changes. Once a protection
expires, the next apply protects the page again with a new expiry. Destroying
the resource unprotects the page. Import by title.

### `mediawiki_file`

```hcl
resource "mediawiki_file" "logo" {
  filename = "Logo.png"
  source   = "logo.png"
}
```

| Attribute | | |
| --- | --- | --- |
| `filename` | required | Name on the wiki, without the namespace. Changing it replaces the file. |
| `source` | required | Path of the local file. A new version is uploaded when its content differs from the latest version on the wiki. |
| `comment` | optional | Upload summary. |
| `text` | optional | Description page text, used only for the first upload. Manage the page later with `mediawiki_page`. |
| `sha1`, `size`, `mime_type`, `url`, `page_id` | computed | Of the latest version. |

Destroying the resource deletes the file with all its versions. Import by
title, like `File:Logo.png`. The wiki needs `$wgEnableUploads`, and the bot
password needs the "Upload new files" and "Delete pages" grants.

### `mediawiki_change_tag`

```hcl
resource "mediawiki_change_tag" "bot" {
  name = "terraform"
}

resource "mediawiki_page" "bot_tag_name" {
  title = "MediaWiki:Tag-terraform"
  text  = "Terraform"
}
```

| Attribute | | |
| --- | --- | --- |
| `name` | required | Tag name. Changing it replaces the tag. |
| `reason` | optional | Logged with changes. |
| `delete_on_destroy` | optional | Delete the tag on destroy, removing it from every edit. By default it is deactivated, and edits keep it. |

A tag's display name and description are the pages `MediaWiki:Tag-<name>` and
`MediaWiki:Tag-<name>-description`, which `mediawiki_page` can manage. Import
by name. MediaWiki forgets a deactivated tag that no edit has, and lists one
that edits have as undefined, so neither counts as existing here.

No bot password grant includes the `managechangetags` right, so the wiki must
add one, for example:

```php
$wgGrantPermissions['managechangetags']['managechangetags'] = true;
$wgGrantPermissions['managechangetags']['deletechangetags'] = true;
```

### Data sources

```hcl
data "mediawiki_siteinfo" "this" {}

data "mediawiki_page" "main" {
  title = data.mediawiki_siteinfo.this.main_page
}

data "mediawiki_api_request" "admins" {
  parameters = { list = "allusers", augroup = "sysop" }
}

locals {
  project_namespace = data.mediawiki_siteinfo.this.namespaces["4"]
  admins_response   = jsondecode(data.mediawiki_api_request.admins.result)
  admins            = [for u in local.admins_response.query.allusers : u.name]
}
```

- `mediawiki_siteinfo` has `sitename`, `version`, `server`, `main_page`,
  `language`, `namespaces` (local names by ID), `extensions` (versions by
  name), `skins`, and `general`, which holds every plain value of
  `meta=siteinfo`'s general information as strings.
- `mediawiki_page` reads the latest revision of an existing page: `text`,
  `content_model`, `page_id` and `revision_id`.
- `mediawiki_api_request` sends any read request to the Action API. `action`
  defaults to `query`, and multiple values are separated by `|`. `result` is
  the JSON response, in format version 2, without continuation. The request is
  sent with GET, which MediaWiki refuses for write actions.

### Android

Releases include an `android_arm64` build for OpenTofu on [Termux]. Bun can't
compile for Android, so this build is a launcher script that runs a JavaScript
bundle with Termux's Node.js. Install it first with `pkg install nodejs`.

## Scope

This provider covers MediaWiki core and the extensions bundled with MediaWiki.
Other extensions belong in providers of their own. The API client and login
code is kept apart from the provider code so that it can later become a
library for such providers.

## Development

The provider is built with [terrably]. Dependencies are managed with npm, and
terrably compiles the provider into a single executable with [Bun].

```sh
npm ci
npm run typecheck
npm run build  # writes bin/terraform-provider-mediawiki
```

`npm run check` runs terrably's protocol checks against the provider.

The MediaWiki API client is [m3api]. Code that talks to the wiki lives in
`src/client/` and does not depend on terrably.

## Releasing

Pushing a `v*` tag runs the Release workflow. It builds every platform with
`scripts/package-release.sh`, signs `SHA256SUMS`, and creates a GitHub release
with the assets the Terraform and OpenTofu registries expect.

The workflow needs a `GPG_PRIVATE_KEY` secret, an RSA key in ASCII armor, and
`GPG_PASSPHRASE` if the key has one. Register the public key with each registry.

[MediaWiki]: https://www.mediawiki.org/
[terrably]: https://github.com/paambaati/terrably
[Bun]: https://bun.com/
[bot password]: https://www.mediawiki.org/wiki/Manual:Bot_passwords
[m3api]: https://github.com/lucaswerkmeister/m3api
[Termux]: https://termux.dev/
