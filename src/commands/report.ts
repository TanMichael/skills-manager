import { discoverAllSkills } from '../core/skill-discovery.js';
import { checkSkillUpdate } from '../core/update-check.js';
import { colors } from '../utils/output.js';
import { isToolName, toolLabel, TOOL_NAMES } from '../core/tooling.js';
import { SkillRecord, ToolName } from '../core/types.js';
import {
  CHARS_PER_TOKEN, DEFAULT_CONTEXT_WINDOW,
  CONTEXT_PRESSURE_WARNING, CONTEXT_PRESSURE_CRITICAL,
  SKILL_COUNT_WARNING, SKILL_COUNT_CRITICAL,
} from '../core/constants.js';

function filterSkills(skills: SkillRecord[], toolFilter?: ToolName): SkillRecord[] {
  return toolFilter ? skills.filter((skill) => skill.tool === toolFilter) : skills;
}

export async function runReportCommand(json: boolean, toolFilter?: string) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const skills = filterSkills(discoverAllSkills(), normalizedToolFilter);

  const totalCount = skills.length;
  const totalBytes = skills.reduce((sum, skill) => sum + skill.sizeBytes, 0);
  const totalTokens = Math.floor(totalBytes / CHARS_PER_TOKEN);
  const pressurePct = Math.round(totalTokens * 100 / DEFAULT_CONTEXT_WINDOW);

  const byScope: Record<string, number> = {};
  for (const skill of skills) {
    byScope[skill.scope] = (byScope[skill.scope] || 0) + 1;
  }

  const byTool: Record<ToolName, number> = {
    claude: 0,
    opencode: 0,
    codex: 0,
  };
  for (const skill of skills) {
    byTool[skill.tool] += 1;
  }

  const topSkills = [...skills].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 5);

  let updateCount = 0;
  for (const skill of skills) {
    if (skill.scope !== 'github-sourced') continue;
    const status = await checkSkillUpdate(skill);
    if (status.status === 'update-available') updateCount++;
  }

  const healthScore = computeHealthScore(pressurePct, totalCount, updateCount);
  const healthLabel = getHealthLabel(healthScore);

  if (json) {
    console.log(JSON.stringify({
      toolFilter: normalizedToolFilter || null,
      totalCount,
      totalBytes,
      totalTokens,
      pressurePct,
      healthScore,
      healthLabel,
      byScope,
      byTool,
    }, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold(`Skill Health Report${normalizedToolFilter ? ` (${toolLabel(normalizedToolFilter)})` : ''}`));
  console.log('');

  console.log(colors.bold('SKILL DISTRIBUTION:'));
  console.log(`  GitHub-sourced:  ${byScope['github-sourced'] || 0}`);
  console.log(`  Plugin:          ${byScope['plugin'] || 0}`);
  console.log(`  Manual:          ${byScope['manual'] || 0}`);
  console.log(`  Rules:           ${byScope['rule'] || 0}`);
  console.log(`  ${colors.bold('Total:')}          ${colors.cyan(String(totalCount))}`);
  console.log('');

  console.log(colors.bold('BY TOOL:'));
  for (const tool of TOOL_NAMES) {
    console.log(`  ${toolLabel(tool).padEnd(18)} ${colors.cyan(String(byTool[tool]))}`);
  }
  console.log('');

  console.log(colors.bold('CONTEXT PRESSURE:'));
  console.log(`  Total skill chars:  ${colors.cyan(String(totalBytes))}`);
  console.log(`  Est. tokens:        ${colors.cyan(String(totalTokens))}`);
  console.log(`  Context window:     ${DEFAULT_CONTEXT_WINDOW.toLocaleString()}`);
  console.log(`  Usage:              ${colors.cyan(`${pressurePct}%`)}`);
  console.log(`  Remaining for chat: ${(DEFAULT_CONTEXT_WINDOW - totalTokens).toLocaleString()} tokens`);
  console.log('');

  const pressureColor = pressurePct > CONTEXT_PRESSURE_CRITICAL ? colors.red : pressurePct > CONTEXT_PRESSURE_WARNING ? colors.yellow : colors.green;
  const pressureLabel = pressurePct > CONTEXT_PRESSURE_CRITICAL ? 'CRITICAL' : pressurePct > CONTEXT_PRESSURE_WARNING ? 'Moderate' : 'Low';
  console.log(`  Pressure level: ${pressureColor(pressureLabel)}`);
  console.log('');

  console.log(colors.bold('TOP 5 LARGEST SKILLS:'));
  topSkills.forEach((skill, index) => {
    const kb = Math.round(skill.sizeBytes / 1024);
    const tokens = Math.floor(skill.sizeBytes / CHARS_PER_TOKEN);
    console.log(`  ${index + 1}. ${colors.cyan(skill.name)} - ${kb}KB (${tokens} tokens)`);
  });
  console.log('');

  console.log(colors.bold(`HEALTH SCORE: ${colors.bold(getHealthColor(healthScore)(`${healthScore}/100 (${healthLabel})`))}`));
  console.log('');

  console.log(colors.bold('RECOMMENDATIONS:'));
  const recommendations = getRecommendations(totalCount, pressurePct, skills);
  if (recommendations.length === 0) {
    console.log(`  ${colors.green('All good! No urgent recommendations.')}`);
  } else {
    for (const recommendation of recommendations) {
      const prioColor = recommendation.priority === 'HIGH' ? colors.red : colors.yellow;
      console.log(`  [${prioColor(recommendation.priority)}] ${recommendation.message}`);
    }
  }
  console.log('');
}

function computeHealthScore(pressurePct: number, totalCount: number, updateCount: number): number {
  let score = 100;
  if (pressurePct > CONTEXT_PRESSURE_CRITICAL) score -= 30;
  else if (pressurePct > CONTEXT_PRESSURE_WARNING) score -= 15;
  score -= updateCount * 5;
  if (totalCount > SKILL_COUNT_CRITICAL) score -= 20;
  else if (totalCount > SKILL_COUNT_WARNING) score -= 10;
  return Math.max(0, score);
}

function getHealthLabel(score: number): string {
  if (score < 50) return 'Poor';
  if (score < 70) return 'Fair';
  if (score < 90) return 'Good';
  return 'Excellent';
}

function getHealthColor(score: number) {
  if (score < 50) return colors.red;
  if (score < 70) return colors.yellow;
  if (score < 90) return (content: string) => content;
  return colors.green;
}

function getRecommendations(totalCount: number, pressurePct: number, skills: Array<{ name: string }>) {
  const recommendations: Array<{ priority: 'HIGH' | 'MEDIUM' | 'LOW'; message: string }> = [];

  if (totalCount > SKILL_COUNT_CRITICAL) {
    recommendations.push({ priority: 'HIGH', message: `You have ${totalCount} skills (${SKILL_COUNT_CRITICAL}+ is critical). Consider removing unused ones.` });
  } else if (totalCount > SKILL_COUNT_WARNING) {
    recommendations.push({ priority: 'MEDIUM', message: `${totalCount} skills approaching warning threshold (${SKILL_COUNT_WARNING}). Review necessity.` });
  }

  if (pressurePct > CONTEXT_PRESSURE_CRITICAL) {
    recommendations.push({ priority: 'HIGH', message: `Context pressure at ${pressurePct}% - significantly impacts conversation space.` });
  } else if (pressurePct > CONTEXT_PRESSURE_WARNING) {
    recommendations.push({ priority: 'MEDIUM', message: `Context pressure at ${pressurePct}% - consider disabling unused plugin skills.` });
  }

  const hasFrameworkSkills = skills.some((skill) => /^(springboot-|django-|jpa-|golang-)/.test(skill.name));
  if (hasFrameworkSkills) {
    recommendations.push({ priority: 'MEDIUM', message: 'Framework-specific skills detected (Spring/Django/Go). Consider moving to project-level scope.' });
  }

  return recommendations;
}
