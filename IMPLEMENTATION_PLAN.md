# mgr_skills - Implementation Plan

## 1. File Structure

```
/Users/michael.tan/app/mgr_skills/
├── mgr-skills              # Entry point (executable) - dispatches to subcommands
├── lib/
│   ├── constants.sh        # Paths, colors, rate limits, defaults
│   ├── colors.sh           # ANSI color helpers, table formatting
│   ├── json.sh             # Pure-bash JSON parse/emit (no jq dependency)
│   ├── yaml_frontmatter.sh # Parse YAML frontmatter from SKILL.md
│   ├── github_api.sh       # GitHub API wrappers with rate-limit handling
│   ├── skill_discovery.sh  # Scan all scopes, build unified skill registry
│   ├── update_check.sh     # Compare local hashes vs remote HEAD
│   ├── conflict_detect.sh  # Conflict detection algorithm
│   ├── perf_analyze.sh     # Performance impact calculation
│   └── health_score.sh     # Health score + recommendations engine
├── commands/
│   ├── cmd_list.sh         # `list` - unified skill inventory
│   ├── cmd_check.sh        # `check` - update check (no reinstall)
│   ├── cmd_upgrade.sh      # `upgrade` - selective upgrade with confirm
│   ├── cmd_analyze.sh      # `analyze` - conflicts + stale warnings
│   └── cmd_report.sh       # `report` - full health + perf analysis
├── cache/                  # Runtime cache (gitignored)
│   ├── github_etags/       # ETag cache per repo (conditional requests)
│   └── skill_registry.json # Cached unified registry (TTL: 5min)
├── tests/
│   ├── test_json.sh
│   ├── test_frontmatter.sh
│   └── test_conflict.sh
├── SKILL.md                # Installable skill for AI agents
└── README.md               # Human docs
```

### Entry Point (`mgr-skills`)
```bash
#!/usr/bin/env bash
# Dispatches: mgr-skills <command> [options]
# Validates command exists in commands/, sources lib/*.sh, calls cmd_<command>.sh
# --json flag available on all commands for machine-readable output
```

---

## 2. Core Data Model

### Skill Record (internal unified format)
Every skill across all scopes gets normalized to this structure:

```json
{
  "name": "api-design",
  "scope": "plugin|github-sourced|manual|built-in|rule",
  "source": "everything-claude-code",
  "source_type": "plugin|github|manual|built-in|rule",
  "path": "/Users/.../skills/api-design/SKILL.md",
  "description": "REST API design patterns...",
  "frontmatter": {
    "name": "api-design",
    "description": "REST API design patterns..."
  },
  "size_bytes": 4832,
  "line_count": 142,
  "installed_at": "2026-02-15T07:06:57.972Z",
  "updated_at": "2026-02-15T07:06:57.972Z",
  "version": "1.4.1",
  "git_commit": "4ff6831b...",
  "local_hash": "sha256-of-file-content",
  "github_owner": "everything-claude-code",
  "github_repo": "claude-code-skills",
  "github_skill_path": "skills/api-design/SKILL.md",
  "namespaced_id": "plugin:everything-claude-code:api-design"
}
```

### Data Flow Between Scripts

```
mgr-skills (entry)
  ├── sources constants.sh → COLORS, PATHS, RATE_LIMITS
  ├── sources colors.sh   → print_table(), print_header(), colorize()
  ├── sources json.sh     → json_get(), json_array_each(), json_emit()
  └── dispatches to commands/cmd_<X>.sh
  
commands/cmd_X.sh
  ├── sources skill_discovery.sh → discover_skills() → returns skill records
  ├── [if needed] sources github_api.sh → gh_get_latest_commit()
  ├── [if needed] sources update_check.sh → check_updates() → returns update list
  ├── [if needed] sources conflict_detect.sh → detect_conflicts() → returns conflicts
  ├── [if needed] sources perf_analyze.sh → calc_perf_impact() → returns metrics
  └── formats output via colors.sh → stdout
```

### Function Signatures

```bash
# skill_discovery.sh
discover_skills()                          # → prints JSON array of skill records to stdout
  --scope <scope>                          # Optional: filter to one scope
  --include-rules                            # Optional: include ~/.claude/rules/*.md

parse_frontmatter <file>                   # → JSON object of frontmatter keys
  # Uses grep/sed/awk between --- delimiters

compute_local_hash <file>                  # → SHA-256 hex string
  # shasum -a 256 <file> | awk '{print $1}'

# github_api.sh
gh_get_latest_commit <owner>/<repo>        # → commit SHA
  # GET /repos/{owner}/{repo}/commits/main (or default branch)
  # Uses ETag caching from cache/github_etags/
  # Returns: 0 on success, 1 on rate-limit, 2 on 404

gh_get_commit_for_path <owner>/<repo>/<path> <sha>
  # GET /repos/{owner}/{repo}/contents/{path}?ref=<sha>
  # Returns: blob SHA for the file at that path

gh_get_rate_limit_status()                 # → remaining count, reset timestamp
  # GET /rate_limit

# update_check.sh
check_updates <skill_record>               # → status: "update-available"|"up-to-date"|"cannot-check"
  # Compares local_hash vs remote blob SHA
  # Returns JSON: {"name":"...","status":"...","local_hash":"...","remote_hash":"..."}

check_all_updates <skills_json_array>      # → JSON array of update statuses
  # Parallel-ish (sequential with caching to respect rate limits)

# conflict_detect.sh
detect_conflicts <skills_json_array>       # → JSON array of conflict objects
detect_name_collisions <skills_json_array> # → JSON of skills sharing same "name"
detect_content_overlap <skills_json_array> # → JSON of skills with similar trigger keywords

# perf_analyze.sh
calc_token_estimate <skills_json_array>    # → total tokens across all skill files
calc_context_pressure <skills_json_array>  # → context window usage %
calc_load_time_estimate <skills_json_array> # → estimated parse time ms

# health_score.sh
calc_health_score <skills_array> <updates_array> <conflicts_array>
  # → score 0-100 with breakdown
generate_recommendations <health_result>
  # → array of recommendation strings with priority
```

---

## 3. GitHub API Integration

### Endpoints Used

| Endpoint | Purpose | Rate Limit |
|----------|---------|------------|
| `GET /repos/{owner}/{repo}/commits/{branch}` | Get latest commit SHA | 5000/hr auth, 60/hr anon |
| `GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1` | List all files in commit | 5000/hr auth, 60/hr anon |
| `GET /repos/{owner}/{repo}/contents/{path}?ref={sha}` | Get blob SHA for specific file | 5000/hr auth, 60/hr anon |
| `GET /rate_limit` | Check remaining quota | Not counted |

### Authentication

```bash
# In constants.sh
GITHUB_TOKEN="${MGR_SKILLS_GITHUB_TOKEN:-${GITHUB_TOKEN:-}}"

# In github_api.sh
gh_curl() {
  local headers=()
  if [[ -n "$GITHUB_TOKEN" ]]; then
    headers+=("-H" "Authorization: Bearer $GITHUB_TOKEN")
  fi
  headers+=("-H" "Accept: application/vnd.github+json")
  curl -s "${headers[@]}" "$@"
}
```

**Without token**: 60 requests/hr → enough for `check` (typically 2-10 skills)
**With token**: 5000 requests/hr → plenty for all operations

### Rate Limit Handling

```bash
gh_check_rate_limit() {
  local response
  response=$(gh_curl "https://api.github.com/rate_limit")
  local remaining
  remaining=$(json_get "$response" ".resources.core.remaining")
  local reset_ts
  reset_ts=$(json_get "$response" ".resources.core.reset")
  
  if (( remaining < 10 )); then
    local reset_date
    reset_date=$(date -d "@$reset_ts" '+%H:%M:%S' 2>/dev/null || date -r "$reset_ts" '+%H:%M:%S')
    echo "⚠️  GitHub API rate limit almost exhausted. Resets at $reset_date" >&2
    return 1
  fi
  return 0
}
```

### ETag Caching (for conditional requests)

```bash
# Cache directory: cache/github_etags/
# File naming: <owner>_<repo>.etag
# Stores: last ETag + last response body

gh_get_with_etag <url> <cache_key> {
  local cache_file="cache/github_etags/${cache_key}.etag"
  local etag=""
  
  if [[ -f "$cache_file" ]]; then
    etag=$(head -1 "$cache_file")
  fi
  
  local tmpfile
  tmpfile=$(mktemp)
  local http_code
  http_code=$(curl -s -w "%{http_code}" \
    -H "If-None-Match: ${etag}" \
    -D - \
    -o "$tmpfile" \
    "$url")
  
  if [[ "$http_code" == "304" ]]; then
    # Not modified, use cached body
    tail -n +2 "$cache_file"
    return 0
  fi
  
  # New response, extract ETag from headers, cache it
  local new_etag
  new_etag=$(grep -i '^etag:' "$tmpfile.headers" | awk '{print $2}' | tr -d '"')
  echo "$new_etag" > "$cache_file"
  cat "$tmpfile.body" >> "$cache_file"
  cat "$tmpfile.body"
}
```

---

## 4. Conflict Detection Algorithm

### Phase 1: Name Collision Detection (O(n) with hash map)

```bash
detect_name_collisions() {
  # Input: JSON array of skill records
  # Output: JSON array of collision groups
  
  # Build associative array: name -> list of namespaced_ids
  declare -A name_map
  
  for skill in $(json_array_each "$skills"); do
    local name=$(json_get "$skill" ".name")
    local ns_id=$(json_get "$skill" ".namespaced_id")
    
    if [[ -n "${name_map[$name]}" ]]; then
      name_map[$name]="${name_map[$name]},${ns_id}"
    else
      name_map[$name]="$ns_id"
    fi
  done
  
  # Emit groups with >1 entry
  for name in "${!name_map[@]}"; do
    local entries="${name_map[$name]}"
    if [[ "$entries" == *","* ]]; then
      echo "{\"name\":\"$name\",\"skills\":[$entries]}"
    fi
  done
}
```

### Phase 2: Content Overlap Detection (keyword-based similarity)

```bash
detect_content_overlap() {
  # Extract trigger keywords from each skill's "When to Activate/Use" sections
  # Compare sets using Jaccard similarity
  
  for skill in skills:
    keywords = extract_keywords(skill.path)
    # Keywords: unique nouns/verbs from activation sections
    
  for pair in all_pairs:
    similarity = jaccard(keywords_a, keywords_b)
    if similarity > 0.3:
      report_overlap(pair, similarity)
}

extract_keywords() {
  local file=$1
  # Extract text between "When to" headers until next ## header
  # Tokenize: lowercase, remove stopwords, unique sort
  sed -n '/^## When to/,/^## /p' "$file" \
    | tr '[:upper:]' '[:lower:]' \
    | grep -oE '\b[a-z]{4,}\b' \
    | grep -vF -f /dev/stdin <<'STOPWORDS'
a the is at which this that with from have been will when where what
STOPWORDS
    | sort -u
}

jaccard_similarity() {
  local set_a="$1"
  local set_b="$2"
  
  local intersection=$(comm -12 <(echo "$set_a") <(echo "$set_b") | wc -l)
  local union=$(sort -u <(echo "$set_a"; echo "$set_b") | wc -l)
  
  if (( union == 0 )); then
    echo "0"
  else
    echo $(( intersection * 100 / union ))
  fi
}
```

### Phase 3: Scope Conflict Detection

```bash
detect_scope_conflicts() {
  # When same skill name exists in multiple scopes with different content
  # E.g., manual "code-review" in ~/.claude/skills/ AND github-sourced "code-review"
  
  # Group by name across scopes
  # For each group with multiple scopes:
  #   Compare content hashes
  #   If different → conflict (which one does Claude actually load?)
  #   If identical → redundant (wasted context)
}
```

### Conflict Output Format

```json
{
  "name_collisions": [
    {
      "skill_name": "code-review",
      "instances": [
        {"namespaced_id": "github:code-review-expert:code-review-expert", "scope": "github-sourced"},
        {"namespaced_id": "plugin:everything-claude-code:code-review", "scope": "plugin"}
      ],
      "severity": "high",
      "impact": "Claude may load both, wasting context tokens"
    }
  ],
  "content_overlaps": [
    {
      "skill_a": "backend-patterns",
      "skill_b": "api-design",
      "similarity_pct": 34,
      "shared_keywords": ["api", "endpoint", "rest", "request", "response"]
    }
  ],
  "scope_conflicts": [
    {
      "skill_name": "find-skills",
      "scopes": ["github-sourced", "plugin"],
      "content_match": false,
      "recommendation": "Remove duplicate from ~/.claude/skills/ (github-sourced)"
    }
  ]
}
```

---

## 5. Performance Impact Calculation

### Token Estimation

```bash
calc_token_estimate() {
  # Rule of thumb: ~4 characters per token for English text
  # More accurate: ~3.5 chars/token for code-heavy content
  
  local total_chars=0
  for skill in skills:
    local chars=$(wc -c < "$skill_path")
    total_chars=$((total_chars + chars))
  
  local tokens=$((total_chars / 4))
  echo "$tokens"
}
```

### Context Window Pressure

```bash
calc_context_pressure() {
  local skill_tokens=$1
  local context_window=${2:-128000}  # default: Claude 128K
  
  # Claude loads ALL active skills into context on every message
  local pressure_pct=$((skill_tokens * 100 / context_window))
  echo "$pressure_pct"
}
```

### Load Time Estimate

```bash
calc_load_time_estimate() {
  # Based on file count and average parse time
  # Rough model: ~0.5ms per skill for frontmatter parsing
  local skill_count=$1
  local total_size=$2
  
  local parse_time=$((skill_count * 0.5))  # ms
  local io_time=$((total_size / 10000))    # ~10KB/ms on SSD
  echo $((parse_time + io_time))
}
```

### Full Performance Report

```json
{
  "token_estimate": {
    "total_tokens": 45230,
    "total_chars": 180920,
    "skill_count": 32,
    "avg_tokens_per_skill": 1413
  },
  "context_pressure": {
    "model": "claude-sonnet-4-5",
    "context_window": 200000,
    "skill_usage_pct": 22.6,
    "remaining_for_conversation": 154770
  },
  "load_estimate_ms": 34,
  "largest_skills": [
    {"name": "configure-ecc", "tokens": 8420, "pct_of_total": 18.6},
    {"name": "skill-creator", "tokens": 4230, "pct_of_total": 9.4}
  ],
  "recommendations": [
    {"priority": "high", "action": "Disable unused plugin skills to free ~12K tokens"},
    {"priority": "medium", "action": "Merge overlapping api-design + backend-patterns"}
  ]
}
```

---

## 6. Error Handling

### Edge Cases and Handling

| Edge Case | Detection | Response |
|-----------|-----------|----------|
| `~/.claude/skills/` doesn't exist | `[[ -d "$SKILLS_DIR" ]]` | Warning, skip scope, continue |
| `~/.agents/.skill-lock.json` missing | `[[ -f "$LOCK_FILE" ]]` | Warning, no GitHub-sourced skills, continue |
| `installed_plugins.json` missing | `[[ -f "$PLUGINS_FILE" ]]` | Warning, no plugin skills, continue |
| SKILL.md without frontmatter | `grep -c '^---' "$file" < 2` | Warning: "malformed frontmatter", use filename as name |
| SKILL.md with unclosed frontmatter | `grep -n '^---' "$file"` count != even | Error on that skill, skip, continue |
| GitHub API 403 (rate limit) | HTTP 403 response | "Rate limited, showing cached data" + retry-after |
| GitHub API 404 (repo deleted) | HTTP 404 response | "Source repo not found" → mark as stale |
| Network unavailable | curl exit code != 0 | "Offline mode" → use cached data only |
| Empty skill directory | No files found in scope | "No skills found in <scope>" |
| Symlink broken | `[[ -L "$file" && ! -e "$file" ]]` | "Broken symlink" → recommend cleanup |
| Plugin cache missing | Plugin installPath doesn't exist | "Plugin uninstalled but still registered" |
| `jq` not installed | `command -v jq` fails | Use pure-bash json.sh fallback |
| macOS vs Linux date parsing | `date -d` vs `date -r` | Detect platform, use correct flag |

### Error Output Format

```bash
# All errors go to stderr, never stdout (stdout is data)
echo "❌ Error: ~/.claude/skills/ directory not found" >&2
echo "⚠️  Warning: SKILL.md at $path has malformed frontmatter" >&2

# Exit codes
# 0 = success
# 1 = general error (missing args, invalid command)
# 2 = API failure (rate limit, network)
# 3 = partial success (some skills failed, others succeeded)
```

### Defensive Patterns in Every Script

```bash
# At top of every command script
set -euo pipefail  # Exit on error, undefined vars, pipe failures

# Trap for cleanup
trap 'rm -f "$tmpfile" 2>/dev/null' EXIT

# Validate prerequisites
validate_prereqs() {
  local missing=()
  for cmd in curl grep sed awk; do
    command -v "$cmd" >/dev/null 2>&1 || missing+=("$cmd")
  done
  
  if (( ${#missing[@]} > 0 )); then
    echo "❌ Missing required commands: ${missing[*]}" >&2
    exit 1
  fi
}
```

---

## 7. SKILL.md Integration

### Purpose
Installable skill so AI agents (Claude, Cursor, etc.) can use `mgr-skills` natively.

### SKILL.md Structure

```markdown
---
name: mgr-skills
description: Manage, analyze, and optimize agent skills. Provides list, check, upgrade, analyze, and report commands for all skill scopes.
---

# mgr_skills - Skill Management Tool

## When to Use

- User asks "what skills do I have installed?"
- User wants to check for skill updates
- User asks about skill conflicts or performance impact
- User wants to clean up unused skills
- Proactive: after installing new skills, run `mgr-skills analyze`

## Commands

### List all skills
\`\`\`bash
/Users/michael.tan/app/mgr_skills/mgr-skills list
\`\`\`

### Check for updates (without reinstalling)
\`\`\`bash
/Users/michael.tan/app/mgr_skills/mgr-skills check
\`\`\`

### Analyze conflicts and health
\`\`\`bash
/Users/michael.tan/app/mgr_skills/mgr-skills analyze
\`\`\`

### Full performance report
\`\`\`bash
/Users/michael.tan/app/mgr_skills/mgr-skills report
\`\`\`

### Upgrade specific skills
\`\`\`bash
/Users/michael.tan/app/mgr_skills/mgr-skills upgrade <skill-name>
\`\`\`

### Machine-readable output (all commands)
\`\`\`bash
mgr-skills list --json
mgr-skills check --json
mgr-skills analyze --json
mgr-skills report --json
\`\`\`

## Proactive Usage

1. After any skill install/uninstall, run `mgr-skills analyze` to check for conflicts
2. Weekly: run `mgr-skills check` and offer to upgrade
3. If user mentions slow performance: run `mgr-skills report` and share context pressure metrics
4. If user has many skills (>20): suggest disabling unused ones based on report recommendations

## Output Interpretation

### Health Score
- **90-100**: Excellent - all skills current, no conflicts
- **70-89**: Good - minor issues, some updates available
- **50-69**: Fair - conflicts detected or many outdated skills
- **0-49**: Poor - significant conflicts, many stale skills, high context pressure

### Context Pressure
- **<10%**: No impact
- **10-25%**: Moderate - consider disabling unused skills
- **>25%**: High - recommend immediate cleanup
```

### Prompt Templates (for AI agent usage)

The SKILL.md instructs agents to:

1. **Auto-detect stale skills**: After any skill-related operation, run `mgr-skills check` silently
2. **Report conflicts**: When loading a skill that has a collision, warn the user
3. **Suggest optimizations**: When context is tight, recommend which skills to disable based on `mgr-skills report`
4. **Pre-flight checks**: Before installing a new skill, run `mgr-skills analyze` to check if it would create conflicts

---

## Implementation Order

| Phase | Files | Dependencies |
|-------|-------|-------------|
| **Phase 1: Foundation** | `constants.sh`, `colors.sh`, `json.sh`, `yaml_frontmatter.sh`, `mgr-skills` | None |
| **Phase 2: Discovery** | `skill_discovery.sh`, `cmd_list.sh` | Phase 1 |
| **Phase 3: Updates** | `github_api.sh`, `update_check.sh`, `cmd_check.sh` | Phase 2 |
| **Phase 4: Upgrade** | `cmd_upgrade.sh` | Phase 3 |
| **Phase 5: Analysis** | `conflict_detect.sh`, `cmd_analyze.sh` | Phase 2 |
| **Phase 6: Report** | `perf_analyze.sh`, `health_score.sh`, `cmd_report.sh` | Phase 2, 5 |
| **Phase 7: Skill** | `SKILL.md`, `README.md` | All phases |
| **Phase 8: Tests** | `tests/*.sh` | All phases |

---

## Output Format Examples

### `list` (default)
```
📦 Installed Skills (14 total)

NAME                    SCOPE            SOURCE                    SIZE    UPDATED
──────────────────────  ───────────────  ────────────────────────  ──────  ──────────
code-review-expert      github-sourced   sanyuan0704/code-review…  2.1KB   2026-02-28
find-skills             github-sourced   vercel-labs/skills        3.4KB   2026-02-28
api-design              plugin           everything-claude-code    4.8KB   2026-02-15
backend-patterns        plugin           everything-claude-code    5.2KB   2026-02-15
learned/tdd-workflow    manual           user-created              1.8KB   2026-04-03
```

### `check` (default)
```
🔍 Checking for skill updates...

NAME                    STATUS          LOCAL      REMOTE
──────────────────────  ──────────────  ─────────  ─────────
code-review-expert      ✅ Up to date    bc0aefb    bc0aefb
find-skills             🔄 Update avail  c2f3117    a8d4e92
api-design              ✅ Up to date    4ff6831    4ff6831

Summary: 1 update available, 2 up to date
```

### `analyze` (default)
```
🔬 Skill Analysis

CONFLICTS (1 found):
⚠️  NAME COLLISION: "find-skills"
   • github-sourced: vercel-labs/skills (3.4KB)
   • plugin: everything-claude-code/find-skills (2.8KB)
   → Different content! Claude loads BOTH, wasting ~1.5K tokens

STALE WARNINGS:
• find-skills: Update available (remote commit a8d4e92)

OVERLAPPING CONTENT:
• api-design ↔ backend-patterns: 34% keyword overlap
  Shared: api, endpoint, rest, request, response
```

### `report` (default)
```
📊 Skill Health Report

HEALTH SCORE: 78/100 (Good)
  Current skills:     +30/30
  No critical conf.:  +25/25
  Context pressure:   +15/20 (22.6%)
  Skill freshness:    +8/25 (1 update pending)

CONTEXT PRESSURE:
  Total skill tokens:  45,230
  Context window:      200,000 (claude-sonnet-4-5)
  Usage:               22.6%
  Available for chat:  154,770 tokens

TOP 3 LARGEST SKILLS:
1. configure-ecc    8,420 tokens (18.6%)
2. skill-creator    4,230 tokens  (9.4%)
3. backend-patterns 3,890 tokens  (8.6%)

RECOMMENDATIONS:
[HIGH]   Update find-skills (update available since 2026-03-15)
[MEDIUM] Resolve find-skills name collision (duplicate in github + plugin)
[LOW]    Consider merging api-design + backend-patterns (34% overlap)
```
