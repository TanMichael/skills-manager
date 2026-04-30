import { discoverAllSkills } from '../core/skill-discovery.js';
import { checkSkillUpdate } from '../core/update-check.js';
import { isToolName, toolLabel } from '../core/tooling.js';
import { execa } from 'execa';
import { confirm } from '@inquirer/prompts';
import { colors } from '../utils/output.js';
import { SkillRecord } from '../core/types.js';
import path from 'node:path';
import os from 'node:os';

async function runUpgrade(targetSkill?: string, toolFilter?: string) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const skills = normalizedToolFilter
    ? discoverAllSkills().filter((skill) => skill.tool === normalizedToolFilter)
    : discoverAllSkills();
  const upgradeable: Array<{ skill: SkillRecord; detail: string }> = [];

  for (const skill of skills) {
    if (skill.scope !== 'github-sourced') continue;
    const status = await checkSkillUpdate(skill);
    if (status.status === 'update-available') {
      upgradeable.push({ skill, detail: status.detail });
    }
  }

  if (upgradeable.length === 0) {
    const scopeNote = normalizedToolFilter
      ? ` for ${toolLabel(normalizedToolFilter)}`
      : '';
    console.log(colors.bold(`\nNo GitHub-sourced skills have available updates${scopeNote}.`));
    return;
  }

  console.log('');
  console.log(`${colors.green(String(upgradeable.length))} skill(s) can be upgraded${normalizedToolFilter ? ` for ${toolLabel(normalizedToolFilter)}` : ''}:`);
  console.log('');

  const filtered = targetSkill
    ? upgradeable.filter(u => u.skill.name === targetSkill)
    : upgradeable;

  if (targetSkill && filtered.length === 0) {
    console.log(`No upgrade available for '${targetSkill}'.`);
    return;
  }

  for (const { skill, detail } of filtered) {
    console.log(`  ${colors.cyan(skill.name)} from ${skill.source}`);
    console.log(`    New commit: ${detail}`);
    console.log('');
  }

  const target = targetSkill || 'all';
  const answer = await confirm({ message: `Upgrade ${target} listed skills?`, default: false });
  if (!answer) {
    console.log('Upgrade cancelled.');
    return;
  }

  for (const { skill } of filtered) {
    await upgradeSkill(skill);
  }
}

async function upgradeSkill(skill: SkillRecord) {
  console.log('');
  console.log(`Upgrading ${colors.cyan(skill.name)}...`);

  const skillDir = path.join(os.homedir(), '.agents', 'skills', skill.name);
  if (skill.skillLockSource) {
    try {
      await execa('git', ['pull', 'origin', 'main'], { cwd: skillDir });
      console.log(`${skill.name} upgraded successfully`);
    } catch {
      console.log(`Git pull failed for ${skill.name}, trying reinstall...`);
      try {
        await execa('npx', ['skills', 'add', skill.skillLockSource, '-s', skill.name, '-y']);
        console.log(`${skill.name} reinstalled`);
      } catch {
        console.log(`Reinstall failed for ${skill.name}`);
      }
    }
  } else {
    console.log(`Cannot upgrade ${skill.name} - no Git source found`);
  }
}

export { runUpgrade };
