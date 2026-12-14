#!/usr/bin/env bash

# Build the current Apple Silicon macOS installer for Minduck Matter.
#
# Run from the project root or from any directory:
#   bash scripts/package-macos.sh
#
# The build writes the final DMG/ZIP to release/<version>/ and update
# metadata/checksums to release/<version>/metadata/. Electron
# Builder uses a temporary output directory so intermediate app bundles do not
# remain in the repository. It builds a fresh shallow checkout of the Web
# repository's remote dev branch, so a release never consumes the source
# checkout's current branch or uncommitted changes. Signed and notarized
# distribution builds are the default. Set MINDUCK_MACOS_SIGN=0 only when an
# unsigned local test DMG is required.

set -euo pipefail

script_dir="$(cd "$(dirname "$0")" && pwd)"
project_dir="$(cd "$script_dir/.." && pwd)"
stage_dir="$(mktemp -d "${TMPDIR:-/tmp}/minduck-matter-build.XXXXXX")"
cleanup() {
  rm -rf "$stage_dir"
}
trap cleanup EXIT
electron_dist="$project_dir/node_modules/electron/dist"
default_web_source="$project_dir/../minduck-matter-web-prod"
web_dev_ref="dev"

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "This installer script must run on macOS (Darwin)." >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required. Install the project toolchain before packaging." >&2
  exit 1
fi

# Prefer an installed pnpm binary. Corepack is supported as a fallback so a
# fresh checkout can use the packageManager version declared by package.json.
if command -v pnpm >/dev/null 2>&1; then
  pnpm_cmd=(pnpm)
elif command -v corepack >/dev/null 2>&1; then
  pnpm_cmd=(corepack pnpm)
else
  echo "pnpm or corepack is required. Run corepack enable, then retry." >&2
  exit 1
fi

if [[ ! -f "$project_dir/package.json" ]]; then
  echo "Could not find package.json at $project_dir" >&2
  exit 1
fi

if [[ ! -x "$project_dir/node_modules/.bin/electron-builder" || ! -d "$electron_dist" ]]; then
  echo "Project dependencies are missing. Run pnpm install first, then retry." >&2
  exit 1
fi

version="$(node -p "require('$project_dir/package.json').version")"
if [[ -n "${MINDUCK_PRODUCT_NAME:-}" ]]; then
  product_name="$MINDUCK_PRODUCT_NAME"
else
  product_name="$(node -p "require('$project_dir/package.json').build.productName")"
fi
artifact_prefix="${MINDUCK_ARTIFACT_PREFIX:-MinduckMatter}"
if [[ ! "$product_name" =~ ^[A-Za-z0-9][A-Za-z0-9[:space:]_-]*$ ]]; then
  echo "MINDUCK_PRODUCT_NAME must be a simple application name." >&2
  exit 1
fi
if [[ ! "$artifact_prefix" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ || "$artifact_prefix" == *..* ]]; then
  echo "MINDUCK_ARTIFACT_PREFIX must be a simple file-name prefix." >&2
  exit 1
fi
node -e 'require(process.argv[1]).parseVersion(process.argv[2])' "$project_dir/src/updateCheck.cjs" "$version"
test_build_name="${MINDUCK_MACOS_TEST_BUILD_NAME:-}"
disable_desktop_updates="${MINDUCK_DISABLE_DESKTOP_UPDATES:-0}"
if [[ "$disable_desktop_updates" != "0" && "$disable_desktop_updates" != "1" ]]; then
  echo "MINDUCK_DISABLE_DESKTOP_UPDATES must be 0 or 1." >&2
  exit 1
fi
if [[ "$disable_desktop_updates" == "1" && "$product_name" != "Minduck Pilot" ]]; then
  echo "MINDUCK_DISABLE_DESKTOP_UPDATES=1 is reserved for Minduck Pilot packages." >&2
  exit 1
fi
if [[ -n "$test_build_name" ]]; then
  if [[ ! "$test_build_name" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ || "$test_build_name" == *..* ]]; then
    echo "MINDUCK_MACOS_TEST_BUILD_NAME must be a simple build name." >&2
    exit 1
  fi
  release_dir="$project_dir/release/$version/tests/$test_build_name"
else
  release_dir="$project_dir/release/$version"
fi
metadata_dir="$release_dir/metadata"
activation_profile="${MINDUCK_DESKTOP_ACCESS_PROFILE:-}"
shell_test_origin="${MINDUCK_SHELL_TEST_ORIGIN:-}"
if [[ -n "$shell_test_origin" ]]; then
  if [[ -z "$test_build_name" && "$product_name" != "Minduck Pilot" ]]; then
    echo "MINDUCK_SHELL_TEST_ORIGIN is available only for named tests or Minduck Pilot packages." >&2
    exit 1
  fi
  if ! shell_test_origin="$(node -e 'const service = require(process.argv[1]); const origin = service.normalizeMatterOrigin(process.argv[2]); if (origin !== service.TEST_MATTER_ORIGIN) process.exit(1); process.stdout.write(origin)' "$project_dir/src/matterService.cjs" "$shell_test_origin" 2>/dev/null)"; then
    echo "MINDUCK_SHELL_TEST_ORIGIN must be the current Web test-service origin." >&2
    exit 1
  fi
fi
if [[ "${MINDUCK_DESKTOP_ACCESS_REQUIRED:-0}" == "1" && -z "$activation_profile" ]]; then
  echo "Desktop activation release requires MINDUCK_DESKTOP_ACCESS_PROFILE (macOS Developer ID profile)." >&2
  exit 1
fi
artifact="${artifact_prefix}-${version}-arm64.dmg"
update_archive="${artifact_prefix}-${version}-arm64.zip"
release_notes_file=""
if [[ -z "$test_build_name" ]]; then
  release_notes_file="$stage_dir/release-notes.md"
  node "$script_dir/release-notes.cjs" "$project_dir/CHANGELOG.md" "$version" > "$release_notes_file"
fi
sign_release="${MINDUCK_MACOS_SIGN:-1}"
notarize_release="${MINDUCK_MACOS_NOTARIZE:-$sign_release}"
if [[ "$sign_release" != "0" && "$sign_release" != "1" ]]; then
  echo "MINDUCK_MACOS_SIGN must be 0 or 1." >&2
  exit 1
fi
if [[ "$notarize_release" != "0" && "$notarize_release" != "1" ]]; then
  echo "MINDUCK_MACOS_NOTARIZE must be 0 or 1." >&2
  exit 1
fi
if [[ "$notarize_release" == "1" && "$sign_release" != "1" ]]; then
  echo "A notarized macOS build must also be signed." >&2
  exit 1
fi
if [[ -n "$activation_profile" && "$sign_release" != "1" ]]; then
  echo "A desktop activation provisioning profile requires a signed macOS build." >&2
  exit 1
fi
notary_profile="${MINDUCK_NOTARY_PROFILE:-MinduckNotary}"
notary_args=(--keychain-profile "$notary_profile")
notary_env=("APPLE_KEYCHAIN_PROFILE=$notary_profile")
if [[ -n "${MINDUCK_NOTARY_KEY_FILE:-}${MINDUCK_NOTARY_KEY_ID:-}${MINDUCK_NOTARY_ISSUER:-}" ]]; then
  if [[ ! -f "${MINDUCK_NOTARY_KEY_FILE:-}" || -z "${MINDUCK_NOTARY_KEY_ID:-}" || -z "${MINDUCK_NOTARY_ISSUER:-}" ]]; then
    echo "Direct notarization requires MINDUCK_NOTARY_KEY_FILE, MINDUCK_NOTARY_KEY_ID and MINDUCK_NOTARY_ISSUER." >&2
    exit 1
  fi
  notary_args=(--key "$MINDUCK_NOTARY_KEY_FILE" --key-id "$MINDUCK_NOTARY_KEY_ID" --issuer "$MINDUCK_NOTARY_ISSUER")
  notary_env=("APPLE_API_KEY=$MINDUCK_NOTARY_KEY_FILE" "APPLE_API_KEY_ID=$MINDUCK_NOTARY_KEY_ID" "APPLE_API_ISSUER=$MINDUCK_NOTARY_ISSUER")
fi
identity=""

case "$sign_release" in
  0)
    ;;
  1)
    if [[ -n "${CSC_NAME:-}" ]]; then
      identity="$CSC_NAME"
    else
      identity="$(security find-identity -v -p codesigning | sed -n 's/.*"\(Developer ID Application:.*\)"/\1/p' | head -n 1)"
    fi

    if [[ -z "$identity" ]]; then
      echo "No Developer ID Application signing identity was found in the login keychain." >&2
      echo "Install a Developer ID Application certificate, then retry." >&2
      exit 1
    fi

    if ! security find-identity -v -p codesigning | grep -Fq "\"$identity\""; then
      echo "The requested signing identity is unavailable: $identity" >&2
      exit 1
    fi

    if [[ "$notarize_release" == "1" ]]; then
      if ! xcrun notarytool history "${notary_args[@]}" >/dev/null; then
        echo "Could not validate notarization credentials. Configure the Keychain profile or explicit MINDUCK_NOTARY_KEY_* credentials." >&2
        exit 1
      fi
    fi
    ;;
  *)
    echo "MINDUCK_MACOS_SIGN must be 0 (unsigned local build) or 1 (default release build)." >&2
    exit 1
    ;;
esac

mkdir -p "$metadata_dir"

cd "$project_dir"

# Verify the vendored, self-contained pet runtime before packaging.
"${pnpm_cmd[@]}" run check:companion

# A release must always be built from the remote dev branch. Keep the old
# prebuilt-artifact path only as an explicit CI escape hatch; otherwise an
# inherited MINDUCK_WEB_DIST would silently package stale frontend files.
use_prebuilt_web="${MINDUCK_WEB_ALLOW_PREBUILT:-0}"
case "$use_prebuilt_web" in
  0|1)
    ;;
  *)
    echo "MINDUCK_WEB_ALLOW_PREBUILT must be 0 (default) or 1." >&2
    exit 1
    ;;
esac

if [[ "$use_prebuilt_web" == "1" ]]; then
  if [[ -z "${MINDUCK_WEB_DIST:-}" ]]; then
    echo "MINDUCK_WEB_ALLOW_PREBUILT=1 requires MINDUCK_WEB_DIST." >&2
    exit 1
  fi
  echo "Using explicitly allowed prebuilt Matter Web artifact: $MINDUCK_WEB_DIST"
  "${pnpm_cmd[@]}" run build:web
else
  if ! command -v git >/dev/null 2>&1; then
    echo "Git is required to retrieve the latest Matter Web dev branch." >&2
    exit 1
  fi

  if [[ -n "${MINDUCK_WEB_DIST:-}" ]]; then
    echo "Ignoring MINDUCK_WEB_DIST: release packages use the latest remote '$web_dev_ref' branch by default."
  fi

  web_source_hint="${MINDUCK_WEB_SOURCE:-$default_web_source}"
  if [[ -n "${MINDUCK_WEB_REMOTE:-}" ]]; then
    web_remote="$MINDUCK_WEB_REMOTE"
  else
    if [[ ! -e "$web_source_hint/.git" ]]; then
      echo "Could not find a local Matter Web repository at $web_source_hint." >&2
      echo "Set MINDUCK_WEB_REMOTE to the Web repository URL to package without a sibling checkout." >&2
      exit 1
    fi
    if ! web_remote="$(git -C "$web_source_hint" remote get-url origin)"; then
      echo "Could not read the Matter Web origin remote from $web_source_hint." >&2
      echo "Set MINDUCK_WEB_REMOTE to the Web repository URL and retry." >&2
      exit 1
    fi
  fi

  web_checkout="$stage_dir/matter-web-dev"
  echo "Cloning the latest Matter Web remote '$web_dev_ref' branch into a temporary build directory."
  if ! git clone --depth 1 --single-branch --branch "$web_dev_ref" "$web_remote" "$web_checkout"; then
    echo "Could not clone the latest Matter Web '$web_dev_ref' branch." >&2
    exit 1
  fi
  web_commit="$(git -C "$web_checkout" rev-parse HEAD)"
  echo "Building Matter Web $web_dev_ref at $web_commit"
  node "$script_dir/desktop-web-overlay.cjs" "$web_checkout"

  (
    cd "$web_checkout"
    "${pnpm_cmd[@]}" install --frozen-lockfile
  )

  MINDUCK_WEB_DIST="" MINDUCK_WEB_SOURCE="$web_checkout" "${pnpm_cmd[@]}" run build:web
fi
node "$script_dir/desktop-web-overlay.cjs" --verify "$project_dir/web-dist"

# Regenerate the application icon used by the macOS bundle.
"${pnpm_cmd[@]}" run icon

# N-API uses only system frameworks; private activation keys stay in the host's
# data-protection Keychain, never in an auxiliary executable or a JSON file.
node scripts/build-desktop-access.cjs

# Package the Electron app as an Apple Silicon DMG. Keep the output in the
# temporary staging directory until both final artifacts are ready to move.
builder_args=(
  --mac
  dmg
  zip
  --arm64
  --publish
  never
  "--config.directories.output=$stage_dir"
  "--config.electronDist=$electron_dist"
  "--config.productName=$product_name"
  "--config.extraMetadata.productName=$product_name"
  "--config.mac.artifactName=${artifact_prefix}-\${version}-\${arch}.\${ext}"
)

if [[ -n "$shell_test_origin" ]]; then
  builder_args+=("--config.extraMetadata.shellTestOrigin=$shell_test_origin")
fi

if [[ "$disable_desktop_updates" == "1" ]]; then
  builder_args+=(--config.extraMetadata.desktopUpdatesDisabled=true)
fi

if [[ -n "$activation_profile" ]]; then
  activation_entitlements="$stage_dir/desktop-access-entitlements.plist"
  node scripts/prepare-desktop-access-profile.cjs "$activation_profile" "$activation_entitlements"
  builder_args+=("--config.mac.provisioningProfile=$activation_profile" "--config.mac.entitlements=$activation_entitlements")
fi

if [[ "$sign_release" == "1" ]]; then
  # electron-builder 26 identifies the certificate type itself and expects
  # only the organization/team qualifier here, not the Developer ID prefix.
  builder_identity="${identity#Developer ID Application: }"
  builder_args+=("--config.mac.identity=$builder_identity")
  if [[ "$notarize_release" == "1" ]]; then
    builder_args+=(--config.mac.notarize=true)
  else
    builder_args+=(--config.mac.notarize=false)
  fi
else
  builder_args+=(--config.mac.identity=null --config.mac.notarize=false)
fi

if [[ "$sign_release" == "1" && "$notarize_release" == "1" ]]; then
  # Let electron-builder notarize and staple the app before constructing the DMG.
  # Use only the explicitly validated credentials, never inherited Apple credentials.
  env -u APPLE_ID -u APPLE_APP_SPECIFIC_PASSWORD -u APPLE_TEAM_ID \
    -u APPLE_API_KEY -u APPLE_API_KEY_ID -u APPLE_API_ISSUER -u APPLE_KEYCHAIN \
    -u APPLE_KEYCHAIN_PROFILE "${notary_env[@]}" \
    "${pnpm_cmd[@]}" exec electron-builder "${builder_args[@]}"
else
  "${pnpm_cmd[@]}" exec electron-builder "${builder_args[@]}"
fi

if [[ ! -f "$stage_dir/$artifact" || ! -f "$stage_dir/$artifact.blockmap" || ! -f "$stage_dir/$update_archive" || ! -f "$stage_dir/latest-mac.yml" ]]; then
  echo "Electron Builder did not produce the expected DMG/ZIP/update artifacts." >&2
  exit 1
fi

if [[ "$sign_release" == "1" ]]; then
  app_bundle="$(find "$stage_dir" -type d -name "$product_name.app" -print -quit)"
  if [[ -z "$app_bundle" ]]; then
    echo "Electron Builder did not produce the expected application bundle." >&2
    exit 1
  fi

  codesign --verify --deep --strict --verbose=2 "$app_bundle"
  if [[ "$notarize_release" == "1" ]]; then
    xcrun stapler validate "$app_bundle"
    if command -v syspolicy_check >/dev/null 2>&1; then
      syspolicy_check distribution "$app_bundle"
    fi
  fi
  codesign --force --timestamp --sign "$identity" "$stage_dir/$artifact"
  codesign --verify --strict --verbose=2 "$stage_dir/$artifact"
  if [[ "$notarize_release" == "1" ]]; then
    xcrun notarytool submit "$stage_dir/$artifact" "${notary_args[@]}" --wait
    xcrun stapler staple "$stage_dir/$artifact"
    xcrun stapler validate "$stage_dir/$artifact"
  else
    echo "The signed test package is not notarized."
  fi

  # Signing and stapling change DMG bytes; the delta map must cover the final image.
  node - "$stage_dir/$artifact" <<'NODE'
const path = require('node:path')
const { createRequire } = require('node:module')
const fromBuilder = createRequire(require.resolve('electron-builder'))
const builderRoot = path.dirname(fromBuilder.resolve('app-builder-lib'))
const { buildBlockMap } = require(path.join(builderRoot, 'targets/blockmap/blockmap.js'))
const file = process.argv[2]
buildBlockMap(file, 'gzip', `${file}.blockmap`).then(({ size }) => {
  console.log(`Refreshed final DMG block map (${size} bytes).`)
}).catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
NODE
fi

node "$script_dir/macos-update-artifacts.cjs" "$stage_dir" "$version" "${release_notes_file:-}" "$artifact_prefix"

if [[ -n "${release_notes_file:-}" ]]; then
  mv "$release_notes_file" "$metadata_dir/release-notes.md"
fi

mv "$stage_dir/$artifact" "$release_dir/$artifact"
mv "$stage_dir/$artifact.blockmap" "$metadata_dir/$artifact.blockmap"
mv "$stage_dir/$update_archive" "$release_dir/$update_archive"
mv "$stage_dir/latest-mac.yml" "$metadata_dir/latest-mac.yml"
if [[ -f "$stage_dir/$update_archive.blockmap" ]]; then
  mv "$stage_dir/$update_archive.blockmap" "$metadata_dir/$update_archive.blockmap"
fi

echo
echo "DMG created: $release_dir/$artifact"
du -h "$release_dir/$artifact"
(
  cd "$release_dir"
  shasum -a 256 "$artifact"
) | tee "$metadata_dir/$artifact.sha256"
(
  cd "$release_dir"
  shasum -a 256 "$update_archive"
) | tee "$metadata_dir/$update_archive.sha256"
echo "Update ZIP created: $release_dir/$update_archive"
echo "Update manifest: $metadata_dir/latest-mac.yml"

if [[ "$sign_release" == "1" ]]; then
  if [[ "$notarize_release" == "1" ]]; then
    echo "Signed and notarized with: $identity"
    if [[ -n "${MINDUCK_NOTARY_KEY_FILE:-}" ]]; then
      echo "Notarization authentication: direct API key"
    else
      echo "Notarization profile: $notary_profile"
    fi
  else
    echo "Signed but not notarized with: $identity"
  fi
fi
