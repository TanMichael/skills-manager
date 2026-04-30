# Skills Manager (`mgr-skills`)

`mgr-skills` is a toolkit for managing AI agent skills installed on your computer.

It helps you inventory, analyze, update, install, remove, and replace skills used by Claude Code, OpenCode, and Codex. You can use it in two ways:

- directly from the command line
- through agent skills provided by this repository, so a model can inspect your setup and propose actions

## Why This Exists

As AI coding assistants gained skill ecosystems, users started installing skills from GitHub repositories, plugin marketplaces, and local folders. Over time it becomes hard to answer simple operational questions:

- What skills do I actually have installed?
- Which tool can see each skill?
- Are any skills duplicated or stale?
- Are some skills wasting context?
- Which skills can be updated?
- What should an agent install, remove, or replace?

`mgr-skills` provides a read-first, confirmation-first toolkit for those questions.

## What You Can Do

| Goal | Command or skill |
|------|------------------|
| See what skills are installed | `mgr-skills list` |
| Check skill health and context impact | `mgr-skills report` |
| Find conflicts, overlap, stale skills, and large skills | `mgr-skills analyze` |
| Check available updates without reinstalling | `mgr-skills check` |
| Upgrade GitHub-sourced skills with confirmation | `mgr-skills upgrade` |
| Install, remove, or replace skills safely | `mgr-skills install/remove/replace` |
| Let an agent recommend popular skills | `skills/skill-catalog-researcher` |
| Let an agent compare candidates against installed skills | `skills/skill-replacement-advisor` |
| Let an agent run an end-to-end recommendation flow | `skills/skill-recommendation-orchestrator` |

## Quick Start

```bash
npm install
npm run build
node bin/mgr-skills.js list
```

For local command-style usage, link the package:

```bash
npm link
mgr-skills list
```

Compatibility alias:

```bash
skl-mgr list
```

During development you can run TypeScript directly:

```bash
npm run dev -- list
```

## Common Tasks

### Inventory Installed Skills

```bash
mgr-skills list
mgr-skills list --tool codex
mgr-skills list --group-by-tool
mgr-skills list --json
```

### Analyze Health And Conflicts

```bash
mgr-skills analyze
mgr-skills analyze --tool claude
mgr-skills analyze --json
mgr-skills report
mgr-skills report --tool codex
```

`analyze` focuses on collisions, overlap, stale skills, and large skills. `report` gives a broader health view including context pressure and recommendations.

### Check And Upgrade

```bash
mgr-skills check
mgr-skills check --tool claude
mgr-skills check --json
mgr-skills upgrade
mgr-skills upgrade --tool claude
mgr-skills upgrade find-skills
```

`check` is read-only. `upgrade` asks for confirmation and currently works best for GitHub-sourced skills tracked in `~/.agents/.skill-lock.json`.

### Install, Remove, Replace

```bash
mgr-skills install vercel-labs/skills
mgr-skills install vercel-labs/skills --skill find-skills
mgr-skills remove find-skills --dry-run
mgr-skills replace find-skills openai/skills --dry-run
mgr-skills replace find-skills openai/skills --apply
```

For agent orchestration, prefer JSON plus dry-run:

```bash
mgr-skills install vercel-labs/skills --json --dry-run
mgr-skills remove find-skills --json --dry-run
mgr-skills replace find-skills openai/skills --json --dry-run
```

`install` wraps `npx skills add`. `remove` wraps `npx skills remove`. `replace` creates a two-step plan and only applies changes when `--apply` is used.

## Use With An Agent

This repository includes installable skills that let Codex, Claude Code, OpenCode, or another compatible agent use `mgr-skills` as a tool.

### Root Skill

Install the root skill when you want an agent to call the main `mgr-skills` commands:

```bash
mkdir -p ~/.codex/skills/mgr-skills
cp SKILL.md ~/.codex/skills/mgr-skills/SKILL.md
```

Claude Code:

```bash
mkdir -p ~/.claude/skills/mgr-skills
cp SKILL.md ~/.claude/skills/mgr-skills/SKILL.md
```

OpenCode:

```bash
mkdir -p ~/.config/opencode/skills/mgr-skills
cp SKILL.md ~/.config/opencode/skills/mgr-skills/SKILL.md
```

### Built-in Workflow Skills

Built-in skills live in [`skills/`](./skills). Install the full directory for the workflow you want:

```bash
# Codex
cp -R skills/skill-recommendation-orchestrator ~/.codex/skills/

# Claude Code
cp -R skills/skill-recommendation-orchestrator ~/.claude/skills/

# OpenCode
cp -R skills/skill-recommendation-orchestrator ~/.config/opencode/skills/
```

Available built-in skills:

| Skill | Use when |
|-------|----------|
| `skill-catalog-researcher` | You want an agent to research popular or relevant external skill candidates |
| `skill-replacement-advisor` | You want an agent to compare candidates against installed skills and propose keep/remove/replace decisions |
| `skill-recommendation-orchestrator` | You want an end-to-end recommendation flow, including dry-run install/remove/replace plans |

## Supported Tools And Scan Paths

| Tool | Skills | Plugins | Notes |
|------|--------|---------|-------|
| Claude Code | `~/.claude/skills/` | `~/.claude/plugins/cache/` | Also scans `~/.claude/rules/` and GitHub-sourced skills from `~/.agents/.skill-lock.json` |
| OpenCode | `~/.config/opencode/skills/` | Not yet first-class | Current support focuses on installed skill discovery |
| Codex | `~/.codex/skills/` | `~/.codex/plugins/cache/` | Includes `.system` skills and plugin-cache skills |

## Capability Notes

- GitHub-sourced skills are checked by comparing the tracked local skill folder hash with the upstream GitHub tree.
- Claude plugin skills are checked when marketplace metadata exposes a GitHub repo.
- Codex plugin checks read `~/.codex/config.toml` and fall back to `.codex-plugin/plugin.json` repository metadata when available.
- When a plugin repository path is known, plugin checks compare that subtree instead of only comparing repository HEAD.
- Manual, rule, and local skills are included in inventory and analysis, but are not automatically upgradeable.
- Network-restricted environments may show `check-failed` for remote GitHub checks.

## Command Reference

```bash
mgr-skills install [options] <packageRef>
mgr-skills remove [options] <skillName>
mgr-skills replace [options] <currentSkill> <packageRef>
mgr-skills list [options] [scope]
mgr-skills check [options]
mgr-skills upgrade [options] [skill]
mgr-skills analyze [options]
mgr-skills report [options]
```

Useful options:

| Option | Applies to | Purpose |
|--------|------------|---------|
| `--tool <claude|opencode|codex>` | most commands | Filter or hint the target tool |
| `--json` | most commands | Machine-readable output for agents |
| `--dry-run` | install/remove/replace | Show planned action without changing anything |
| `--apply` | replace | Apply a replacement after confirmation |
| `--skill <name>` | install/replace | Pick a specific skill from a package |
| `--group-by-tool` | list | Group output by Claude Code, OpenCode, and Codex |

## Requirements

- Node.js 20+ LTS
- npm
- Optional: `MGR_SKILLS_GITHUB_TOKEN` or `GITHUB_TOKEN` for higher GitHub API limits

## GitHub Token Setup

Remote update checks use the GitHub API. Without a token, anonymous requests have a lower rate limit. If you check many skills or plugin repositories, set `MGR_SKILLS_GITHUB_TOKEN` or `GITHUB_TOKEN`.

For public skill repositories, a token with public repository read access is enough. For private repositories, grant read access to those repositories.

Persistent setup on zsh/macOS:

```bash
echo 'export MGR_SKILLS_GITHUB_TOKEN=ghp_your_token_here' >> ~/.zshrc
source ~/.zshrc
```

Persistent setup on bash:

```bash
echo 'export MGR_SKILLS_GITHUB_TOKEN=ghp_your_token_here' >> ~/.bashrc
source ~/.bashrc
```

Persistent setup on Windows PowerShell:

```powershell
[Environment]::SetEnvironmentVariable("MGR_SKILLS_GITHUB_TOKEN", "ghp_your_token_here", "User")
```

Do not commit real tokens to this repository. `.env` is for local experiments only and is ignored by git.

## Project Layout

```text
mgr_skills/
├── bin/                        # CLI entry points
├── src/                        # TypeScript source
│   ├── cli.ts                  # commander CLI setup
│   ├── commands/               # command implementations
│   ├── core/                   # discovery, update checks, shared types
│   └── utils/                  # output helpers
├── skills/                     # installable agent-facing skills
├── SKILL.md                    # root agent skill for this toolkit
├── README.md
├── README-zh.md
├── package.json
└── tsconfig.json
```
