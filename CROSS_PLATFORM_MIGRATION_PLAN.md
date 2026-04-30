# mgr_skills - Cross-Platform Migration Plan

## 1. Background

The current `mgr-skills` implementation is built as a pure Bash CLI. That keeps the initial dependency surface small, but it also makes Windows support impractical and increases maintenance cost as the feature set grows.

This document records the recommended migration direction for making the project cross-platform while keeping installation simple and execution efficient.

## 2. Recommendation

### Recommended target stack

- Language: TypeScript
- Runtime: Node.js 20 LTS
- Package manager: npm or pnpm
- CLI framework: `commander`
- Interactive prompts: `@inquirer/prompts`
- Frontmatter parsing: `gray-matter`
- Terminal colors: `picocolors`
- Hashing: Node built-in `crypto`
- HTTP: Node 20 built-in `fetch`

### Final recommendation

For this project, the best balance of cross-platform support, installation convenience, development efficiency, and runtime performance is:

**TypeScript + Node.js 20 LTS**

## 3. Why the Current Bash Implementation Is Not a Good Cross-Platform Fit

The current codebase depends on Unix-oriented behavior in several places:

- The entrypoint and commands are Bash scripts:
  - `mgr-skills`
  - `commands/cmd_*.sh`
- The implementation depends on Bash-specific syntax and runtime features:
  - `source`
  - arrays
  - `[[ ... ]]`
  - `BASH_SOURCE`
  - process substitution such as `< <(...)`
- Several platform-dependent shell commands are used:
  - `stat -f`
  - `shasum`
  - `grep`, `sed`, `awk`
- JSON and YAML parsing is currently implemented with shell text processing, which is fragile for long-term evolution.

These choices are reasonable for a Bash-first macOS/Linux tool, but they create friction for:

- Windows support
- path handling
- timestamp and file metadata handling
- structured data parsing
- reliable testing
- future feature growth

## 4. Why Node.js Is the Best Fit

### 4.1 Matches the project's actual ecosystem

The current implementation already assumes a Node-friendly environment in practice. For example, `upgrade` already falls back to `npx skills add`, so moving the CLI itself into Node follows an ecosystem the project is already touching.

### 4.2 Strong cross-platform behavior

Node provides consistent built-in APIs for:

- file system access
- path normalization
- home directory lookup
- hashing
- network requests
- child process execution

That removes most of the platform branching now handled indirectly via shell commands.

### 4.3 Better fit for this tool's workload

`mgr-skills` is mainly:

- scanning directories
- reading files
- parsing JSON/frontmatter
- calling GitHub APIs
- formatting terminal output
- asking for upgrade confirmation

This is classic Node CLI work. It does not need the shell to be the primary execution model.

### 4.4 Performance is sufficient

This tool is not CPU-bound. Its runtime cost is dominated by:

- file I/O
- GitHub API latency
- formatting output

Node is more than fast enough for this workload, and usually more predictable than a growing shell codebase.

## 5. Why Not Bash / Python / Go / Deno

### Bash

Pros:

- no extra runtime on macOS/Linux
- small starting point

Cons:

- poor Windows support
- weak structured data handling
- hard to test and refactor safely
- rising maintenance cost as commands grow

Conclusion:

Not recommended as the long-term implementation language.

### Python

Pros:

- great scripting ergonomics
- strong parsing libraries
- readable implementation

Cons:

- Python availability and version consistency are often weaker than Node in frontend/tooling-heavy environments
- packaging and execution UX are more variable across developer machines

Conclusion:

Viable, but not the best match for this repo.

### Go

Pros:

- excellent cross-platform support
- single-binary distribution
- strong performance

Cons:

- higher implementation and iteration cost for a tool like this
- more ceremony for rapid CLI changes

Conclusion:

A strong option if native binary distribution becomes a primary requirement, but still not the best default choice right now.

### Deno / Bun

Pros:

- modern developer experience
- strong CLI ergonomics

Cons:

- lower ubiquity than Node.js
- introduces a less common runtime choice for teammates

Conclusion:

Not necessary when Node already solves the problem well.

## 6. Target Architecture

Recommended project structure after migration:

```text
mgr_skills/
├── src/
│   ├── cli.ts
│   ├── commands/
│   │   ├── list.ts
│   │   ├── check.ts
│   │   ├── upgrade.ts
│   │   ├── analyze.ts
│   │   └── report.ts
│   ├── core/
│   │   ├── constants.ts
│   │   ├── paths.ts
│   │   ├── types.ts
│   │   ├── frontmatter.ts
│   │   ├── hashing.ts
│   │   ├── github-api.ts
│   │   ├── skill-discovery.ts
│   │   └── update-check.ts
│   ├── utils/
│   │   ├── output.ts
│   │   ├── table.ts
│   │   ├── date.ts
│   │   └── json.ts
│   └── platform/
│       └── env.ts
├── dist/
├── bin/
│   └── mgr-skills.js
├── package.json
└── tsconfig.json
```

## 7. Current-to-Target Mapping

| Current Bash file | Target TypeScript module |
|---|---|
| `mgr-skills` | `src/cli.ts` |
| `lib/constants.sh` | `src/core/constants.ts`, `src/core/paths.ts` |
| `lib/json.sh` | removed in favor of native object handling |
| `lib/yaml_frontmatter.sh` | `src/core/frontmatter.ts` |
| `lib/github_api.sh` | `src/core/github-api.ts` |
| `lib/skill_discovery.sh` | `src/core/skill-discovery.ts` |
| `lib/update_check.sh` | `src/core/update-check.ts` |
| `commands/cmd_list.sh` | `src/commands/list.ts` |
| `commands/cmd_check.sh` | `src/commands/check.ts` |
| `commands/cmd_upgrade.sh` | `src/commands/upgrade.ts` |
| `commands/cmd_analyze.sh` | `src/commands/analyze.ts` |
| `commands/cmd_report.sh` | `src/commands/report.ts` |

## 8. Suggested Core Types

```ts
export interface SkillRecord {
  name: string;
  scope: 'github-sourced' | 'plugin' | 'manual' | 'rule';
  source: string;
  sourceType: string;
  path: string;
  description: string;
  sizeBytes: number;
  lineCount: number;
  installedAt?: string;
  updatedAt?: string;
  localHash: string;
  namespacedId: string;
  skillLockSource?: string;
  skillLockPath?: string;
  pluginVersion?: string;
  pluginCommit?: string;
}
```

This should become the stable internal model shared by `list`, `check`, `upgrade`, `analyze`, and `report`.

## 9. Migration Phases

### Phase 0 - Preparation

- add Node.js project metadata
- add `tsconfig.json`
- add package scripts
- keep the current Bash implementation intact

### Phase 1 - Read-only foundation

Build the minimum cross-platform read path first:

- `src/cli.ts`
- `src/core/constants.ts`
- `src/core/paths.ts`
- `src/core/types.ts`
- `src/core/frontmatter.ts`
- `src/core/skill-discovery.ts`
- `src/commands/list.ts`

Expected outcome:

- a working `list` command in TypeScript
- immediate validation of path handling on macOS/Linux/Windows

### Phase 2 - Networked read path

- `src/core/github-api.ts`
- `src/core/update-check.ts`
- `src/commands/check.ts`

Expected outcome:

- `check` no longer depends on `curl + grep/sed`
- GitHub integration becomes structured and easier to test

### Phase 3 - Interactive write path

- `src/commands/upgrade.ts`
- shared child-process wrapper for `git` / `npx`
- interactive confirmation via `@inquirer/prompts`

Expected outcome:

- upgrade behavior stays familiar
- external command execution becomes centralized and testable

### Phase 4 - Analysis and reporting

- `src/commands/analyze.ts`
- `src/commands/report.ts`

Expected outcome:

- the more logic-heavy commands move into a maintainable typed codebase

### Phase 5 - Compatibility cleanup

- keep a thin legacy launcher if needed
- decide whether the Bash implementation should be retained temporarily or removed
- update installation and usage docs

## 10. Cross-Platform Implementation Rules

When migrating code, use the following rules consistently:

1. Paths:
   - use `os.homedir()`
   - use `path.join()`
   - never hardcode Unix path separators

2. File metadata:
   - use `fs.stat()` instead of shell `stat`

3. Hashing:
   - use Node `crypto.createHash('sha256')`
   - do not depend on `shasum`

4. Structured data:
   - use `JSON.parse`
   - use `gray-matter` for frontmatter
   - do not parse JSON/YAML with regular expressions unless there is a narrowly scoped reason

5. External commands:
   - use `child_process.spawn` or a shared wrapper
   - do not scatter shell-dependent command strings across business logic

6. Output:
   - keep human-readable table output
   - keep `--json` as a first-class interface

## 11. Packaging Direction

Recommended initial packaging:

- runtime requirement: Node.js 20+
- build output: compiled JavaScript in `dist/`
- executable entry: `bin` mapping from `package.json`

Suggested baseline `package.json` responsibilities:

- `build`
- `dev`
- `start`

Native single-binary packaging can be reconsidered later if distribution becomes a stronger priority.

## 12. Risks and Tradeoffs

### Risks

- dual-maintaining Bash and TypeScript temporarily adds short-term overhead
- command behavior can drift during migration if the internal model is not stabilized early
- upgrade behavior may expose more edge cases once external command handling is centralized

### Mitigations

- migrate command-by-command
- stabilize `SkillRecord` first
- keep `list` as the first parity milestone
- avoid a full rewrite cutover before read-only commands are proven

## 13. Recommended Execution Strategy

Do not replace everything at once.

The preferred rollout is:

1. scaffold the TypeScript codebase
2. implement `list`
3. implement `check`
4. implement `upgrade`
5. migrate `analyze` and `report`
6. retire Bash only after command parity is acceptable

## 14. Decision Summary

### Decision

Migrate the project from pure Bash to:

**TypeScript + Node.js 20 LTS**

### Reason

This is the best fit for:

- Windows compatibility
- dependency availability
- maintainability
- structured parsing
- future feature growth
- sufficient runtime performance

### Non-goal

The migration is not primarily about chasing raw speed. It is mainly about making the tool reliably cross-platform and easier to evolve.
