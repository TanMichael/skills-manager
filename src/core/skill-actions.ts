import { execa } from 'execa';
import { discoverAllSkills } from './skill-discovery.js';
import { isToolName } from './tooling.js';
import { CommandResult, PlanItem, SkillRecord, ToolName } from './types.js';

export function filterSkillsByTool(skills: SkillRecord[], toolFilter?: string): SkillRecord[] {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  return normalizedToolFilter
    ? skills.filter((skill) => skill.tool === normalizedToolFilter)
    : skills;
}

export function findInstalledSkill(name: string, toolFilter?: string): SkillRecord | undefined {
  return filterSkillsByTool(discoverAllSkills(), toolFilter).find((skill) => skill.name === name);
}

export function buildReplacePlan(
  currentName: string,
  packageRef: string,
  reason?: string,
  toolFilter?: string,
): { ok: true; tool?: ToolName; currentSkill?: SkillRecord; plan: PlanItem[] } | { ok: false; message: string } {
  const currentSkill = findInstalledSkill(currentName, toolFilter);
  if (!currentSkill) {
    return { ok: false, message: `Installed skill '${currentName}' was not found${toolFilter ? ` for ${toolFilter}` : ''}.` };
  }

  return {
    ok: true,
    tool: currentSkill.tool,
    currentSkill,
    plan: [
      {
        action: 'remove',
        tool: currentSkill.tool,
        skillName: currentSkill.name,
        reason: reason || `Replace '${currentSkill.name}' with '${packageRef}'`,
      },
      {
        action: 'install',
        tool: currentSkill.tool,
        packageRef,
        reason: reason || `Install replacement '${packageRef}'`,
      },
    ],
  };
}

export async function installSkill(
  packageRef: string,
  skillName?: string,
  toolFilter?: string,
  dryRun = false,
): Promise<CommandResult> {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const args = ['skills', 'add', packageRef, '-y'];

  if (skillName) {
    args.push('-s', skillName);
  }

  if (normalizedToolFilter === 'claude') {
    args.push('-g');
  }

  if (dryRun) {
    return {
      ok: true,
      action: 'install',
      dryRun: true,
      tool: normalizedToolFilter,
      message: `Dry run: would run 'npx ${args.join(' ')}'`,
      details: {
        packageRef,
        skillName: skillName || null,
        command: ['npx', ...args],
      },
    };
  }

  try {
    const result = await execa('npx', args);
    return {
      ok: true,
      action: 'install',
      dryRun: false,
      tool: normalizedToolFilter,
      message: `Installed '${packageRef}' successfully.`,
      details: {
        packageRef,
        skillName: skillName || null,
        stdout: result.stdout,
      },
    };
  } catch (error) {
    return {
      ok: false,
      action: 'install',
      dryRun: false,
      tool: normalizedToolFilter,
      message: `Install failed for '${packageRef}'.`,
      details: {
        packageRef,
        skillName: skillName || null,
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

export async function removeSkill(
  skillName: string,
  toolFilter?: string,
  dryRun = false,
): Promise<CommandResult> {
  const installedSkill = findInstalledSkill(skillName, toolFilter);
  if (!installedSkill) {
    return {
      ok: false,
      action: 'remove',
      dryRun,
      tool: isToolName(toolFilter) ? toolFilter : undefined,
      message: `Installed skill '${skillName}' was not found${toolFilter ? ` for ${toolFilter}` : ''}.`,
    };
  }

  const args = ['skills', 'remove', installedSkill.name, '-y'];
  if (installedSkill.tool === 'claude') {
    args.push('-g');
  }

  if (dryRun) {
    return {
      ok: true,
      action: 'remove',
      dryRun: true,
      tool: installedSkill.tool,
      message: `Dry run: would run 'npx ${args.join(' ')}'`,
      details: {
        skillName: installedSkill.name,
        command: ['npx', ...args],
        namespacedId: installedSkill.namespacedId,
      },
    };
  }

  try {
    const result = await execa('npx', args);
    return {
      ok: true,
      action: 'remove',
      dryRun: false,
      tool: installedSkill.tool,
      message: `Removed '${installedSkill.name}' successfully.`,
      details: {
        skillName: installedSkill.name,
        stdout: result.stdout,
      },
    };
  } catch (error) {
    return {
      ok: false,
      action: 'remove',
      dryRun: false,
      tool: installedSkill.tool,
      message: `Remove failed for '${installedSkill.name}'.`,
      details: {
        skillName: installedSkill.name,
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}
