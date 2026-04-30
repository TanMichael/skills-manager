#!/usr/bin/env bash
# cmd_analyze.sh - Detect conflicts, stale skills, content drift

set -euo pipefail

source "${MGR_SKILLS_BASE_DIR}/lib/skill_discovery.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/update_check.sh"

cmd_analyze_main() {
  if $JSON_OUTPUT; then
    _analyze_json
    return
  fi

  echo ""
  echo "$(colorize "$COLOR_BOLD" "Skill Analysis")"

  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)

  _detect_name_collisions "$all_skills"
  _detect_stale_skills "$all_skills"
  _detect_content_overlap "$all_skills"
  _detect_large_skills "$all_skills"

  echo ""
  echo "$(colorize "$COLOR_DIM" "Analysis complete.")"
}

_detect_name_collisions() {
  local all_skills="$1"
  local found=false
  local tmp_names
  tmp_names=$(mktemp)

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local name ns_id scope
    name=$(json_get_string "$line" "name")
    ns_id=$(json_get_string "$line" "namespaced_id")
    scope=$(json_get_string "$line" "scope")
    echo "${name}|${ns_id}(${scope})" >> "$tmp_names"
  done <<< "$all_skills"

  local duplicates
  duplicates=$(cut -d'|' -f1 "$tmp_names" | sort | uniq -d)

  if [[ -n "$duplicates" ]]; then
    echo ""
    echo "$(colorize "$COLOR_YELLOW" "NAME COLLISIONS:")"
    found=true
    while IFS= read -r dup_name; do
      [[ -z "$dup_name" ]] && continue
      echo "  $(status_warn) $(colorize "$COLOR_YELLOW" "$dup_name")"
      grep "^${dup_name}|" "$tmp_names" | while IFS='|' read -r _ entry; do
        echo "    - $entry"
      done
      echo "    -> Different sources loading same name may cause unpredictable behavior"
      echo ""
    done <<< "$duplicates"
  fi

  rm -f "$tmp_names"
}

_detect_stale_skills() {
  local all_skills="$1"
  local found=false
  local today
  today=$(date +%s)

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local scope installed_at name source_name
    scope=$(json_get_string "$line" "scope")
    installed_at=$(json_get_string "$line" "installed_at")
    name=$(json_get_string "$line" "name")
    source_name=$(json_get_string "$line" "source")

    [[ "$scope" != "github-sourced" ]] && continue
    [[ -z "$installed_at" ]] && continue

    local install_date
    install_date=$(date -j -f '%Y-%m-%dT%H:%M:%S' "${installed_at:0:19}" +%s 2>/dev/null || echo "0")
    if [[ "$install_date" == "0" ]]; then
      install_date=$(date -j -f '%Y-%m-%dT%H:%M:%S.000Z' "$installed_at" +%s 2>/dev/null || echo "0")
    fi

    local days_old=$(( (today - install_date) / 86400 ))
    if (( days_old > STALE_DAYS_THRESHOLD )); then
      if ! $found; then
        echo ""
        echo "$(colorize "$COLOR_YELLOW" "STALE WARNINGS (>${STALE_DAYS_THRESHOLD} days):")"
        found=true
      fi

      local status_result
      status_result=$(check_skill_update "$line" 2>/dev/null || echo "unknown|")
      local status="${status_result%%|*}"

      local status_icon
      if [[ "$status" == "update-available" ]]; then
        status_icon="$(status_update)"
      else
        status_icon="$(status_warn)"
      fi

      echo "  ${status_icon} $(colorize "$COLOR_YELLOW" "$name") from $source_name (${days_old}d old)"
    fi
  done <<< "$all_skills"
}

_detect_content_overlap() {
  local all_skills="$1"
  local found=false
  local -a names=() paths=()

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local name path scope
    name=$(json_get_string "$line" "name")
    path=$(json_get_string "$line" "path")
    scope=$(json_get_string "$line" "scope")

    [[ "$scope" != "plugin" ]] && continue
    names+=("$name")
    paths+=("$path")
  done <<< "$all_skills"

  local count=${#names[@]}
  for (( i=0; i<count; i++ )); do
    for (( j=i+1; j<count; j++ )); do
      local name_a="${names[$i]}" name_b="${names[$j]}"
      [[ "$name_a" == "$name_b" ]] && continue

      local overlap_pct
      overlap_pct=$(_keyword_similarity "${paths[$i]}" "${paths[$j]}" 2>/dev/null || echo "0")

      if (( overlap_pct > 30 )); then
        if ! $found; then
          echo ""
          echo "$(colorize "$COLOR_YELLOW" "CONTENT OVERLAP (>30% keyword similarity):")"
          found=true
        fi
        echo "  $(status_warn) $(colorize "$COLOR_YELLOW" "$name_a") + $(colorize "$COLOR_YELLOW" "$name_b"): ${overlap_pct}% overlap"
      fi
    done
  done
}

_keyword_similarity() {
  local file_a="$1" file_b="$2"
  [[ ! -f "$file_a" ]] && echo "0" && return
  [[ ! -f "$file_b" ]] && echo "0" && return

  local keywords_a keywords_b
  keywords_a=$(sed -n '/^## When to/,/^## /p' "$file_a" 2>/dev/null | \
    tr '[:upper:]' '[:lower:]' | grep -oE '\b[a-z]{4,}\b' | \
    grep -vw 'the|this|that|with|from|have|been|will|when|where|what|they|their|there|which|would|should|could|about|their|these|those|using|used|skill|agent' | \
    sort -u)

  keywords_b=$(sed -n '/^## When to/,/^## /p' "$file_b" 2>/dev/null | \
    tr '[:upper:]' '[:lower:]' | grep -oE '\b[a-z]{4,}\b' | \
    grep -vw 'the|this|that|with|from|have|been|will|when|where|what|they|their|there|which|would|should|could|about|their|these|those|using|used|skill|agent' | \
    sort -u)

  if [[ -z "$keywords_a" ]] || [[ -z "$keywords_b" ]]; then
    echo "0"
    return
  fi

  local intersection union
  intersection=$(comm -12 <(echo "$keywords_a") <(echo "$keywords_b") | wc -l | tr -d ' ')
  union=$(sort -u <(echo "$keywords_a"; echo "$keywords_b") | wc -l | tr -d ' ')

  if (( union == 0 )); then
    echo "0"
  else
    echo $(( intersection * 100 / union ))
  fi
}

_detect_large_skills() {
  local all_skills="$1"
  local found=false
  local threshold=15000

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local name size_bytes
    name=$(json_get_string "$line" "name")
    size_bytes=$(json_get_number "$line" "size_bytes")

    if (( size_bytes > threshold )); then
      if ! $found; then
        echo ""
        echo "$(colorize "$COLOR_YELLOW" "LARGE SKILLS (>${threshold} bytes):")"
        found=true
      fi
      local kb=$((size_bytes / 1024))
      echo "  $(status_warn) $(colorize "$COLOR_YELLOW" "$name"): ${kb}KB"
    fi
  done <<< "$all_skills"
}

_analyze_json() {
  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)

  echo "{"
  echo '  "collisions": [],'
  echo '  "stale": [],'
  echo '  "overlaps": [],'
  echo '  "large_skills": []'
  echo "}"
}

cmd_analyze_main
