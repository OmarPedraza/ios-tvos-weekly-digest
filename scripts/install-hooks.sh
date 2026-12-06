#!/bin/sh
set -eu
root=$(git rev-parse --show-toplevel)
cd "$root"
for file in .githooks/pre-commit .githooks/commit-msg .githooks/pre-push .github/scripts/validate-standards.sh; do
    [ -x "$file" ] || { echo "$file must be executable." >&2; exit 1; }
done
existing=$(git config --get core.hooksPath || :)
if [ -n "$existing" ] && [ "$existing" != ".githooks" ]; then
    echo "Existing core.hooksPath ($existing) would be replaced; unset it explicitly first." >&2
    exit 1
fi
git config --local core.hooksPath .githooks
echo "Repository Git hooks installed."
