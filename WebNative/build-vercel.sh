#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
if ! command -v dotnet >/dev/null || ! dotnet --list-sdks | grep -q '^8\.'; then
  mkdir -p "$HOME/.dotnet"
  curl --fail --silent --show-error --location https://dot.net/v1/dotnet-install.sh -o /tmp/xcity-dotnet-install.sh
  bash /tmp/xcity-dotnet-install.sh --channel 8.0 --install-dir "$HOME/.dotnet" --no-path
  export DOTNET_ROOT="$HOME/.dotnet"
  export PATH="$DOTNET_ROOT:$PATH"
fi
npm --prefix WebNative run build
dotnet publish WebNative/XCity.Web.csproj -c Release -o native-publish
test -s native-publish/wwwroot/_framework/blazor.boot.json
# Host serves uncompressed resources with correct content types; no duplicate gzip/brotli files.
find native-publish/wwwroot -type f \( -name '*.br' -o -name '*.gz' \) -delete
