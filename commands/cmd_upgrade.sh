#!/usr/bin/env bash
# cmd_upgrade.sh - Selectively upgrade skills with confirmation

set -euo pipefail

source "${MGR_SKILLS_BASE_DIR}/lib/update_check.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/github_api.sh"

cmd_upgrade_main() {
  local target_skill="${1:-}"

  echo ""
  echo "$(colorize "$COLOR_BOLD" "Checking for available upgrades...")"
  echo ""

  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)

  local -a upgradeable=()

  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    local scope
    scope=$(json_get_string "$line" "scope")
    [[ "$scope" != "github-sourced" ]] && continue

    local status_result
    status_result=$(check_skill_update "$line" 2>/dev/null || echo "check-failed|error")
    local status="${status_result%%|*}"

    if [[ "$status" == "update-available" ]]; then
      upgradeable+=("$line")
    fi
  done <<< "$all_skills"

  if [[ ${#upgradeable[@]} -eq 0 ]]; then
    msg_info "No skills have available updates."
    return 0
  fi

  echo "$(colorize "$COLOR_BRIGHT_GREEN" "${#upgradeable[@]}") skill(s) can be upgraded:"
  echo ""

  for skill in "${upgradeable[@]}"; do
    local name source_name status_detail
    name=$(json_get_string "$skill" "name")
    source_name=$(json_get_string "$skill" "source")
    status_detail=$(check_skill_update "$skill" 2>/dev/null || echo "")
    local detail="${status_detail#*|}"
    local remote_sha="${detail%%|*}"

    if [[ -n "$target_skill" && "$name" != "$target_skill" ]]; then
      continue
    fi

    echo "  $(colorize "$COLOR_CYAN" "$name") from $source_name"
    echo "    New commit: ${remote_sha:0:12}"
    echo ""
  done

  if [[ -n "$target_skill" ]]; then
    local -a target_skills=()
    for skill in "${upgradeable[@]}"; do
      local name
      name=$(json_get_string "$skill" "name")
      if [[ "$name" == "$target_skill" ]]; then
        target_skills+=("$skill")
      fi
    done

    if [[ ${#target_skills[@]} -eq 0 ]]; then
      msg_info "No upgrade available for '$target_skill'."
      return 0
    fi

    echo -n "Upgrade '$target_skill'? [y/N]: "
    read -r confirm
    if [[ "$confirm" == [yY] ]]; then
      for skill in "${target_skills[@]}"; do
        _upgrade_skill "$skill"
      done
    else
      msg_info "Upgrade cancelled."
    fi
  else
    echo -n "Upgrade all listed skills? [y/N]: "
    read -r confirm
    if [[ "$confirm" == [yY] ]]; then
      for skill in "${upgradeable[@]}"; do
        _upgrade_skill "$skill"
      done
    else
      msg_info "Upgrade cancelled."
    fi
  fi
}

_upgrade_skill() {
  local skill_record="$1"
  local name source lock_source
  name=$(json_get_string "$skill_record" "name")
  source=$(json_get_string "$skill_record" "source")
  lock_source=$(json_get_string "$skill_record" "skill_lock_source")

  echo ""
  echo "Upgrading $(colorize "$COLOR_CYAN" "$name")..."

  if [[ -n "$lock_source" ]]; then
    local skill_dir="${AGENTS_SKILLS_DIR}/${name}"
    if [[ -d "$skill_dir" ]]; then
      cd "$skill_dir"
      if git pull origin main 2>/dev/null; then
        msg_ok "$name upgraded successfully"
      else
        msg_warn "Git pull failed for $name, trying reinstall..."
        _reinstall_skill "$lock_source" "$name"
      fi
    else
      _reinstall_skill "$lock_source" "$name"
    fi
  else
    msg_warn "Cannot upgrade $name - no Git source found"
  fi
}

_reinstall_skill() {
  local repo="$1" skill_name="$2"
  if command -v npx >/dev/null 2>&1; then
    npx skills add "$repo" -s "$skill_name" -y 2>/dev/null && \
      msg_ok "$skill_name reinstalled" || \
      msg_warn "Reinstall failed for $skill_name"
  else
    msg_warn "npx not available, cannot reinstall $skill_name"
  fi
}

cmd_upgrade_main "${1:-}"
