#!/usr/bin/env bash
# Opt-in installer for the version-controlled git hooks (ADR-0375).
#
#   scripts/githooks/install.sh          # install (sets core.hooksPath)
#   scripts/githooks/install.sh --unset  # restore the default hooks dir
#
# It only sets `core.hooksPath`; run it yourself. It is never run for you, and a
# checkout that does not run it keeps its current hooks untouched.
#
# Bypass a single commit with: git commit --no-verify
set -euo pipefail

root="$(git rev-parse --show-toplevel)"

if [[ "${1:-}" == "--unset" ]]; then
  git -C "$root" config --unset core.hooksPath 2>/dev/null || true
  echo "core.hooksPath unset — git uses .git/hooks again."
else
  git -C "$root" config core.hooksPath scripts/githooks
  echo "core.hooksPath → scripts/githooks"
  echo "Hooks now run from scripts/githooks/. Bypass one commit with: git commit --no-verify"
fi
