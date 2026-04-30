#!/usr/bin/env bash
# cmd_check.sh - Check for skill updates

set -euo pipefail

source "${MGR_SKILLS_BASE_DIR}/lib/update_check.sh"

_truncate() {
  local str="$1" max_len="${2:-30}"
  if (( ${#str} > max_len )); then
    echo "${str:0:$((max_len - 2))}.."
  else
    echo "$str"
  fi
}

cmd_check_main() {
  if $JSON_OUTPUT; then
    check_all_updates
    return
  fi

  echo ""
  echo "$(colorize "$COLOR_BOLD" "Checking for skill updates...")"
  echo ""

  local tmp_results
  tmp_results=$(mktemp)
  local summary_line=""

  check_all_updates > "$tmp_results" 2>"${tmp_results}.summary"
  summary_line=$(cat "${tmp_results}.summary" 2>/dev/null || echo "SUMMARY|0|0|0|0")

  print_table_header "NAME" "SCOPE" "SOURCE" "STATUS" "DETAIL"

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    [[ "$line" == SUMMARY* ]] && continue

    local name scope source status detail
    name=$(json_get_string "$line" "name")
    scope=$(json_get_string "$line" "scope")
    source=$(json_get_string "$line" "source")
    status=$(json_get_string "$line" "status")
    detail=$(json_get_string "$line" "detail")

    local status_icon
    case "$status" in
      up-to-date)
        status_icon="$(colorize "$COLOR_BRIGHT_GREEN" "up-to-date")"
        ;;
      update-available)
        status_icon="$(colorize "$COLOR_CYAN" "UPDATE")"
        ;;
      rate-limited)
        status_icon="$(colorize "$COLOR_YELLOW" "RATE-LIMIT")"
        ;;
      repo-not-found)
        status_icon="$(colorize "$COLOR_BRIGHT_RED" "DELETED")"
        ;;
      manual)
        status_icon="$(colorize "$COLOR_DIM" "manual")"
        ;;
      *)
        status_icon="$(colorize "$COLOR_DIM" "${status}")"
        ;;
    esac

    print_table_row \
      "$(_truncate "$name" 24)" \
      "$scope" \
      "$(_truncate "$source" 24)" \
      "$status_icon" \
      "$(_truncate "$detail" 30)"
  done < "$tmp_results"

  rm -f "$tmp_results" "${tmp_results}.summary"

  IFS='|' read -r _ up_to_date update_avail cannot_chk rate_lim <<< "$summary_line"

  echo ""
  echo "Summary: $(colorize "$COLOR_BRIGHT_GREEN" "${up_to_date:-0} up-to-date") | $(colorize "$COLOR_CYAN" "${update_avail:-0} updates available") | ${cannot_chk:-0} cannot check | ${rate_lim:-0} rate limited"
}

cmd_check_main
