#!/usr/bin/env bash
# skill_discovery.sh - Scan all skill scopes, build unified registry
# Each function emits newline-delimited JSON records to stdout

set -euo pipefail

# Source dependencies (if not already loaded by entry point)
if [[ -z "${MGR_SKILLS_BASE_DIR:-}" ]]; then
  MGR_SKILLS_BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fi
source "${MGR_SKILLS_BASE_DIR}/lib/constants.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/json.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/yaml_frontmatter.sh"

# ─── GitHub-sourced skills ─────────────────────────────────────────────

discover_github_skills() {
  if [[ ! -f "$SKILL_LOCK_FILE" ]]; then
    msg_warn "No skill lock file found at $SKILL_LOCK_FILE"
    return 0
  fi

  local current_name="" current_source="" current_source_type=""
  local current_skill_path="" current_folder_hash="" current_installed_at="" current_updated_at=""
  local in_skills=false
  local depth=0

  emit_current() {
    if [[ -n "$current_name" && -n "$current_source" ]]; then
      local actual_path="${AGENTS_SKILLS_DIR}/${current_name}/SKILL.md"
      if [[ -f "$actual_path" ]]; then
        _emit_skill_record "$actual_path" "github-sourced" "$current_source" "$current_source_type" \
          "$current_installed_at" "$current_updated_at" \
          "github-sourced:${current_source}:${current_name}" \
          "$current_source" "$current_skill_path" "" ""
      else
        msg_warn "GitHub skill '${current_name}' SKILL.md not found at ${actual_path}"
      fi
    fi
  }

  while IFS= read -r line; do
    # Detect "skills": { opening
    if [[ "$line" =~ \"skills\"[[:space:]]*:[[:space:]]*\{ ]] && ! $in_skills; then
      in_skills=true
      depth=1
      continue
    fi

    if $in_skills; then
      local opens closes
      opens=$(printf '%s' "$line" | tr -cd '{' | wc -c)
      closes=$(printf '%s' "$line" | tr -cd '}' | wc -c)
      depth=$((depth + opens - closes))

      if [[ "$line" =~ ^[[:space:]]*\"([a-zA-Z0-9_/-]+)\"[[:space:]]*:[[:space:]]*\{ ]]; then
        local _match="${BASH_REMATCH[1]}"
        if (( depth >= 2 )); then
          emit_current
          current_name="$_match"
          current_source="" current_source_type=""
          current_skill_path="" current_folder_hash=""
          current_installed_at="" current_updated_at=""
        fi
      fi

      if [[ ! "$line" =~ \"sourceType\" ]] && [[ ! "$line" =~ \"sourceUrl\" ]] && [[ "$line" =~ \"source\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_source="${BASH_REMATCH[1]}"
      fi
      if [[ "$line" =~ \"sourceType\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_source_type="${BASH_REMATCH[1]}"
      fi
      if [[ "$line" =~ \"skillPath\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_skill_path="${BASH_REMATCH[1]}"
      fi
      if [[ "$line" =~ \"skillFolderHash\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_folder_hash="${BASH_REMATCH[1]}"
      fi
      if [[ "$line" =~ \"installedAt\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_installed_at="${BASH_REMATCH[1]}"
      fi
      if [[ "$line" =~ \"updatedAt\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
        current_updated_at="${BASH_REMATCH[1]}"
      fi

      if (( depth <= 0 )); then
        emit_current
        break
      fi
    fi
  done < "$SKILL_LOCK_FILE"
}

# ─── Plugin skills ─────────────────────────────────────────────────────

discover_plugin_skills() {
  local plugin_cache_dir="${CLAUDE_HOME}/plugins/cache"

  if [[ ! -d "$plugin_cache_dir" ]]; then
    msg_warn "Plugin cache directory not found: $plugin_cache_dir"
    return 0
  fi

  local tmp_plugin_info
  tmp_plugin_info=$(mktemp)

  if [[ -f "$PLUGINS_JSON" ]]; then
    local current_plugin=""
    while IFS= read -r line; do
      if [[ "$line" =~ ^[[:space:]]*\"([^\"]+)@([^\"]+)\"[[:space:]]*:[[:space:]]*\[ ]]; then
        current_plugin="${BASH_REMATCH[1]}"
      fi
      if [[ -n "$current_plugin" ]]; then
        if [[ "$line" =~ \"version\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
          echo "VERSION|${current_plugin}|${BASH_REMATCH[1]}" >> "$tmp_plugin_info"
        fi
        if [[ "$line" =~ \"gitCommitSha\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
          echo "COMMIT|${current_plugin}|${BASH_REMATCH[1]}" >> "$tmp_plugin_info"
        fi
        if [[ "$line" =~ \"installedAt\"[[:space:]]*:[[:space:]]*\"([^\"]*)\" ]]; then
          echo "INSTALLED|${current_plugin}|${BASH_REMATCH[1]}" >> "$tmp_plugin_info"
        fi
      fi
    done < "$PLUGINS_JSON"
  fi

  _lookup_plugin() {
    local field="$1" pname="$2"
    grep "^${field}|${pname}|" "$tmp_plugin_info" 2>/dev/null | tail -1 | cut -d'|' -f3
  }

  while IFS= read -r skill_file; do
    [[ -z "$skill_file" ]] && continue

    local rel_path="${skill_file#*${plugin_cache_dir}/}"
    local plugin_name
    plugin_name=$(echo "$rel_path" | cut -d'/' -f2)

    local version
    version=$(_lookup_plugin "VERSION" "$plugin_name")
    version="${version:-unknown}"
    local commit
    commit=$(_lookup_plugin "COMMIT" "$plugin_name")
    local installed
    installed=$(_lookup_plugin "INSTALLED" "$plugin_name")

    _emit_skill_record "$skill_file" "plugin" "$plugin_name" "plugin" "$installed" "$installed" \
      "plugin:${plugin_name}:$(basename "$(dirname "$skill_file")")" "" "" "$version" "$commit"
  done < <(find "$plugin_cache_dir" -name "SKILL.md" -not -path "*/docs/*" -not -path "*/.cursor/*" 2>/dev/null | sort)
}

# ─── Manual/user skills ────────────────────────────────────────────────

discover_manual_skills() {
  if [[ ! -d "$CLAUDE_SKILLS_DIR" ]]; then
    msg_warn "Claude skills directory not found: $CLAUDE_SKILLS_DIR"
    return 0
  fi

  for entry in "$CLAUDE_SKILLS_DIR"/*/; do
    [[ ! -d "$entry" ]] && continue

    local dir_name
    dir_name=$(basename "$entry")

    if [[ -L "${entry%/}" ]]; then
      continue
    fi

    local skill_file="${entry%/}/SKILL.md"
    if [[ -f "$skill_file" ]]; then
      local mtime
      mtime=$(stat -f '%Sm' -t '%Y-%m-%dT%H:%M:%S' "$skill_file" 2>/dev/null || date '+%Y-%m-%dT%H:%M:%S')
      _emit_skill_record "$skill_file" "manual" "$dir_name" "manual" "$mtime" "$mtime" \
        "manual:${dir_name}:${dir_name}" "" "" "" ""
    fi
  done

  for md_file in "${CLAUDE_SKILLS_DIR}/learned/"*.md; do
    [[ -f "$md_file" ]] || continue
    local md_name
    md_name=$(basename "$md_file" .md)
    local mtime
    mtime=$(stat -f '%Sm' -t '%Y-%m-%dT%H:%M:%S' "$md_file" 2>/dev/null || date '+%Y-%m-%dT%H:%M:%S')
    _emit_skill_record "$md_file" "manual" "learned" "manual" "$mtime" "$mtime" \
      "manual:learned:${md_name}" "" "" "" "" "$md_name"
  done
}

# ─── Rule files ────────────────────────────────────────────────────────

discover_rule_skills() {
  if [[ ! -d "$CLAUDE_RULES_DIR" ]]; then
    msg_warn "Claude rules directory not found: $CLAUDE_RULES_DIR"
    return 0
  fi

  for category_dir in "$CLAUDE_RULES_DIR"/*/; do
    [[ ! -d "$category_dir" ]] && continue
    local category
    category=$(basename "$category_dir")

    for rule_file in "$category_dir"*.md; do
      [[ -f "$rule_file" ]] || continue
      local rule_name
      rule_name=$(basename "$rule_file" .md)

      local mtime
      mtime=$(stat -f '%Sm' -t '%Y-%m-%dT%H:%M:%S' "$rule_file" 2>/dev/null || date '+%Y-%m-%dT%H:%M:%S')

      _emit_skill_record "$rule_file" "rule" "rules/${category}" "rule" "$mtime" "$mtime" \
        "rule:${category}:${rule_name}" "" "" "" "" "$rule_name"
    done
  done
}

# ─── Core emit function ────────────────────────────────────────────────

_emit_skill_record() {
  local file_path="$1" scope="$2" source="$3" source_type="$4"
  local installed_at="${5:-}" updated_at="${6:-}"
  local namespaced_id="${7:-}" lock_source="${8:-}" lock_path="${9:-}"
  local plugin_version="${10:-}" plugin_commit="${11:-}" explicit_name="${12:-}"

  local name="$explicit_name" description=""
  if [[ -z "$name" ]]; then
    local fm_output
    fm_output=$(parse_frontmatter "$file_path" 2>/dev/null || true)
    while IFS='=' read -r key value; do
      case "$key" in
        name) name="$value" ;;
        description) description="$value" ;;
      esac
    done < <(echo "$fm_output")
  fi

  if [[ -z "$name" ]]; then
    name=$(basename "$(dirname "$file_path")")
    [[ "$name" == "." ]] && name=$(basename "$file_path" .md)
  fi

  # Compute file metrics
  local size_bytes line_count local_hash
  size_bytes=$(wc -c < "$file_path" 2>/dev/null | tr -d ' ' || echo "0")
  line_count=$(wc -l < "$file_path" 2>/dev/null | tr -d ' ' || echo "0")
  local_hash=$(compute_file_hash "$file_path")

  # Build JSON record
  json_emit \
    "name" "$name" \
    "scope" "$scope" \
    "source" "$source" \
    "source_type" "$source_type" \
    "path" "$file_path" \
    "description" "$description" \
    "size_bytes" "$size_bytes" \
    "line_count" "$line_count" \
    "installed_at" "$installed_at" \
    "updated_at" "$updated_at" \
    "local_hash" "$local_hash" \
    "namespaced_id" "$namespaced_id" \
    "skill_lock_source" "$lock_source" \
    "skill_lock_path" "$lock_path" \
    "plugin_version" "$plugin_version" \
    "plugin_commit" "$plugin_commit"

  echo ""
}

# ─── Main discovery orchestrator ───────────────────────────────────────

discover_all_skills() {
  discover_github_skills
  discover_plugin_skills
  discover_manual_skills
  discover_rule_skills
}

# If run directly (not sourced), emit all skills
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  discover_all_skills
fi
