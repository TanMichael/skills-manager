---
name: skill-catalog-researcher
description: Research popular and relevant AI agent skills from external sources. Use when the user wants a curated shortlist of promising skill candidates, wants source repositories organized, or needs popularity, freshness, and tool-fit signals before deciding what to install.
---

# Skill Catalog Researcher

Use this skill for external skill discovery and candidate curation.

## Responsibilities

- search for promising skills from external repositories or curated catalogs
- organize candidates by source, stars, freshness, and tool compatibility
- filter out stale, archived, low-signal, or obviously irrelevant options
- return a shortlist that can later be compared against local installed skills

## Workflow

1. Research external skill sources:
   - official or widely used skill repositories
   - curated skill indexes
   - tool-specific collections for Claude Code, OpenCode, or Codex

2. For each candidate, collect:
   - repository or package reference
   - rough popularity signal
   - maintenance freshness
   - target tool compatibility
   - focus area or problem it solves

3. Return a shortlist with:
   - high-confidence candidates
   - maybe candidates
   - avoid candidates

## Heuristics

- Prefer fresh and maintained repositories
- Prefer clear compatibility with the user's tool
- Prefer focused skills over giant mixed collections when a specific use case is known
- Treat stars as one signal, not the whole decision
- Flag archived repositories explicitly

## Output Shape

When reporting results, organize them as:
- top candidates
- notable sources
- caveats
- exact package or repository references that can later be fed to `mgr-skills install`

## Notes

- This skill does not decide replacements by itself
- This skill does not execute installs
- Use `skill-replacement-advisor` when the user wants candidate-vs-installed comparison
