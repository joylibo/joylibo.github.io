#!/usr/bin/env bash
# Vercel is an acceptance-test environment, never the production host.
set -euo pipefail

if [[ "${VERCEL_ENV:-}" != preview ]]; then
  echo "Refusing a non-preview Vercel build. Publish production via GitHub Actions on master." >&2
  exit 1
fi
: "${VERCEL_URL:?Vercel preview URL is required}"
if ! [[ "$VERCEL_URL" =~ ^[a-zA-Z0-9-]+\.vercel\.app$ ]]; then
  echo "Unexpected Vercel preview hostname: $VERCEL_URL" >&2
  exit 1
fi

# Match the Hugo Extended version used by the production workflows.
if ! command -v hugo >/dev/null || ! hugo version | grep -Eq '^hugo v0\.160\.0([+-]| ).*extended'; then
  if [[ "$(uname -s)" != Linux || "$(uname -m)" != x86_64 ]]; then
    echo "Install Hugo Extended 0.160.0 for this platform before running the preview build locally." >&2
    exit 1
  fi
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  archive=hugo_extended_0.160.0_linux-amd64.tar.gz
  curl -fsSL --retry 2 -o "$work/$archive" "https://github.com/gohugoio/hugo/releases/download/v0.160.0/$archive"
  echo "9f24f829c773d2ddc894cc0dbc70c380a769583f23f6d112841ee8e7fd6f837f  $work/$archive" | sha256sum -c -
  tar -xzf "$work/$archive" -C "$work" hugo
  export PATH="$work:$PATH"
fi
hugo version

# Use the production render pipeline with the unique preview hostname, but
# intentionally do not send analytics events to the live site's GA property.
export HUGO_ENVIRONMENT=production
export HUGO_BASEURL="https://${VERCEL_URL}/"
export HUGO_SERVICES_GOOGLEANALYTICS_ID="G-MEASUREMENT_ID"
npm run build
npm run check:site
if grep -R -l -E '<script[^>]+googletagmanager[.]com/gtag/js|G-6W86W3MJ0Q' public --include='*.html'; then
  echo "The Vercel preview contains production analytics. Refusing to deploy." >&2
  exit 1
fi
