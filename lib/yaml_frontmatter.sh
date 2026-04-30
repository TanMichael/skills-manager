#!/usr/bin/env bash
# Pure-bash YAML frontmatter parser for SKILL.md files

# Parse YAML frontmatter from a file
# Returns key-value pairs, one per line: key=value
# Usage: parse_frontmatter /path/to/SKILL.md
parse_frontmatter() {
  local file="$1"
  
  if [[ ! -f "$file" ]]; then
    echo "" >&2
    return 1
  fi
  
  # Check if file starts with ---
  local first_line
  first_line=$(head -1 "$file" | tr -d '\r')
  if [[ "$first_line" != "---" ]]; then
    # No frontmatter, return empty
    return 0
  fi
  
  # Find the closing ---
  local line_num=0
  local in_frontmatter=false
  local closing_line=0
  
  while IFS= read -r line || [[ -n "$line" ]]; do
    line_num=$((line_num + 1))
    line=$(echo "$line" | tr -d '\r')
    
    if (( line_num == 1 )); then
      in_frontmatter=true
      continue
    fi
    
    if [[ "$line" == "---" ]] && $in_frontmatter; then
      closing_line=$line_num
      break
    fi
    
    if (( line_num > 100 )); then
      # Safety: frontmatter shouldn't be more than 100 lines
      return 0
    fi
  done < "$file"
  
  if (( closing_line == 0 )); then
    # Unclosed frontmatter
    return 0
  fi
  
  # Extract frontmatter content (lines 2 to closing_line-1)
  sed -n "2,$((closing_line - 1))p" "$file" | while IFS= read -r line || [[ -n "$line" ]]; do
    line=$(echo "$line" | tr -d '\r')
    
    # Skip empty lines and comments
    [[ -z "$line" ]] && continue
    [[ "$line" == \#* ]] && continue
    
    # Parse key: value pairs
    if [[ "$line" =~ ^([a-zA-Z_][a-zA-Z0-9_-]*)\ *:\ *(.*)$ ]]; then
      local key="${BASH_REMATCH[1]}"
      local value="${BASH_REMATCH[2]}"
      
      # Remove surrounding quotes
      value=$(echo "$value" | sed 's/^"//;s/"$//;s/^'\''//;s/'\''$//')
      
      echo "${key}=${value}"
    fi
  done
}

# Get a specific frontmatter field value
# Usage: get_frontmatter_field /path/to/SKILL.md "name"
get_frontmatter_field() {
  local file="$1"
  local field="$2"
  
  parse_frontmatter "$file" | while IFS='=' read -r key value; do
    if [[ "$key" == "$field" ]]; then
      echo "$value"
      return 0
    fi
  done
}

# Parse frontmatter and emit as JSON object
# Usage: frontmatter_to_json /path/to/SKILL.md
frontmatter_to_json() {
  local file="$1"
  local -a pairs=()
  
  while IFS='=' read -r key value; do
    [[ -z "$key" ]] && continue
    pairs+=("$key" "$value")
  done < <(parse_frontmatter "$file")
  
  if (( ${#pairs[@]} == 0 )); then
    echo "{}"
    return 0
  fi
  
  json_emit "${pairs[@]}"
}

# Get file size in human-readable format
file_size_human() {
  local file="$1"
  local bytes
  bytes=$(wc -c < "$file" 2>/dev/null || echo "0")
  
  if (( bytes > 1024 )); then
    echo "$((bytes / 1024))KB"
  else
    echo "${bytes}B"
  fi
}

# Count lines in a file
file_line_count() {
  local file="$1"
  wc -l < "$file" 2>/dev/null || echo "0"
}

# Estimate token count from file size
# Rule of thumb: ~4 characters per token
estimate_tokens() {
  local file="$1"
  local bytes
  bytes=$(wc -c < "$file" 2>/dev/null || echo "0")
  echo $((bytes / 4))
}

# Compute SHA-256 hash of file content
compute_file_hash() {
  local file="$1"
  shasum -a 256 "$file" 2>/dev/null | awk '{print $1}' || echo ""
}
