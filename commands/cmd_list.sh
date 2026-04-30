#!/usr/bin/env bash
# cmd_list.sh - List all installed skills

set -euo pipefail

source "${MGR_SKILLS_BASE_DIR}/lib/skill_discovery.sh"

_truncate() {
  local str="$1" max_len="${2:-30}"
  if (( ${#str} > max_len )); then
    echo "${str:0:$((max_len - 2))}.."
  else
    echo "$str"
  fi
}

_human_size() {
  local bytes="${1:-0}"
  if (( bytes > 1024 )); then
    echo "$((bytes / 1024))KB"
  else
    echo "${bytes}B"
  fi
}

_format_date() {
  local iso_date="$1"
  if [[ -z "$iso_date" ]]; then
    echo "N/A"
    return
  fi
  echo "${iso_date:0:10}"
}

_print_scope() {
  local scope_label="$1" scope_value="$2"
  local skills_data="$3"

  local -a names=() sources=() sizes=() lines_arr=() dates=() versions=()
  local count=0

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local s
    s=$(json_get_string "$line" "scope")
    [[ "$s" != "$scope_value" ]] && continue

    local name source_val size_bytes line_count installed_at plugin_version
    name=$(json_get_string "$line" "name")
    source_val=$(json_get_string "$line" "source")
    size_bytes=$(json_get_number "$line" "size_bytes")
    line_count=$(json_get_number "$line" "line_count")
    installed_at=$(json_get_string "$line" "installed_at")
    plugin_version=$(json_get_string "$line" "plugin_version")

    names+=("$name")
    sources+=("$source_val")
    sizes+=("$(_human_size "${size_bytes:-0}")")
    lines_arr+=("${line_count:-0}")
    dates+=("$(_format_date "$installed_at")")
    versions+=("${plugin_version:-}")
    count=$((count + 1))
  done <<< "$skills_data"

  if (( count == 0 )); then
    return 0
  fi

  echo ""
  print_header "${scope_label} (${count})"

  if [[ "$scope_value" == "plugin" ]]; then
    print_table_header "NAME" "PLUGIN" "VERSION" "SIZE" "LINES" "INSTALLED"
  elif [[ "$scope_value" == "rule" ]]; then
    print_table_header "NAME" "CATEGORY" "SIZE" "LINES"
  else
    print_table_header "NAME" "SOURCE" "SIZE" "LINES" "INSTALLED"
  fi

  for i in "${!names[@]}"; do
    if [[ "$scope_value" == "plugin" ]]; then
      print_table_row \
        "$(_truncate "${names[$i]}" 22)" \
        "$(_truncate "${sources[$i]}" 22)" \
        "${versions[$i]}" \
        "${sizes[$i]}" \
        "${lines_arr[$i]}" \
        "${dates[$i]}"
    elif [[ "$scope_value" == "rule" ]]; then
      print_table_row \
        "$(_truncate "${names[$i]}" 28)" \
        "$(_truncate "${sources[$i]}" 22)" \
        "${sizes[$i]}" \
        "${lines_arr[$i]}"
    else
      print_table_row \
        "$(_truncate "${names[$i]}" 22)" \
        "$(_truncate "${sources[$i]}" 22)" \
        "${sizes[$i]}" \
        "${lines_arr[$i]}" \
        "${dates[$i]}"
    fi
  done
  echo ""
}

cmd_list_main() {
  local scope_filter="${1:-}"

  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)

  if [[ -z "$all_skills" ]]; then
    msg_info "No skills found."
    return 0
  fi

  if $JSON_OUTPUT; then
    local first=true
    echo "["
    while IFS= read -r line; do
      [[ -z "$line" ]] && continue
      if [[ -n "$scope_filter" ]]; then
        local s
        s=$(json_get_string "$line" "scope")
        [[ "$s" != "$scope_filter" ]] && continue
      fi
      if $first; then first=false; else echo ","; fi
      echo "  $line"
    done <<< "$all_skills"
    echo ""
    echo "]"
    return 0
  fi

  local total_count
  total_count=$(echo "$all_skills" | grep -c '"name"' 2>/dev/null || echo "0")
  echo ""
  echo "$(colorize "$COLOR_BOLD" "Installed Skills (${total_count} total)")"

  local total_tokens=0
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local sb
    sb=$(json_get_number "$line" "size_bytes")
    total_tokens=$((total_tokens + ${sb:-0} / CHARS_PER_TOKEN))
  done <<< "$all_skills"

  local -a scopes=("github-sourced" "plugin" "manual" "rule")
  local -a labels=("GitHub-Sourced" "Plugin" "Manual" "Rules")

  for i in "${!scopes[@]}"; do
    if [[ -n "$scope_filter" && "${scopes[$i]}" != "$scope_filter" ]]; then
      continue
    fi
    _print_scope "${labels[$i]}" "${scopes[$i]}" "$all_skills"
  done

  local unique_scopes
  unique_scopes=$(echo "$all_skills" | grep -o '"scope":"[^"]*"' | sort -u | wc -l | tr -d ' ')

  echo ""
  echo "$(colorize "$COLOR_DIM" "Summary: ${total_count} skills | ${unique_scopes} scopes | ~${total_tokens} tokens estimated")"
}

cmd_list_main "${1:-}"
