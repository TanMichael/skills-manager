#!/usr/bin/env bash
# Pure-bash JSON utilities (no jq dependency)
# Handles the simple JSON structures in Claude Code config files

# Extract a string value by key from a JSON object
# Usage: json_get_string '{"name":"test"}' "name" → test
json_get_string() {
  local json="$1"
  local key="$2"
  echo "$json" | grep -o "\"${key}\"[[:space:]]*:[[:space:]]*\"[^\"]*\"" | sed "s/\"${key}\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\"/\1/" | head -1
}

# Extract a number value by key from a JSON object
# Usage: json_get_number '{"count":42}' "count" → 42
json_get_number() {
  local json="$1"
  local key="$2"
  echo "$json" | grep -o "\"${key}\"[[:space:]]*:[[:space:]]*[0-9.]*" | sed "s/\"${key}\"[[:space:]]*:[[:space:]]*//" | head -1
}

# Extract a boolean value by key
# Usage: json_get_bool '{"enabled":true}' "enabled" → true
json_get_bool() {
  local json="$1"
  local key="$2"
  echo "$json" | grep -o "\"${key}\"[[:space:]]*:[[:space:]]*[a-z]*" | sed "s/\"${key}\"[[:space:]]*:[[:space:]]*//" | head -1
}

# Read a JSON file and extract a top-level string value
# Usage: json_file_get_string "/path/to/file.json" "name"
json_file_get_string() {
  local file="$1"
  local key="$2"
  [[ -f "$file" ]] || return 1
  json_get_string "$(cat "$file")" "$key"
}

# Extract a nested value using dot-notation path
# Usage: json_get_nested '{"plugins":{"code-review":{"version":"1.0"}}}' "plugins.code-review.version"
json_get_nested() {
  local json="$1"
  local path="$2"
  local result="$json"
  
  IFS='.' read -ra keys <<< "$path"
  for key in "${keys[@]}"; do
    # Try string first, then fall back to getting the object for further nesting
    local value
    value=$(json_get_string "$result" "$key")
    if [[ -z "$value" ]]; then
      value=$(json_get_number "$result" "$key")
    fi
    if [[ -z "$value" ]]; then
      value=$(json_get_bool "$result" "$key")
    fi
    if [[ -n "$value" ]]; then
      echo "$value"
      return 0
    fi
    # Get the sub-object for further nesting
    result=$(json_get_object "$result" "$key")
    if [[ -z "$result" ]]; then
      return 1
    fi
  done
}

# Extract a JSON object value by key (returns the raw object string)
# Usage: json_get_object '{"user":{"name":"test"}}' "user"
json_get_object() {
  local json="$1"
  local key="$2"
  
  # Find the key and extract the object/array value after it
  local after_key
  after_key=$(echo "$json" | sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*//p")
  
  if [[ "$after_key" == "{"* ]]; then
    # Extract balanced braces
    echo "$after_key" | awk '{
      depth=0; 
      for(i=1;i<=length($0);i++) {
        c=substr($0,i,1);
        if(c=="{") depth++;
        if(c=="}") depth--;
        printf "%s",c;
        if(depth==0) {print ""; exit}
      }
    }'
  elif [[ "$after_key" == "["* ]]; then
    # Extract balanced brackets
    echo "$after_key" | awk '{
      depth=0; 
      for(i=1;i<=length($0);i++) {
        c=substr($0,i,1);
        if(c=="[") depth++;
        if(c=="]") depth--;
        printf "%s",c;
        if(depth==0) {print ""; exit}
      }
    }'
  fi
}

# Emit a simple JSON object from key-value pairs
# Usage: json_emit "name" "test" "version" "1.0"
json_emit() {
  local -a args=("$@")
  local count=${#args[@]}
  if (( count % 2 != 0 )); then
    echo "Error: json_emit requires even number of arguments" >&2
    return 1
  fi
  
  echo -n "{"
  local i=0
  while (( i < count )); do
    local key="${args[$i]}"
    local value="${args[$((i+1))]}"
    if (( i > 0 )); then
      echo -n ","
    fi
    # Detect if value is numeric or boolean
    if [[ "$value" =~ ^[0-9]+\.?[0-9]*$ ]] || [[ "$value" == "true" ]] || [[ "$value" == "false" ]] || [[ "$value" == "null" ]]; then
      echo -n "\"${key}\":${value}"
    else
      echo -n "\"${key}\":\"${value}\""
    fi
    i=$((i+2))
  done
  echo -n "}"
}

# Emit a formatted JSON object (pretty-printed)
json_emit_pretty() {
  local -a args=("$@")
  local count=${#args[@]}
  if (( count % 2 != 0 )); then
    echo "Error: json_emit_pretty requires even number of arguments" >&2
    return 1
  fi
  
  echo "{"
  local i=0
  while (( i < count )); do
    local key="${args[$i]}"
    local value="${args[$((i+1))]}"
    local comma=","
    if (( i == count - 2 )); then
      comma=""
    fi
    if [[ "$value" =~ ^[0-9]+\.?[0-9]*$ ]] || [[ "$value" == "true" ]] || [[ "$value" == "false" ]] || [[ "$value" == "null" ]]; then
      echo "  \"${key}\": ${value}${comma}"
    else
      echo "  \"${key}\": \"${value}\"${comma}"
    fi
    i=$((i+2))
  done
  echo "}"
}

# Iterate over items in a JSON array (simple flat items or objects)
# Usage: json_array_each '[{"a":1},{"a":2}]' → prints each element on a separate line
json_array_each() {
  local json_array="$1"
  # Remove outer brackets
  local inner
  inner=$(echo "$json_array" | sed 's/^\[//;s/\]$//' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  
  if [[ -z "$inner" ]]; then
    return 0
  fi
  
  # Split by top-level commas (respecting nested braces/brackets)
  echo "$inner" | awk '{
    depth=0
    current=""
    for(i=1;i<=length($0);i++) {
      c=substr($0,i,1)
      if(c=="{" || c=="[") depth++
      if(c=="}" || c=="]") depth--
      if(c=="," && depth==0) {
        gsub(/^[[:space:]]+|[[:space:]]+$/,"",current)
        if(current != "") print current
        current=""
      } else {
        current=current c
      }
    }
    gsub(/^[[:space:]]+|[[:space:]]+$/,"",current)
    if(current != "") print current
  }'
}

# Check if a JSON string contains a specific key
json_has_key() {
  local json="$1"
  local key="$2"
  echo "$json" | grep -q "\"${key}\"[[:space:]]*:"
}
