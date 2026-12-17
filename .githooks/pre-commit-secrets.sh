#!/usr/bin/env bash
# Scan staged changes for secrets before commit (gitleaks). CI secret_detection_gate is the real wall.
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0
cd "$ROOT"

CONFIG="$ROOT/.gitleaks.toml"
GITLEAKS_IMAGE="zricethezav/gitleaks:latest"

run_scan() {
  if command -v gitleaks >/dev/null 2>&1; then
    gitleaks protect --staged --source "$ROOT" --config "$CONFIG" --redact --report-path gitleaks-report.json
    return
  fi

  if command -v docker >/dev/null 2>&1; then
    # In a git worktree, $ROOT/.git is a file pointing into <main>/.git/worktrees/<name>.
    # Mount the shared git dir at its own absolute path so gitleaks can resolve it.
    local extra_mounts=()
    local common
    common=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)
    if [[ -n "$common" && "$common" != "$ROOT" && "$common" != "$ROOT"/* ]]; then
      extra_mounts=(-v "$common:$common")
    fi

    docker run --rm \
      -v "$ROOT:/repo" \
      ${extra_mounts[@]+"${extra_mounts[@]}"} \
      -w /repo \
      "$GITLEAKS_IMAGE" \
      protect --staged --source /repo --config /repo/.gitleaks.toml --redact --report-path gitleaks-report.json
    return
  fi

  echo "↷ Secret scan skipped (install gitleaks or docker). CI secret_detection_gate will catch leaks."
}

run_scan
