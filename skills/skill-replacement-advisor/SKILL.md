---
name: skill-replacement-advisor
description: Analyze installed AI agent skills and recommend what to keep, remove, or replace by using mgr-skills local inspection and dry-run action plans. Use when the user wants to compare candidates against current skills, reduce overlap, or plan safe replacements with reasons.
---

# Skill Replacement Advisor

Use this skill for local installed-skill analysis and replacement planning.

## Responsibilities

- inspect installed skills with `mgr-skills`
- identify overlap, stale GitHub-sourced skills, and likely low-value skills
- compare installed skills against user-provided or previously researched candidates
- recommend keep / remove / replace decisions
- generate safe dry-run action plans before any change

## Workflow

1. Read local state:
   - `mgr-skills list --json`
   - `mgr-skills analyze --json`
   - `mgr-skills report --json`
   - use `--tool <claude|opencode|codex>` when appropriate

2. Compare installed skills against candidate skills:
   - overlap in purpose
   - freshness and maintenance
   - target-tool fit
   - size and context pressure

3. Produce decisions:
   - keep
   - remove
   - replace
   - defer

4. Generate machine-readable dry-run commands:
   - `mgr-skills remove <skill-name> --json --dry-run`
   - `mgr-skills replace <current-skill> <package-ref> --json --dry-run`
   - `mgr-skills install <package-ref> --json --dry-run`

## Heuristics

- Avoid replacing a skill unless the replacement is meaningfully better
- Prefer narrow, relevant, maintained skills over stale or overlapping ones
- Factor in context pressure for very large or duplicated skills
- Prefer explicit dry-run plans before suggesting execution

## Output Shape

When giving advice, organize the answer around:
- installed skills worth keeping
- installed skills worth removing
- installed skills worth replacing
- exact dry-run commands for each proposed change

## Notes

- This skill expects either user-provided candidates or candidates from `skill-catalog-researcher`
- This skill should not apply changes without confirmation
