#!/bin/sh
# Writes the release assets the Terraform and OpenTofu registries expect to release/.
# Signs SHA256SUMS with GPG_FINGERPRINT, and GPG_PASSPHRASE if set.
set -eu

version=${1:?Usage: scripts/package-release.sh <version without v>}
base=terraform-provider-mediawiki
executable="${base}_v${version}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

rm -rf release
mkdir -p release

for row in \
	"bun-darwin-arm64 darwin_arm64" \
	"bun-darwin-x64 darwin_amd64" \
	"bun-linux-arm64 linux_arm64" \
	"bun-linux-x64 linux_amd64" \
	"bun-windows-x64 windows_amd64"; do
	set -- $row
	ext=""
	case "$2" in windows_*) ext=".exe" ;; esac
	bun node_modules/terrably/dist/src/cli/index.js build --name mediawiki --target "$1"
	mkdir -p "$work/$2"
	mv "bin/${base}${ext}" "$work/$2/${executable}${ext}"
done

node scripts/bundle-android.mjs "$work/android_arm64" "$executable"

for dir in "$work"/*/; do
	platform=$(basename "$dir")
	(cd "$dir" && zip -qrX "$OLDPWD/release/${base}_${version}_${platform}.zip" .)
done

printf '{"version":1,"metadata":{"protocol_versions":["6.0"]}}\n' \
	>"release/${base}_${version}_manifest.json"

(cd release && sha256sum -- *.zip *_manifest.json >"${base}_${version}_SHA256SUMS")

if [ -n "${GPG_FINGERPRINT:-}" ]; then
	set -- --batch --yes --local-user "$GPG_FINGERPRINT"
	if [ -n "${GPG_PASSPHRASE:-}" ]; then
		set -- "$@" --pinentry-mode loopback --passphrase-fd 0
	fi
	printf '%s' "${GPG_PASSPHRASE:-}" |
		gpg "$@" --detach-sign "release/${base}_${version}_SHA256SUMS"
fi
