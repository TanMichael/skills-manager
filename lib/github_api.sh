#!/usr/bin/env bash
# github_api.sh - GitHub API wrappers with rate-limit handling

set -euo pipefail

if [[ -z "${MGR_SKILLS_BASE_DIR:-}" ]]; then
  MGR_SKILLS_BASE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fi
source "${MGR_SKILLS_BASE_DIR}/lib/constants.sh"

gh_curl() {
  local url="$1"
  shift
  
  local headers=(-H "Accept: application/vnd.github+json")
  if [[ -n "$GITHUB_TOKEN" ]]; then
    headers+=(-H "Authorization: Bearer $GITHUB_TOKEN")
  fi
  
  if [[ $# -gt 0 ]]; then
    headers+=("$@")
  fi
  
  curl -sL --max-time 10 "${headers[@]}" "$url" 2>/dev/null
}

gh_get_latest_commit() {
  local repo="$1"
  local branch="${2:-main}"
  
  local response
  response=$(gh_curl "${GITHUB_API_BASE}/repos/${repo}/commits/${branch}")
  
  if [[ -z "$response" ]] || [[ "$response" == *"rate limit"* ]]; then
    echo "RATE_LIMITED"
    return 1
  fi
  
  if [[ "$response" == *"Not Found"* ]] || [[ "$response" == *"message"* && "$response" == *"404"* ]]; then
    echo "NOT_FOUND"
    return 2
  fi
  
  echo "$response" | grep -o '"sha"[[:space:]]*:[[:space:]]*"[a-f0-9]*"' | head -1 | sed 's/.*"sha"[[:space:]]*:[[:space:]]*"\([a-f0-9]*\)"/\1/'
}

gh_get_commit_message() {
  local repo="$1"
  local sha="$2"
  
  local response
  response=$(gh_curl "${GITHUB_API_BASE}/repos/${repo}/commits/${sha}")
  
  echo "$response" | grep -o '"message"[[:space:]]*:[[:space:]]*"[^"]*"' | head -1 | sed 's/.*"message"[[:space:]]*:[[:space:]]*"\([^"]*\)"/\1/'
}

gh_get_rate_limit() {
  local response
  response=$(gh_curl "${GITHUB_API_BASE}/rate_limit")
  
  local remaining reset_time
  remaining=$(echo "$response" | grep -o '"remaining"[[:space:]]*:[[:space:]]*[0-9]*' | head -1 | grep -o '[0-9]*$')
  reset_time=$(echo "$response" | grep -o '"reset"[[:space:]]*:[[:space:]]*[0-9]*' | head -1 | grep -o '[0-9]*$')
  
  echo "${remaining:-0}|${reset_time:-0}"
}

gh_commits_since() {
  local repo="$1"
  local since_sha="$2"
  
  local response
  response=$(gh_curl "${GITHUB_API_BASE}/repos/${repo}/compare/${since_sha}...HEAD")
  
  if [[ -z "$response" ]]; then
    echo "0"
    return
  fi
  
  local ahead_by
  ahead_by=$(echo "$response" | grep -o '"ahead_by"[[:space:]]*:[[:space:]]*[0-9]*' | grep -o '[0-9]*$')
  echo "${ahead_by:-0}"
}
