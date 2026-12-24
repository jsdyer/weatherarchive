#!/bin/bash
# Never stage the working tree. Only the allowance record and validated monthly
# files may change. The caller has no weather credential in its environment.
set -euo pipefail
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add -- scripts/canada-progress.json
case "$1" in
    book) message="Reserve the next Canadian weather collection allowance" ;;
    finish)
        git add -- climate/freezing/ca/index.json climate/freezing/ca/data/??.json
        message="Retain Canadian monthly freezing counts and release unused allowance"
        ;;
    *) exit 2 ;;
esac
git diff --cached --quiet && exit 0
git commit -m "$message"
for attempt in 1 2 3; do
    git -c credential.helper= -c 'credential.helper=!gh auth git-credential' fetch origin +refs/heads/main:refs/remotes/origin/main
    git rebase origin/main
    if git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin HEAD:main; then exit 0; fi
    sleep 3
done
exit 1
