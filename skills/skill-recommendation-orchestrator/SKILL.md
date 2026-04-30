---
name: skill-recommendation-orchestrator
description: Recommend, compare, and replace AI agent skills by combining external skill discovery with local analysis from mgr-skills. Use when the user wants help finding popular useful skills, comparing them to installed skills, planning replacements, or applying install/remove/replace actions with clear reasoning.
---

# Skill Recommendation Orchestrator

Use this skill when the user wants an end-to-end recommendation flow for skills across Claude Code, OpenCode, or Codex.

## What This Skill Does

This skill is the orchestration layer above two narrower built-in skills:
- `skill-catalog-researcher` for external candidate discovery
- `skill-replacement-advisor` for local comparison and replacement planning

It turns `mgr-skills` into a decision-and-action workflow:
- gather external candidates
- inspect currently installed skills
- compare external candidates against local state
- propose additions, replacements, or removals with reasons
- execute `install`, `remove`, or `replace` only after confirmation

## Workflow

1. Use `skill-catalog-researcher` responsibilities to gather candidate skills:
   - high-signal sources
   - popularity and freshness signals
   - target tool compatibility

2. Use `skill-replacement-advisor` responsibilities to inspect local state with JSON output:
   - `mgr-skills list --json`
   - `mgr-skills analyze --json`
   - `mgr-skills report --json`
   - add `--tool <claude|opencode|codex>` when the user is focused on one tool

3. Produce a recommendation set with plain reasons:
   - keep
   - add
   - replace
   - avoid

4. Before any change, generate a machine-readable action plan:
   - install: `mgr-skills install <package-ref> --json --dry-run`
   - remove: `mgr-skills remove <skill-name> --json --dry-run`
   - replace: `mgr-skills replace <current-skill> <package-ref> --json --dry-run`

5. Only after user confirmation, apply the selected action:
   - install: `mgr-skills install <package-ref>`
   - remove: `mgr-skills remove <skill-name>`
   - replace: `mgr-skills replace <current-skill> <package-ref> --apply`

6. After changes, re-run:
   - `mgr-skills analyze`
   - `mgr-skills report`

## Recommendation Heuristics

- Prefer skills that clearly support the user's active tool: Claude Code, OpenCode, or Codex
- Prefer skills with focused scope over giant grab-bag repositories when the overlap is high
- Prefer fresh and maintained repositories over archived ones
- Treat stars as one signal, not the only signal
- Avoid replacing a working installed skill unless the candidate is clearly better in freshness, coverage, or tool fit
- Flag likely duplicates when names or responsibilities overlap

## Output Shape

When giving recommendations, structure the answer around:
- installed skills worth keeping
- candidate skills worth adding
- installed skills worth replacing
- reasons and tradeoffs
- exact dry-run commands for the proposed actions

## Notes

- `mgr-skills upgrade` is narrower than install/remove/replace and is strongest for GitHub-sourced skills
- `mgr-skills replace` is the safest default planning tool because it produces a dry-run style plan unless `--apply` is explicitly requested
- Prefer JSON output from `mgr-skills` when using its results for further reasoning
- If the user only needs external candidate discovery, use `skill-catalog-researcher` instead
- If the user only needs local keep/remove/replace analysis, use `skill-replacement-advisor` instead
