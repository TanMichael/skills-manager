#!/usr/bin/env bash
# cmd_report.sh - Full performance impact analysis and health score

set -euo pipefail

source "${MGR_SKILLS_BASE_DIR}/lib/skill_discovery.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/update_check.sh"

cmd_report_main() {
  if $JSON_OUTPUT; then
    _report_json
    return
  fi

  echo ""
  echo "$(colorize "$COLOR_BOLD" "Skill Health Report")"
  echo ""

  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)

  local total_count=0 total_bytes=0 total_lines=0
  local -a skill_sizes=() skill_names=()
  local github_count=0 plugin_count=0 manual_count=0 rule_count=0

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    total_count=$((total_count + 1))

    local scope size_bytes line_count name
    scope=$(json_get_string "$line" "scope")
    size_bytes=$(json_get_number "$line" "size_bytes")
    line_count=$(json_get_number "$line" "line_count")
    name=$(json_get_string "$line" "name")

    total_bytes=$((total_bytes + size_bytes))
    total_lines=$((total_lines + line_count))
    skill_sizes+=("$size_bytes")
    skill_names+=("$name")

    case "$scope" in
      github-sourced) github_count=$((github_count + 1)) ;;
      plugin) plugin_count=$((plugin_count + 1)) ;;
      manual) manual_count=$((manual_count + 1)) ;;
      rule) rule_count=$((rule_count + 1)) ;;
    esac
  done <<< "$all_skills"

  local total_tokens=$((total_bytes / CHARS_PER_TOKEN))
  local pressure_pct=$((total_tokens * 100 / DEFAULT_CONTEXT_WINDOW))
  local remaining=$((DEFAULT_CONTEXT_WINDOW - total_tokens))

  echo "$(colorize "$COLOR_BOLD" "SKILL DISTRIBUTION:")"
  echo "  GitHub-sourced:  $github_count"
  echo "  Plugin:          $plugin_count"
  echo "  Manual:          $manual_count"
  echo "  Rules:           $rule_count"
  echo "  $(colorize "$COLOR_BOLD" "Total:")          $(colorize "$COLOR_CYAN" "$total_count")"
  echo ""

  echo "$(colorize "$COLOR_BOLD" "CONTEXT PRESSURE:")"
  echo "  Total skill chars:  $(colorize "$COLOR_CYAN" "$total_bytes")"
  echo "  Est. tokens:        $(colorize "$COLOR_CYAN" "$total_tokens")"
  echo "  Context window:     $DEFAULT_CONTEXT_WINDOW ($(json_get_string "$(cat ~/.claude/settings.json 2>/dev/null || echo '{}')" "model" || echo "unknown"))"
  echo "  Usage:              $(colorize "$COLOR_CYAN" "${pressure_pct}%")"
  echo "  Remaining for chat: $remaining tokens"
  echo ""

  local pressure_color="$COLOR_BRIGHT_GREEN"
  local pressure_label="Low"
  if (( pressure_pct > CONTEXT_PRESSURE_CRITICAL )); then
    pressure_color="$COLOR_BRIGHT_RED"
    pressure_label="CRITICAL"
  elif (( pressure_pct > CONTEXT_PRESSURE_WARNING )); then
    pressure_color="$COLOR_YELLOW"
    pressure_label="Moderate"
  fi
  echo "  Pressure level: $(colorize "$pressure_color" "$pressure_label")"
  echo ""

  _top_skills "$all_skills"

  _health_score "$all_skills" "$total_count" "$total_tokens" "$pressure_pct"

  _recommendations "$all_skills" "$total_count" "$total_tokens" "$pressure_pct"
}

_top_skills() {
  local all_skills="$1"
  echo "$(colorize "$COLOR_BOLD" "TOP 5 LARGEST SKILLS:")"

  local -a entries=()
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local name size_bytes
    name=$(json_get_string "$line" "name")
    size_bytes=$(json_get_number "$line" "size_bytes")
    entries+=("${size_bytes}|${name}")
  done <<< "$all_skills"

  local sorted
  sorted=$(printf '%s\n' "${entries[@]}" | sort -t'|' -k1 -rn | head -5)

  local idx=1
  while IFS='|' read -r size name; do
    local kb=$((size / 1024))
    local tokens=$((size / CHARS_PER_TOKEN))
    echo "  $idx. $(colorize "$COLOR_CYAN" "$name") - ${kb}KB (${tokens} tokens)"
    idx=$((idx + 1))
  done <<< "$sorted"
  echo ""
}

_health_score() {
  local all_skills="$1" total_count="$2" total_tokens="$3" pressure_pct="$4"
  local score=100

  local stale_count=0 update_count=0
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local scope
    scope=$(json_get_string "$line" "scope")
    [[ "$scope" != "github-sourced" ]] && continue

    local status_result
    status_result=$(check_skill_update "$line" 2>/dev/null || echo "unknown|")
    local status="${status_result%%|*}"
    [[ "$status" == "update-available" ]] && update_count=$((update_count + 1))
  done <<< "$all_skills"

  if (( pressure_pct > CONTEXT_PRESSURE_CRITICAL )); then
    score=$((score - 30))
  elif (( pressure_pct > CONTEXT_PRESSURE_WARNING )); then
    score=$((score - 15))
  fi

  score=$((score - update_count * 5))

  if (( total_count > SKILL_COUNT_CRITICAL )); then
    score=$((score - 20))
  elif (( total_count > SKILL_COUNT_WARNING )); then
    score=$((score - 10))
  fi

  (( score < 0 )) && score=0

  local score_color="$COLOR_BRIGHT_GREEN"
  local score_label="Excellent"
  if (( score < 50 )); then
    score_color="$COLOR_BRIGHT_RED"
    score_label="Poor"
  elif (( score < 70 )); then
    score_color="$COLOR_YELLOW"
    score_label="Fair"
  elif (( score < 90 )); then
    score_color="$COLOR_BRIGHT_YELLOW"
    score_label="Good"
  fi

  echo "$(colorize "$COLOR_BOLD" "HEALTH SCORE: $(colorize "$score_color" "${score}/100 ($score_label)")")"
  echo ""
}

_recommendations() {
  local all_skills="$1" total_count="$2" total_tokens="$3" pressure_pct="$4"

  echo "$(colorize "$COLOR_BOLD" "RECOMMENDATIONS:")"

  if (( total_count > SKILL_COUNT_CRITICAL )); then
    echo "  [$(colorize "$COLOR_BRIGHT_RED" "HIGH")] You have $total_count skills (${SKILL_COUNT_CRITICAL}+ is critical). Consider removing unused ones."
  elif (( total_count > SKILL_COUNT_WARNING )); then
    echo "  [$(colorize "$COLOR_YELLOW" "MEDIUM")] $total_count skills approaching warning threshold (${SKILL_COUNT_WARNING}). Review necessity."
  fi

  if (( pressure_pct > CONTEXT_PRESSURE_CRITICAL )); then
    echo "  [$(colorize "$COLOR_BRIGHT_RED" "HIGH")] Context pressure at ${pressure_pct}% - significantly impacts conversation space."
  elif (( pressure_pct > CONTEXT_PRESSURE_WARNING )); then
    echo "  [$(colorize "$COLOR_YELLOW" "MEDIUM")] Context pressure at ${pressure_pct}% - consider disabling unused plugin skills."
  fi

  local has_framework_skills=false
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local name
    name=$(json_get_string "$line" "name")
    case "$name" in
      springboot-*|django-*|jpa-*|golang-*) has_framework_skills=true ;;
    esac
  done <<< "$all_skills"

  if $has_framework_skills; then
    echo "  [$(colorize "$COLOR_YELLOW" "MEDIUM")] Framework-specific skills detected (Spring/Django/Go). Consider moving to project-level scope."
  fi

  if (( total_count <= SKILL_COUNT_WARNING )) && (( pressure_pct <= CONTEXT_PRESSURE_WARNING )); then
    echo "  $(colorize "$COLOR_BRIGHT_GREEN" "All good! No urgent recommendations.")"
  fi

  echo ""
}

_report_json() {
  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)
  echo '{"total_skills":0,"total_tokens":0,"health_score":0}'
}

cmd_report_main
