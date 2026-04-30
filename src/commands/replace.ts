import { confirm } from '@inquirer/prompts';
import { buildReplacePlan, installSkill, removeSkill } from '../core/skill-actions.js';
import { isToolName, toolLabel } from '../core/tooling.js';
import { colors } from '../utils/output.js';
import { CommandResult } from '../core/types.js';

export async function runReplaceCommand(
  currentSkillName: string,
  packageRef: string,
  opts: {
    reason?: string;
    tool?: string;
    dryRun?: boolean;
    json?: boolean;
    apply?: boolean;
    skillName?: string;
  },
) {
  const normalizedToolFilter = isToolName(opts.tool) ? opts.tool : undefined;
  const plan = buildReplacePlan(currentSkillName, packageRef, opts.reason, normalizedToolFilter);

  if (!plan.ok) {
    const errorResult: CommandResult = {
      ok: false,
      action: 'replace',
      dryRun: !!opts.dryRun,
      tool: normalizedToolFilter,
      message: plan.message,
    };

    if (opts.json) {
      console.log(JSON.stringify(errorResult, null, 2));
      return;
    }

    console.log(colors.red(errorResult.message));
    return;
  }

  const dryRun = opts.dryRun !== false && !opts.apply;
  const jsonPayload = {
    ok: true,
    action: 'replace',
    dryRun,
    message: dryRun
      ? 'Replacement plan generated. No changes were applied.'
      : 'Replacement plan ready. Use --apply to execute after confirmation.',
    tool: plan.tool,
    currentSkill: plan.currentSkill
      ? {
        name: plan.currentSkill.name,
        tool: plan.currentSkill.tool,
        source: plan.currentSkill.source,
        namespacedId: plan.currentSkill.namespacedId,
      }
      : null,
    replacement: {
      packageRef,
      skillName: opts.skillName || null,
    },
    plan: plan.plan,
  };

  if (opts.json) {
    console.log(JSON.stringify(jsonPayload, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold('Replace Skill'));
  console.log('');
  console.log(`Current:     ${colors.cyan(currentSkillName)}`);
  console.log(`Replacement: ${colors.cyan(packageRef)}`);
  if (opts.skillName) {
    console.log(`New skill:   ${colors.cyan(opts.skillName)}`);
  }
  if (plan.tool) {
    console.log(`Tool:        ${colors.cyan(toolLabel(plan.tool))}`);
  }
  if (opts.reason) {
    console.log(`Reason:      ${opts.reason}`);
  }
  console.log('');
  console.log(colors.bold('Plan:'));
  for (const item of plan.plan) {
    const subject = item.skillName || item.packageRef || '';
    console.log(`  - ${item.action} ${colors.cyan(subject)}: ${item.reason}`);
  }

  if (dryRun) {
    console.log('');
    console.log(colors.yellow('Dry run only. No changes were applied.'));
    return;
  }

  const confirmed = await confirm({
    message: `Apply replacement '${currentSkillName}' -> '${packageRef}'?`,
    default: false,
  });

  if (!confirmed) {
    console.log('Replace cancelled.');
    return;
  }

  const removal = await removeSkill(currentSkillName, normalizedToolFilter, false);
  console.log(removal.ok ? colors.green(removal.message) : colors.red(removal.message));
  if (!removal.ok) {
    return;
  }

  const install = await installSkill(packageRef, opts.skillName, normalizedToolFilter, false);
  console.log(install.ok ? colors.green(install.message) : colors.red(install.message));
}
