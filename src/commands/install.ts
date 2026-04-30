import { installSkill } from '../core/skill-actions.js';
import { isToolName, toolLabel } from '../core/tooling.js';
import { colors } from '../utils/output.js';

export async function runInstallCommand(
  packageRef: string,
  skillName?: string,
  toolFilter?: string,
  dryRun = false,
  json = false,
) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const result = await installSkill(packageRef, skillName, normalizedToolFilter, dryRun);

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold('Install Skill'));
  console.log('');
  console.log(`Package: ${colors.cyan(packageRef)}`);
  if (skillName) {
    console.log(`Skill:   ${colors.cyan(skillName)}`);
  }
  if (normalizedToolFilter) {
    console.log(`Tool:    ${colors.cyan(toolLabel(normalizedToolFilter))}`);
  }
  console.log('');
  console.log(result.ok ? colors.green(result.message) : colors.red(result.message));
}
