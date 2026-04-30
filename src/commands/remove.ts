import { removeSkill } from '../core/skill-actions.js';
import { isToolName, toolLabel } from '../core/tooling.js';
import { colors } from '../utils/output.js';

export async function runRemoveCommand(
  skillName: string,
  toolFilter?: string,
  dryRun = false,
  json = false,
) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const result = await removeSkill(skillName, normalizedToolFilter, dryRun);

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold('Remove Skill'));
  console.log('');
  console.log(`Skill: ${colors.cyan(skillName)}`);
  if (normalizedToolFilter) {
    console.log(`Tool:  ${colors.cyan(toolLabel(normalizedToolFilter))}`);
  }
  console.log('');
  console.log(result.ok ? colors.green(result.message) : colors.red(result.message));
}
