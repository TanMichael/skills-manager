#!/usr/bin/env bash
# update_check.sh - Check for skill updates without reinstalling

set -euo pipefail

if [[ -z "${MGR_SKILLS_BASE_DIR:-}" ]]; then
  MGR_SKILLS_BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fi
source "${MGR_SKILLS_BASE_DIR}/lib/constants.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/github_api.sh"
source "${MGR_SKILLS_BASE_DIR}/lib/skill_discovery.sh"

check_skill_update() {
  local skill_record="$1"
  
  local scope source_name installed_at
  scope=$(json_get_string "$skill_record" "scope")
  source_name=$(json_get_string "$skill_record" "source")
  installed_at=$(json_get_string "$skill_record" "installed_at")

  case "$scope" in
    github-sourced)
      local lock_source
      lock_source=$(json_get_string "$skill_record" "skill_lock_source")
      local folder_hash
      folder_hash=$(json_get_string "$skill_record" "local_hash")
      
      if [[ -z "$lock_source" ]]; then
        echo "cannot-check|No GitHub source info"
        return
      fi
      
      local remote_sha
      remote_sha=$(gh_get_latest_commit "$lock_source")
      
      case "$remote_sha" in
        RATE_LIMITED)
          echo "rate-limited|GitHub API rate limit exceeded"
          return 1
          ;;
        NOT_FOUND)
          echo "repo-not-found|Source repository may have been deleted"
          return
          ;;
        "")
          echo "check-failed|Could not fetch remote commit"
          return
          ;;
      esac
      
      if [[ "$folder_hash" == "$remote_sha" ]] || [[ -z "$folder_hash" ]]; then
        if [[ -z "$folder_hash" ]]; then
          local local_hash
          local_hash=$(json_get_string "$skill_record" "local_hash")
          echo "unknown|$local_hash|$remote_sha"
        else
          echo "up-to-date|$folder_hash|$remote_sha"
        fi
      else
        local msg
        msg=$(gh_get_commit_message "$lock_source" "$remote_sha" 2>/dev/null || echo "")
        echo "update-available|$folder_hash|$remote_sha|$msg"
      fi
      ;;
    plugin)
      local plugin_version plugin_commit
      plugin_version=$(json_get_string "$skill_record" "plugin_version")
      plugin_commit=$(json_get_string "$skill_record" "plugin_commit")
      
      if [[ -z "$plugin_commit" ]] || [[ "$plugin_version" == "unknown" ]]; then
        echo "cannot-check|No version tracking for this plugin"
        return
      fi
      
      local marketplace_key=""
      if [[ "$source_name" == "everything-claude-code" ]]; then
        marketplace_key="everything-claude-code"
      elif [[ "$source_name" == "frontend-design" ]]; then
        marketplace_key="claude-plugins-official"
      fi
      
      if [[ -z "$marketplace_key" ]] || [[ ! -f "$MARKETPLACES_JSON" ]]; then
        echo "cannot-check|Unknown plugin marketplace"
        return
      fi
      
      local marketplace_repo
      marketplace_repo=$(grep -A5 "\"$marketplace_key\"" "$MARKETPLACES_JSON" | grep '"repo"' | head -1 | sed 's/.*"repo"[[:space:]]*:[[:space:]]*"\([^"]*\)"/\1/')
      
      if [[ -z "$marketplace_repo" ]]; then
        echo "cannot-check|Marketplace repo not found"
        return
      fi
      
      local remote_sha
      remote_sha=$(gh_get_latest_commit "$marketplace_repo")
      
      case "$remote_sha" in
        RATE_LIMITED|NOT_FOUND|"")
          echo "check-failed|Could not check plugin updates"
          return
          ;;
      esac
      
      if [[ "$plugin_commit" == "$remote_sha" ]]; then
        echo "up-to-date|$plugin_commit|$remote_sha"
      else
        echo "update-available|$plugin_commit|$remote_sha"
      fi
      ;;
    manual|rule)
      echo "manual|No update mechanism for local/manual skills"
      ;;
    *)
      echo "unknown|Unknown scope: $scope"
      ;;
  esac
}

check_all_updates() {
  local all_skills
  all_skills=$(discover_all_skills 2>/dev/null)
  
  local -a results=()
  local up_to_date=0 update_available=0 cannot_check=0 rate_limited=0
  
  while IFS= read -r line; do
    [[ -z "$line" ]] && continue
    
    local name scope status_result
    name=$(json_get_string "$line" "name")
    scope=$(json_get_string "$line" "scope")
    
    status_result=$(check_skill_update "$line" 2>/dev/null || echo "check-failed|Error checking")
    local status="${status_result%%|*}"
    local detail="${status_result#*|}"
    
    case "$status" in
      up-to-date) up_to_date=$((up_to_date + 1)) ;;
      update-available) update_available=$((update_available + 1)) ;;
      rate-limited) rate_limited=$((rate_limited + 1)) ;;
      *) cannot_check=$((cannot_check + 1)) ;;
    esac
    
    json_emit \
      "name" "$name" \
      "scope" "$scope" \
      "source" "$(json_get_string "$line" "source")" \
      "status" "$status" \
      "detail" "$detail" \
      "installed_at" "$(json_get_string "$line" "installed_at")"
    echo ""
  done <<< "$all_skills"
  
  echo "SUMMARY|${up_to_date}|${update_available}|${cannot_check}|${rate_limited}" >&2
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  check_all_updates
fi
