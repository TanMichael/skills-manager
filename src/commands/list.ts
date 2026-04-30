import { discoverAllSkills } from '../core/skill-discovery.js';
import { isToolName, toolLabel, TOOL_NAMES } from '../core/tooling.js';
import { SkillRecord, ToolName } from '../core/types.js';
import { colors, humanSize, truncate, printTable, sectionHeader } from '../utils/output.js';

function filterSkills(skills: SkillRecord[], scopeFilter?: string, toolFilter?: ToolName): SkillRecord[] {
  return skills.filter((skill) => {
    if (scopeFilter && skill.scope !== scopeFilter) return false;
    if (toolFilter && skill.tool !== toolFilter) return false;
    return true;
  });
}

function printScopeGroupedSkills(skills: SkillRecord[]) {
  const scopes: Array<{ key: string; label: string }> = [
    { key: 'github-sourced', label: 'GitHub-Sourced' },
    { key: 'plugin', label: 'Plugin' },
    { key: 'manual', label: 'Manual' },
    { key: 'rule', label: 'Rules' },
  ];

  for (const { key, label } of scopes) {
    const group = skills.filter((skill) => skill.scope === key);
    if (group.length === 0) continue;

    sectionHeader(label, group.length);

    const cols = key === 'plugin'
      ? [
        { header: 'NAME', width: 24 },
        { header: 'PLUGIN', width: 24 },
        { header: 'VERSION', width: 12 },
        { header: 'SIZE', width: 8 },
        { header: 'LINES', width: 7 },
        { header: 'INSTALLED', width: 12 },
      ]
      : key === 'rule'
        ? [
          { header: 'NAME', width: 28 },
          { header: 'CATEGORY', width: 22 },
          { header: 'SIZE', width: 8 },
          { header: 'LINES', width: 7 },
        ]
        : [
          { header: 'NAME', width: 24 },
          { header: 'SOURCE', width: 24 },
          { header: 'SIZE', width: 8 },
          { header: 'LINES', width: 7 },
          { header: 'INSTALLED', width: 12 },
        ];

    const rows = group.map((skill) => {
      const installed = skill.installedAt ? skill.installedAt.slice(0, 10) : 'N/A';
      if (key === 'plugin') {
        return [
          { header: cols[0].header, width: cols[0].width, value: truncate(skill.name, cols[0].width) },
          { header: cols[1].header, width: cols[1].width, value: truncate(skill.source, cols[1].width) },
          { header: cols[2].header, width: cols[2].width, value: skill.pluginVersion || '' },
          { header: cols[3].header, width: cols[3].width, value: humanSize(skill.sizeBytes) },
          { header: cols[4].header, width: cols[4].width, value: String(skill.lineCount) },
          { header: cols[5].header, width: cols[5].width, value: installed },
        ];
      }

      if (key === 'rule') {
        return [
          { header: cols[0].header, width: cols[0].width, value: truncate(skill.name, cols[0].width) },
          { header: cols[1].header, width: cols[1].width, value: truncate(skill.source, cols[1].width) },
          { header: cols[2].header, width: cols[2].width, value: humanSize(skill.sizeBytes) },
          { header: cols[3].header, width: cols[3].width, value: String(skill.lineCount) },
        ];
      }

      return [
        { header: cols[0].header, width: cols[0].width, value: truncate(skill.name, cols[0].width) },
        { header: cols[1].header, width: cols[1].width, value: truncate(skill.source, cols[1].width) },
        { header: cols[2].header, width: cols[2].width, value: humanSize(skill.sizeBytes) },
        { header: cols[3].header, width: cols[3].width, value: String(skill.lineCount) },
        { header: cols[4].header, width: cols[4].width, value: installed },
      ];
    });

    printTable(rows);
  }
}

function printToolGroupedSkills(skills: SkillRecord[]) {
  for (const tool of TOOL_NAMES) {
    const group = skills.filter((skill) => skill.tool === tool);
    if (group.length === 0) continue;

    sectionHeader(toolLabel(tool), group.length);

    const rows = group.map((skill) => [
      { header: 'NAME', width: 28, value: truncate(skill.name, 28) },
      { header: 'SCOPE', width: 16, value: skill.scope },
      { header: 'SOURCE', width: 28, value: truncate(skill.source, 28) },
      { header: 'SIZE', width: 8, value: humanSize(skill.sizeBytes) },
      { header: 'LINES', width: 7, value: String(skill.lineCount) },
      { header: 'INSTALLED', width: 12, value: skill.installedAt ? skill.installedAt.slice(0, 10) : 'N/A' },
    ]);

    printTable(rows);
  }
}

export function runListCommand(
  _args: string[],
  json: boolean,
  scopeFilter?: string,
  toolFilter?: string,
  groupByTool = false,
) {
  const allSkills = discoverAllSkills();
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const skills = filterSkills(allSkills, scopeFilter, normalizedToolFilter);

  if (json) {
    console.log(JSON.stringify(skills, null, 2));
    return;
  }

  const totalTokens = skills.reduce((sum, skill) => sum + Math.floor(skill.sizeBytes / 4), 0);
  const totalCount = skills.length;

  console.log('');
  console.log(colors.bold(`Installed Skills (${totalCount} total)`));

  if (groupByTool) {
    printToolGroupedSkills(skills);
  } else {
    printScopeGroupedSkills(skills);
  }

  const scopeCount = new Set(skills.map((skill) => skill.scope)).size;
  const byTool: Record<ToolName, number> = {
    claude: 0,
    opencode: 0,
    codex: 0,
  };

  for (const skill of skills) {
    byTool[skill.tool] += 1;
  }

  const filterBits = [
    scopeFilter ? `scope=${scopeFilter}` : '',
    normalizedToolFilter ? `tool=${normalizedToolFilter}` : '',
  ].filter(Boolean).join(', ');

  console.log('');
  console.log(colors.dim(
    `Summary: ${totalCount} skills${filterBits ? ` [${filterBits}]` : ''} | ${scopeCount} scope${scopeCount === 1 ? '' : 's'} | ~${totalTokens} tokens estimated`
  ));
  console.log(colors.dim(
    `By tool: Claude Code: ${byTool.claude} | OpenCode: ${byTool.opencode} | Codex: ${byTool.codex}`
  ));
}
