import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CLAUDE, OPENCODE, CODEX, AGENTS } from './paths.js';
import { parseFrontmatter } from './frontmatter.js';
import { SkillRecord } from './types.js';
import { toolForPath } from './tooling.js';

const DEFAULT_SKILL_SCAN_IGNORES = new Set([
  'node_modules',
  '.git',
  'docs',
  'dist',
  'coverage',
  'cache',
]);

function computeHash(filePath: string): string {
  const content = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(content).digest('hex');
}

function fileStat(filePath: string): { size: number; mtime: string; lines: number } {
  const stat = fs.statSync(filePath);
  const content = fs.readFileSync(filePath, 'utf-8');
  return {
    size: stat.size,
    mtime: stat.mtime.toISOString(),
    lines: content.split('\n').length,
  };
}

function makeRecord(
  name: string, scope: SkillRecord['scope'], source: string, sourceType: string,
  filePath: string, fmName?: string, fmDesc?: string,
  installedAt?: string, lockSource?: string, lockPath?: string,
  pluginVersion?: string, pluginCommit?: string,
  skillLockFolderHash?: string, pluginMarketplace?: string,
): SkillRecord {
  const { size, mtime, lines } = fileStat(filePath);
  return {
    name: fmName || name,
    tool: toolForPath(filePath),
    scope,
    source,
    sourceType,
    path: filePath,
    description: fmDesc || '',
    sizeBytes: size,
    lineCount: lines,
    installedAt: installedAt || mtime,
    updatedAt: installedAt || mtime,
    localHash: computeHash(filePath),
    namespacedId: `${scope}:${source}:${fmName || name}`,
    skillLockSource: lockSource,
    skillLockPath: lockPath,
    skillLockFolderHash,
    pluginVersion,
    pluginCommit,
    pluginMarketplace,
  };
}

function findSkillFiles(root: string, extraIgnores: string[] = []): string[] {
  if (!fs.existsSync(root)) {
    return [];
  }

  const ignores = new Set([...DEFAULT_SKILL_SCAN_IGNORES, ...extraIgnores]);
  const files: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ignores.has(entry.name)) {
        continue;
      }

      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }

      if (entry.isFile() && entry.name === 'SKILL.md') {
        files.push(fullPath);
      }
    }
  }

  walk(root);
  return files.sort();
}

function parsePluginRegistry(
  filePath: string,
): Map<string, { version: string; commit: string; installedAt: string }> {
  const pluginInfo = new Map<string, { version: string; commit: string; installedAt: string }>();
  if (!fs.existsSync(filePath)) {
    return pluginInfo;
  }

  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    for (const [key, entries] of Object.entries(data.plugins || {}) as [string, Array<Record<string, string>>][]) {
      const pluginName = key.split('@')[0];
      if (entries.length === 0) {
        continue;
      }

      const entry = entries[0];
      pluginInfo.set(pluginName, {
        version: entry.version || 'unknown',
        commit: entry.gitCommitSha || '',
        installedAt: entry.installedAt || entry.lastUpdated || '',
      });
    }
  } catch {
    return pluginInfo;
  }

  return pluginInfo;
}

function discoverPluginSkills(
  root: string,
  registry?: Map<string, { version: string; commit: string; installedAt: string }>,
): SkillRecord[] {
  const skillFiles = findSkillFiles(root, ['.cursor']);
  const records: SkillRecord[] = [];

  for (const skillFile of skillFiles) {
    const relPath = path.relative(root, skillFile);
    const segments = relPath.split(path.sep);
    if (segments.length < 5) {
      continue;
    }

    const [marketplaceName, pluginName, version] = segments;
    const skillDirName = path.basename(path.dirname(skillFile));
    const fm = parseFrontmatter(skillFile);
    const info = registry?.get(pluginName);

    records.push(makeRecord(
      skillDirName,
      'plugin',
      pluginName || 'unknown',
      'plugin',
      skillFile,
      fm.name,
      fm.description,
      info?.installedAt,
      undefined,
      undefined,
      info?.version || version || 'unknown',
      info?.commit,
      undefined,
      marketplaceName || undefined,
    ));
  }

  return records;
}

function discoverNestedSkillDirectory(
  root: string,
  prefix: string,
  sourceType = 'manual',
): SkillRecord[] {
  const records: SkillRecord[] = [];

  for (const skillFile of findSkillFiles(root)) {
    const relativeDir = path.relative(root, path.dirname(skillFile));
    const segments = relativeDir.split(path.sep).filter(Boolean);
    const sourceSuffix = segments[0] === '.system'
      ? `.system/${segments.slice(1).join('/') || path.basename(path.dirname(skillFile))}`
      : segments.join('/');
    const fm = parseFrontmatter(skillFile);
    const fallbackName = path.basename(path.dirname(skillFile));

    records.push(makeRecord(
      fallbackName,
      'manual',
      `${prefix}:${sourceSuffix}`,
      sourceType,
      skillFile,
      fm.name,
      fm.description,
    ));
  }

  return records;
}

// ─── Claude Code ─────────────────────────────────────────────────────────────

function discoverClaudeGitHubSkills(): SkillRecord[] {
  if (!fs.existsSync(AGENTS.skillLock)) return [];
  const lock = JSON.parse(fs.readFileSync(AGENTS.skillLock, 'utf-8'));
  const skills = lock.skills || {};
  const records: SkillRecord[] = [];

  for (const [name, entry] of Object.entries(skills) as [string, Record<string, string>][]) {
    const skillFile = path.join(AGENTS.skills, name, 'SKILL.md');
    if (!fs.existsSync(skillFile)) continue;
    const fm = parseFrontmatter(skillFile);
    records.push(makeRecord(
      name, 'github-sourced', entry.source || '', entry.sourceType || '',
      skillFile, fm.name, fm.description,
      entry.installedAt, entry.source, entry.skillPath,
      undefined, undefined,
      entry.skillFolderHash,
    ));
  }
  return records;
}

function discoverClaudePluginSkills(): SkillRecord[] {
  return discoverPluginSkills(CLAUDE.pluginCache, parsePluginRegistry(CLAUDE.pluginsJson));
}

function discoverClaudeManualSkills(): SkillRecord[] {
  const records: SkillRecord[] = [];
  if (!fs.existsSync(CLAUDE.skills)) {
    return records;
  }

  for (const entry of fs.readdirSync(CLAUDE.skills)) {
    const fullPath = path.join(CLAUDE.skills, entry);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isDirectory()) continue;
    if (fs.lstatSync(fullPath).isSymbolicLink()) continue;

    const skillFile = path.join(fullPath, 'SKILL.md');
    if (fs.existsSync(skillFile)) {
      const fm = parseFrontmatter(skillFile);
      records.push(makeRecord(entry, 'manual', entry, 'manual', skillFile, fm.name, fm.description));
    }
  }

  const learnedDir = path.join(CLAUDE.skills, 'learned');
  if (fs.existsSync(learnedDir)) {
    for (const entry of fs.readdirSync(learnedDir)) {
      if (!entry.endsWith('.md')) continue;
      const fullPath = path.join(learnedDir, entry);
      const name = path.basename(entry, '.md');
      records.push(makeRecord(name, 'manual', 'learned', 'manual', fullPath, name, ''));
    }
  }

  return records;
}

function discoverClaudeRules(): SkillRecord[] {
  if (!fs.existsSync(CLAUDE.rules)) return [];
  const records: SkillRecord[] = [];

  for (const category of fs.readdirSync(CLAUDE.rules)) {
    const catDir = path.join(CLAUDE.rules, category);
    if (!fs.statSync(catDir).isDirectory()) continue;
    for (const file of fs.readdirSync(catDir)) {
      if (!file.endsWith('.md')) continue;
      const fullPath = path.join(catDir, file);
      const name = path.basename(file, '.md');
      records.push(makeRecord(name, 'rule', `rules/${category}`, 'rule', fullPath, name, ''));
    }
  }
  return records;
}

// ─── OpenCode ────────────────────────────────────────────────────────────────

function discoverOpenCodeSkills(): SkillRecord[] {
  return discoverNestedSkillDirectory(OPENCODE.skills, 'opencode');
}

// ─── Codex ───────────────────────────────────────────────────────────────────

function discoverCodexSkills(): SkillRecord[] {
  return discoverNestedSkillDirectory(CODEX.skills, 'codex');
}

function discoverCodexPluginSkills(): SkillRecord[] {
  return discoverPluginSkills(CODEX.pluginCache);
}

// ─── Main ────────────────────────────────────────────────────────────────────

export function discoverAllSkills(): SkillRecord[] {
  return [
    ...discoverClaudeGitHubSkills(),
    ...discoverClaudePluginSkills(),
    ...discoverClaudeManualSkills(),
    ...discoverClaudeRules(),
    ...discoverOpenCodeSkills(),
    ...discoverCodexSkills(),
    ...discoverCodexPluginSkills(),
  ];
}
