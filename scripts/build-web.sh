#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
project_root="$PWD"
sdk_version=8.0.428
dotnet_command="${CITY_SKY_DOTNET:-$(command -v dotnet || true)}"
if [ -z "$dotnet_command" ] || ! "$dotnet_command" --list-sdks | grep -q '^8\.0\.'; then
    sdk_directory="$project_root/.dotnet-web"
    dotnet_command="$sdk_directory/dotnet"
    if [ ! -x "$dotnet_command" ]; then
        installer=$(mktemp)
        trap 'rm -f "$installer"' EXIT
        curl -fsSL --retry 3 https://dot.net/v1/dotnet-install.sh -o "$installer"
        bash "$installer" --version "$sdk_version" --install-dir "$sdk_directory" --no-path
    fi
fi

export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
publish_directory=$(mktemp -d)
trap 'rm -rf "$publish_directory"; if [ -n "${installer:-}" ]; then rm -f "$installer"; fi' EXIT
"$dotnet_command" publish web/CitySky.Web.csproj --configuration Release --output "$publish_directory/release"

./node_modules/.bin/esbuild web/wwwroot/main.js --bundle --minify --format=esm --legal-comments=linked \
    --outfile="$publish_directory/release/wwwroot/main.bundle.js"
rm -f "$publish_directory/release/wwwroot/main.js" "$publish_directory/release/wwwroot/world.js"
rm -rf dist
mv "$publish_directory/release/wwwroot" dist
