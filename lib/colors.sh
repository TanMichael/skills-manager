#!/usr/bin/env bash
# ANSI color helpers and table formatting

# Color definitions
COLOR_RESET='\033[0m'
COLOR_BOLD='\033[1m'
COLOR_DIM='\033[2m'
COLOR_UNDERLINE='\033[4m'

COLOR_RED='\033[0;31m'
COLOR_GREEN='\033[0;32m'
COLOR_YELLOW='\033[0;33m'
COLOR_BLUE='\033[0;34m'
COLOR_MAGENTA='\033[0;35m'
COLOR_CYAN='\033[0;36m'

COLOR_BRIGHT_RED='\033[1;31m'
COLOR_BRIGHT_GREEN='\033[1;32m'
COLOR_BRIGHT_YELLOW='\033[1;33m'

# Check if stdout is a terminal
_use_colors=true
if [[ ! -t 1 ]] || [[ "${NO_COLOR:-}" != "" ]]; then
  _use_colors=false
fi

# Colorize helper
colorize() {
  local color="$1"
  local text="$2"
  if $_use_colors; then
    printf "${color}%s${COLOR_RESET}" "$text"
  else
    printf "%s" "$text"
  fi
}

# Status indicators
status_ok() { colorize "$COLOR_BRIGHT_GREEN" "✅"; }
status_warn() { colorize "$COLOR_BRIGHT_YELLOW" "⚠️ "; }
status_error() { colorize "$COLOR_BRIGHT_RED" "❌"; }
status_update() { colorize "$COLOR_CYAN" "🔄"; }
status_info() { colorize "$COLOR_BLUE" "ℹ️ "; }

# Colored status messages
msg_ok() { echo "$(colorize "$COLOR_BRIGHT_GREEN" "✅") $*"; }
msg_warn() { echo "$(colorize "$COLOR_BRIGHT_YELLOW" "⚠️") $*" >&2; }
msg_error() { echo "$(colorize "$COLOR_BRIGHT_RED" "❌") $*" >&2; }
msg_info() { echo "$(colorize "$COLOR_BLUE" "ℹ️") $*"; }

# Header printing
print_header() {
  local title="$1"
  local width="${2:-80}"
  echo ""
  if $_use_colors; then
    printf "${COLOR_BOLD}${COLOR_CYAN}├── %s ──────────────────────────────────────────────${COLOR_RESET}\n" "$title"
  else
    printf "── %s %s\n" "$title" "$(printf '─%.0s' $(seq 1 $((width - 4 - ${#title}))))"
  fi
}

# Table printing helpers
print_table_header() {
  local -a cols=("$@")
  local -a widths=()
  for col in "${cols[@]}"; do
    widths+=(${#col})
  done
  TABLE_COLS=("${cols[@]}")
  TABLE_WIDTHS=("${widths[@]}")
  TABLE_HEADER_PRINTED=true

  local row=""
  for i in "${!cols[@]}"; do
    if $_use_colors; then
      row+="${COLOR_BOLD}$(printf "%-${TABLE_WIDTHS[$i]}s" "${cols[$i]}")${COLOR_RESET}  "
    else
      row+="$(printf "%-${TABLE_WIDTHS[$i]}s" "${cols[$i]}")  "
    fi
  done
  echo "$row"

  # Print separator
  local sep=""
  for w in "${widths[@]}"; do
    sep+="$(printf '%*s' "$w" '' | tr ' ' '─')  "
  done
  if $_use_colors; then
    echo "${COLOR_DIM}${sep}${COLOR_RESET}"
  else
    echo "$sep"
  fi
}

print_table_row() {
  local -a cols=("$@")
  local row=""
  for i in "${!cols[@]}"; do
    row+="$(printf "%-${TABLE_WIDTHS[$i]}s" "${cols[$i]}")  "
  done
  echo "$row"
}
