---
name: mgr-skills
description: "Manage, analyze, and optimize AI agent skills across Claude Code, OpenCode, and Codex. Provides list, check, upgrade, analyze, and report commands for all skill scopes. Use when user asks about installed skills, wants to check for updates, needs conflict analysis, or requests performance impact assessment."
---

# Skills Manager (`mgr-skills`)

## When to Use

- User asks "what skills do I have installed?" → `mgr-skills list`
- User wants to check for skill updates → `mgr-skills check`
- User asks about skill conflicts or performance impact → `mgr-skills report`
- User wants to clean up unused skills → `mgr-skills analyze`
- User wants to upgrade skills → `mgr-skills upgrade`
- User wants to install / remove / replace skills → `mgr-skills install|remove|replace`
- Proactive: after installing new skills, run `mgr-skills analyze`

## Supported Tools

| Tool | Skill Directory | Plugin Directory | Lock File |
|------|----------------|------------------|-----------|
| **Claude Code** | `~/.claude/skills/` | `~/.claude/plugins/cache/` | `~/.agents/.skill-lock.json` |
| **OpenCode** | `~/.config/opencode/skills/` | — | — |
| **Codex** | `~/.codex/skills/` | `~/.codex/plugins/cache/` | `~/.agents/.skill-lock.json` (shared for GitHub-sourced skills) |

Skills Manager automatically scans all three tools and presents a unified view, including Codex `.system` skills and plugin-cache skills.

## Repository Note

This repository also contains built-in installable sub-skills under `skills/`. If the user's request is more workflow-oriented than tool-oriented, check whether a built-in sub-skill is a better fit than using only the root `mgr-skills` skill.

## Commands

### List all installed skills
```bash
mgr-skills list
mgr-skills list --tool codex
mgr-skills list --group-by-tool
```
Shows skills grouped by scope (GitHub-sourced, Plugin, Manual, Rules) with name, source, size, line count, and install date.

### Check for updates (read-only, no reinstall)
```bash
mgr-skills check
mgr-skills check --tool claude
```
Compares installed skills against their source repositories. GitHub-sourced skills get upstream tree comparison, Claude plugin skills use marketplace GitHub metadata when available, and Codex plugin skills read marketplace info from `~/.codex/config.toml` with fallback to each plugin's `.codex-plugin/plugin.json` repository metadata when available. When the plugin's repository path is known, update checks compare that subtree instead of only comparing the whole repository HEAD.

### Upgrade skills interactively
```bash
mgr-skills upgrade
mgr-skills upgrade --tool claude
mgr-skills upgrade <skill-name>
```
Checks for updates, lists upgradeable GitHub-sourced skills, and prompts for confirmation before upgrading via git pull or npx skills reinstall.

### Install / remove / replace skills
```bash
mgr-skills install <package-ref> [--skill <skill-name>] [--json] [--dry-run]
mgr-skills remove <skill-name> [--json] [--dry-run]
mgr-skills replace <current-skill> <package-ref> [--skill <skill-name>] [--json] [--dry-run|--apply]
```
These commands provide machine-readable action planning for higher-level agent orchestration. `replace` defaults to a dry-run style plan unless `--apply` is explicitly requested.

### Analyze conflicts and health issues
```bash
mgr-skills analyze
```
Detects:
- Name collisions (same skill name from different sources)
- Stale skills (not updated >60 days)
- Content overlap (>30% keyword similarity between skills)
- Large skills (>15KB that consume excessive context)

### Full performance report
```bash
mgr-skills report
```
Provides:
- Skill distribution by scope
- Context pressure (token usage % of model window)
- Top 5 largest skills
- Health score (0-100)
- Prioritized recommendations

### Machine-readable JSON output (all commands)
```bash
mgr-skills list --json
mgr-skills check --json
mgr-skills analyze --json
mgr-skills report --json
```

### Filter by tool
```bash
mgr-skills list --tool codex
mgr-skills check --tool claude
mgr-skills analyze --tool codex
mgr-skills report --tool opencode
mgr-skills upgrade --tool claude
```

## Proactive Usage

1. After any skill install/uninstall → run `mgr-skills analyze` to check for conflicts
2. Weekly → run `mgr-skills check` and offer to upgrade if updates available
3. If user mentions slow performance → run `mgr-skills report` and share context pressure metrics
4. If user has >20 skills → suggest disabling unused ones based on report recommendations
5. Before installing a new skill → run `mgr-skills list` to check for potential conflicts

## Output Interpretation

### Health Score
- **90-100**: Excellent - all skills current, no conflicts, low context pressure
- **70-89**: Good - minor issues, some updates available
- **50-69**: Fair - conflicts detected or many outdated skills
- **0-49**: Poor - significant conflicts, many stale skills, high context pressure

### Context Pressure
- **<10%**: No impact on conversation
- **10-25%**: Moderate - consider disabling unused skills
- **>25%**: High - recommend immediate cleanup
- **>50%**: Critical - severely impacts available context for conversation

### Recommendations Priority
- **HIGH**: Immediate action needed (too many skills, critical context pressure)
- **MEDIUM**: Should address soon (framework skills in wrong scope, moderate overlap)
- **LOW**: Optional improvements (merge overlapping skills, minor cleanup)
