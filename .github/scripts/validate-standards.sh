#!/bin/sh
set -eu

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

matches() {
    printf '%s\n' "$1" | grep -Eq "$2"
}

case "${1:-}" in
    branch)
        branch=$2
        matches "$branch" '^(feat|fix|docs|ci|chore|hotfix)/[a-z0-9]+(-[a-z0-9]+)*$' ||
            matches "$branch" '^release/v[0-9]+\.[0-9]+\.[0-9]+(-(rc|beta)\.[0-9]+)?$' ||
            fail "Invalid branch name: $branch"
        ;;
    subject)
        subject=$2
        matches "$subject" '^(feat|fix|docs|ci|chore|test|refactor|perf|build|revert|release)(\([a-z0-9._/-]+\))?: .*[^[:space:]].*$' ||
            fail "Invalid commit subject: $subject"
        case "$subject" in
            chore\(release\):*)
                matches "$subject" '^chore\(release\): bump version to [0-9]+\.[0-9]+\.[0-9]+(-rc\.[0-9]+|-dev)?$' ||
                    fail "Invalid version bump subject: $subject"
                ;;
            release:*)
                matches "$subject" '^release: v[0-9]+\.[0-9]+\.[0-9]+$' ||
                    fail "Invalid release subject: $subject"
                ;;
            release\(*)
                fail "Release subjects must use release: vX.Y.Z"
                ;;
        esac
        ;;
    *)
        fail "Usage: $0 branch <name> | subject <subject>"
        ;;
esac
