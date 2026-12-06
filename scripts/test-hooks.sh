#!/bin/sh
set -eu
root=$(git rev-parse --show-toplevel)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT HUP INT TERM
# Git may invoke this script via a hook; isolate the temporary repository.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
cd "$tmp"
git init -q
git checkout -qb feat/test-hooks
git config user.name Test
git config user.email test@example.invalid
cp -R "$root/.githooks" "$root/.github" "$root/scripts" .
mkdir bin
cat > bin/npm <<'STUB'
#!/bin/sh
echo "$*" >> "$HOOK_TEST_LOG"
[ "${HOOK_FAIL:-}" != "$*" ]
STUB
chmod +x bin/npm
export HOOK_TEST_LOG="$tmp/npm.log"
export PATH="$tmp/bin:$PATH"
expect_failure() {
    if "$@"; then
        echo "Unexpected success: $*" >&2
        exit 1
    fi
}
validator=.github/scripts/validate-standards.sh
for branch in feat/new-feature fix/bug docs/update ci/check chore/deps hotfix/urgent release/v1.1.0 release/v1.2.0-rc.1; do
    "$validator" branch "$branch"
done
for branch in main develop feature/new feat/Bad feat/a--b release/1.1.0; do
    expect_failure "$validator" branch "$branch"
done
for subject in 'feat: add hooks' 'fix(x/y): repair' 'chore(release): bump version to 1.2.0-dev' 'release: v1.1.0'; do
    "$validator" subject "$subject"
done
for subject in 'bad subject' 'feat: ' 'feat:   ' 'release: publish' 'release(foo): v1.1.0' 'chore(release): bump version'; do
    expect_failure "$validator" subject "$subject"
done
scripts/install-hooks.sh
scripts/install-hooks.sh
[ "$(git config --local core.hooksPath)" = .githooks ]
# Ignore test-only outputs so the clean tree check can exercise the push.
printf 'bin/\nnpm.log\n' > .gitignore
git add .
expect_failure git commit -qm 'invalid subject'
git commit -qm 'test: initialize fixture'
printf 'trailing  \n' > example.txt
git add example.txt
expect_failure git commit -qm 'test: reject whitespace'
printf 'clean\n' > example.txt
git add example.txt
git commit -qm 'test: accept clean file'
oid=$(git rev-parse HEAD)
push() {
    printf 'refs/heads/feat/test-hooks %s refs/heads/%s 0000000000000000000000000000000000000000\n' "$oid" "$1" | .githooks/pre-push origin dummy
}
expect_failure push develop
[ ! -e "$HOOK_TEST_LOG" ]
push feat/test-hooks
[ "$(cat "$HOOK_TEST_LOG")" = "$(printf 'run build\ntest')" ]
export HOOK_FAIL='run build'
expect_failure push feat/test-hooks
export HOOK_FAIL=test
expect_failure push feat/test-hooks
unset HOOK_FAIL
printf 'dirty\n' >> example.txt
expect_failure push feat/test-hooks
echo "Git hook tests passed."
