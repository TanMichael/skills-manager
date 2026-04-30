#!/usr/bin/env bash
# Configuration constants for mgr_skills

# Base paths
MGR_SKILLS_BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE_DIR="${MGR_SKILLS_BASE_DIR}/cache"
ETAG_CACHE_DIR="${CACHE_DIR}/github_etags"

# Claude Code paths
CLAUDE_HOME="${HOME}/.claude"
CLAUDE_SKILLS_DIR="${CLAUDE_HOME}/skills"
CLAUDE_RULES_DIR="${CLAUDE_HOME}/rules"
CLAUDE_SETTINGS="${CLAUDE_HOME}/settings.json"

# Skill tracking paths
AGENTS_SKILLS_DIR="${HOME}/.agents/skills"
SKILL_LOCK_FILE="${HOME}/.agents/.skill-lock.json"
PLUGINS_JSON="${CLAUDE_HOME}/plugins/installed_plugins.json"
MARKETPLACES_JSON="${CLAUDE_HOME}/plugins/known_marketplaces.json"

# OpenCode paths
OPENCODE_CONFIG="${HOME}/.config/opencode/opencode.json"
OPENCODE_SKILLS_DIR="${HOME}/.config/opencode/skills"

# GitHub API
GITHUB_API_BASE="https://api.github.com"
GITHUB_TOKEN="${MGR_SKILLS_GITHUB_TOKEN:-${GITHUB_TOKEN:-}}"

# Performance thresholds
STALE_DAYS_THRESHOLD=60        # Skills not updated >60 days = stale
CONTEXT_PRESSURE_WARNING=10    # % of context window
CONTEXT_PRESSURE_CRITICAL=25   # % of context window
SKILL_COUNT_WARNING=20         # Total skills warning threshold
SKILL_COUNT_CRITICAL=30        # Total skills critical threshold

# Token estimation
CHARS_PER_TOKEN=4              # chars -> tokens conversion factor
DEFAULT_CONTEXT_WINDOW=200000  # Claude Sonnet 4.5 context window

# Rate limits
GITHUB_RATE_LIMIT_THRESHOLD=10  # Warn when remaining requests below this
