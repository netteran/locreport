#!/usr/bin/env bash
# Reads changed file paths on stdin and prints the ones the deployed site is
# built from. Everything else — workflows, tests, docs, SQL migrations, job
# scripts, Markdown notes — never reaches Vercel's output, so a change to it
# alone needs no deploy. Shared by vercel-ignore-build.sh and deploy.yml.
grep -v '^$' | grep -vE '^(\.github/|tests/|docs/|supabase/|scripts/|\.claude/)|\.md$' || true
