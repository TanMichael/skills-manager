# Built-in Skills

This directory contains installable skills that are maintained inside the `mgr-skills` repository.

Each subdirectory is a self-contained skill:

```text
skills/
  <skill-name>/
    SKILL.md
    agents/
      openai.yaml
```

These skills are intended for tools such as Codex, Claude Code, and OpenCode.

## Current Skills

- `skill-catalog-researcher`
  - researches external skill candidates, sources, popularity, freshness, and tool fit

- `skill-replacement-advisor`
  - analyzes installed skills with `mgr-skills` and proposes keep/remove/replace decisions

- `skill-recommendation-orchestrator`
  - orchestrates the two narrower skills above
  - uses `mgr-skills` JSON and dry-run commands to turn recommendations into safe action plans

## Adding New Built-in Skills

1. Create a new subdirectory under `skills/`
2. Add a required `SKILL.md`
3. Add `agents/openai.yaml`
4. Keep the skill focused on a clear workflow
5. Prefer using `mgr-skills --json` outputs when the skill needs structured local state

Do not add extra README-style files inside each skill unless the skill genuinely needs bundled references or scripts.
