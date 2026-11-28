#!/usr/bin/env bash
# The last commit that changed the site. The bot's "Update Substack sync state"
# commits only touch the state file and never deploy, so they are skipped.
# Needs the full history (checkout with fetch-depth: 0): in a shallow clone the
# one commit seems to change every file and the exclude does nothing.
set -euo pipefail
git log -1 --format=%H -- . ':(exclude)scripts/substack/.substack-sync.json'
