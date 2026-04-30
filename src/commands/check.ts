import { checkAllSkills } from '../core/update-check.js';
import { isToolName, toolLabel } from '../core/tooling.js';
import { colors, truncate, printTable, statusIcon } from '../utils/output.js';

export async function runCheckCommand(json: boolean, toolFilter?: string) {
  const normalizedToolFilter = isToolName(toolFilter) ? toolFilter : undefined;
  const allResults = await checkAllSkills();
  const results = normalizedToolFilter
    ? allResults.filter((result) => result.tool === normalizedToolFilter)
    : allResults;

  if (json) {
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  console.log('');
  console.log(colors.bold('Checking for skill updates...'));
  console.log('');

  const cols = [
    { header: 'NAME', width: 26 },
    { header: 'TOOL', width: 11 },
    { header: 'SCOPE', width: 16 },
    { header: 'SOURCE', width: 26 },
    { header: 'STATUS', width: 14 },
    { header: 'DETAIL', width: 30 },
  ];

  const rows = results.map(r => [
    { header: cols[0].header, width: cols[0].width, value: truncate(r.name, cols[0].width) },
    { header: cols[1].header, width: cols[1].width, value: toolLabel(r.tool) },
    { header: cols[2].header, width: cols[2].width, value: r.scope },
    { header: cols[3].header, width: cols[3].width, value: truncate(r.source, cols[3].width) },
    { header: cols[4].header, width: cols[4].width, value: statusIcon(r.status) },
    { header: cols[5].header, width: cols[5].width, value: truncate(r.detail, cols[5].width) },
  ]);

  printTable(rows);

  const counts = results.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  console.log('');
  console.log(
    `Summary${normalizedToolFilter ? ` [tool=${normalizedToolFilter}]` : ''}: ${colors.green(`${counts['up-to-date'] || 0} up-to-date`)} | ${colors.cyan(`${counts['update-available'] || 0} updates available`)} | ${counts['cannot-check'] || 0} cannot check | ${counts['check-failed'] || 0} check failed | ${counts['manual'] || 0} manual | ${counts['rate-limited'] || 0} rate limited`
  );
}
