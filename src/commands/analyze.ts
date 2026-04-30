import fs from 'node:fs';
import { colors, statusIcon, ICONS } from '../utils/output.js';
import { STALE_DAYS_THRESHOLD } from '../core/constants.js';
import { discoverAllSkills } from '../core/skill-discovery.js';
import { SkillRecord } from '../core/types.js';
import { isToolName } from '../core/tooling.js';

interface StaleSkill {
  name: string;
  source: string;
  scope: string;
  ageDays: number;
  installedAt?: string;
}

interface LargeSkill {
  name: string;
  sizeBytes: number;
}

const STOP_WORDS = new Set([
  'the', 'this', 'that', 'with', 'from', 'have', 'been', 'will', 'when', 'where',
  'what', 'they', 'their', 'there', 'which', 'would', 'should', 'could', 'about',
  'these', 'those', 'using', 'used', 'skill', 'agent',
]);

function getNameCollisions(skills: SkillRecord[]) {
  const nameMap = new Map<string, Array<{ namespacedId: string; scope: string }>>();

  for (const skill of skills) {
    const entries = nameMap.get(skill.name) || [];
    entries.push({ namespacedId: skill.namespacedId, scope: skill.scope });
    nameMap.set(skill.name, entries);
  }

  return [...nameMap.entries()]
    .filter(([, entries]) => entries.length > 1)
    .map(([skillName, instances]) => ({ skillName, instances }));
}

function getStaleSkills(skills: SkillRecord[]): StaleSkill[] {
  const now = Date.now();
  const staleThresholdMs = STALE_DAYS_THRESHOLD * 86_400_000;

  return skills
    .filter((skill) => skill.scope === 'github-sourced' && skill.installedAt)
    .map((skill) => {
      const ageDays = Math.floor((now - new Date(skill.installedAt as string).getTime()) / 86_400_000);
      return {
        name: skill.name,
        source: skill.source,
        scope: skill.scope,
        ageDays,
        installedAt: skill.installedAt,
      };
    })
    .filter((skill) => skill.ageDays * 86_400_000 > staleThresholdMs);
}

function extractKeywords(filePath: string): Set<string> {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const whenSection = content.match(/^## When to[\s\S]*?(?=^## )/m);
    if (!whenSection) {
      return new Set();
    }

    return new Set(
      whenSection[0]
        .toLowerCase()
        .match(/\b[a-z]{4,}\b/g)
        ?.filter((word) => !STOP_WORDS.has(word)) || []
    );
  } catch {
    return new Set();
  }
}

function keywordSimilarity(fileA: string, fileB: string): number {
  const keywordsA = extractKeywords(fileA);
  const keywordsB = extractKeywords(fileB);
  if (keywordsA.size === 0 || keywordsB.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const keyword of keywordsA) {
    if (keywordsB.has(keyword)) {
      intersection++;
    }
  }

  const union = new Set([...keywordsA, ...keywordsB]).size;
  return union === 0 ? 0 : Math.round((intersection * 100) / union);
}

function getContentOverlaps(skills: SkillRecord[]) {
  const pluginSkills = skills.filter((skill) => skill.scope === 'plugin');
  const overlaps: Array<{ skillA: string; skillB: string; similarityPct: number; sharedKeywords: string[] }> = [];

  for (let i = 0; i < pluginSkills.length; i++) {
    for (let j = i + 1; j < pluginSkills.length; j++) {
      const a = pluginSkills[i];
      const b = pluginSkills[j];
      if (a.name === b.name) {
        continue;
      }

      const similarityPct = keywordSimilarity(a.path, b.path);
      if (similarityPct <= 30) {
        continue;
      }

      const sharedKeywords = [...extractKeywords(a.path)].filter((keyword) => extractKeywords(b.path).has(keyword)).slice(0, 10);
      overlaps.push({
        skillA: a.name,
        skillB: b.name,
        similarityPct,
        sharedKeywords,
      });
    }
  }

  return overlaps;
}

function getLargeSkills(skills: SkillRecord[]): LargeSkill[] {
  const threshold = 15_000;
  return skills
    .filter((skill) => skill.sizeBytes > threshold)
    .map((skill) => ({ name: skill.name, sizeBytes: skill.sizeBytes }));
}

function buildAnalysis(skills: SkillRecord[]) {
  return {
    collisions: getNameCollisions(skills),
    stale: getStaleSkills(skills),
    overlaps: getContentOverlaps(skills),
    large: getLargeSkills(skills),
  };
}

export function runAnalyzeCommand(json: boolean, toolFilter?: string) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const allSkills = discoverAllSkills();
  const skills = normalizedToolFilter
    ? allSkills.filter((skill) => skill.tool === normalizedToolFilter)
    : allSkills;
  const analysis = buildAnalysis(skills);

  if (json) {
    console.log(JSON.stringify({
      toolFilter: normalizedToolFilter || null,
      ...analysis,
    }, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold('Skill Analysis'));

  if (analysis.collisions.length > 0) {
    console.log('');
    console.log(colors.yellow('NAME COLLISIONS:'));
    for (const collision of analysis.collisions) {
      console.log(`  ${colors.yellow('⚠')} ${colors.yellow(collision.skillName)}`);
      for (const instance of collision.instances) {
        console.log(`    - ${instance.namespacedId}(${instance.scope})`);
      }
      console.log('    -> Different sources loading same name may cause unpredictable behavior');
      console.log('');
    }
  }

  if (analysis.stale.length > 0) {
    console.log('');
    console.log(colors.yellow(`STALE WARNINGS (>${STALE_DAYS_THRESHOLD} days):`));
    for (const stale of analysis.stale) {
      console.log(`  ${statusIcon('update-available')} ${colors.yellow(stale.name)} from ${stale.source} (${stale.ageDays}d old)`);
    }
  }

  if (analysis.overlaps.length > 0) {
    console.log('');
    console.log(colors.yellow('CONTENT OVERLAP (>30% keyword similarity):'));
    for (const overlap of analysis.overlaps) {
      console.log(`  ${ICONS.warn} ${colors.yellow(overlap.skillA)} + ${colors.yellow(overlap.skillB)}: ${overlap.similarityPct}% overlap`);
    }
  }

  if (analysis.large.length > 0) {
    console.log('');
    console.log(colors.yellow('LARGE SKILLS (>15000 bytes):'));
    for (const large of analysis.large) {
      const kb = Math.round(large.sizeBytes / 1024);
      console.log(`  ${ICONS.warn} ${colors.yellow(large.name)}: ${kb}KB`);
    }
  }

  console.log('');
  console.log(colors.dim(`Analysis complete${normalizedToolFilter ? ` [tool=${normalizedToolFilter}]` : ''}.`));
}
