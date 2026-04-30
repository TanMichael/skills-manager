import { Command } from 'commander';
import { runListCommand } from './commands/list.js';
import { runCheckCommand } from './commands/check.js';
import { runUpgrade } from './commands/upgrade.js';
import { runAnalyzeCommand } from './commands/analyze.js';
import { runReportCommand } from './commands/report.js';
import { runInstallCommand } from './commands/install.js';
import { runRemoveCommand } from './commands/remove.js';
import { runReplaceCommand } from './commands/replace.js';

const program = new Command();

program
  .name('mgr-skills')
  .description('Skills Manager - AI Agent Skill Management Tool')
  .version('1.0.0');

program
  .command('install')
  .description('Install a skill package')
  .argument('<packageRef>', 'Package or repository reference to install')
  .option('-s, --skill <skillName>', 'Specific skill name inside the package')
  .option('--tool <tool>', 'Hint target tool (claude, opencode, codex)')
  .option('--dry-run', 'Show what would be installed without applying changes')
  .option('--json', 'Output in JSON format')
  .action((packageRef, opts) => {
    runInstallCommand(packageRef, opts.skill, opts.tool, opts.dryRun, opts.json).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program
  .command('remove')
  .description('Remove an installed skill')
  .argument('<skillName>', 'Installed skill name to remove')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .option('--dry-run', 'Show what would be removed without applying changes')
  .option('--json', 'Output in JSON format')
  .action((skillName, opts) => {
    runRemoveCommand(skillName, opts.tool, opts.dryRun, opts.json).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program
  .command('replace')
  .description('Plan or apply replacing one installed skill with another')
  .argument('<currentSkill>', 'Installed skill name to replace')
  .argument('<packageRef>', 'Package or repository reference for the replacement')
  .option('-s, --skill <skillName>', 'Specific replacement skill name inside the package')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .option('--reason <reason>', 'Optional explanation recorded in the plan output')
  .option('--dry-run', 'Only show the replacement plan')
  .option('--apply', 'Apply the replacement after confirmation')
  .option('--json', 'Output in JSON format')
  .action((currentSkill, packageRef, opts) => {
    runReplaceCommand(currentSkill, packageRef, {
      reason: opts.reason,
      tool: opts.tool,
      dryRun: opts.dryRun,
      json: opts.json,
      apply: opts.apply,
      skillName: opts.skill,
    }).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program
  .command('list')
  .description('List all installed skills by scope')
  .argument('[scope]', 'Filter by scope (github-sourced, plugin, manual, rule)')
  .option('--json', 'Output in JSON format')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .option('--group-by-tool', 'Group human-readable output by tool')
  .action((scope, opts) => {
    runListCommand([], opts.json, scope, opts.tool, opts.groupByTool);
  });

program
  .command('check')
  .description('Check for available updates (without reinstalling)')
  .option('--json', 'Output in JSON format')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .action((opts) => {
    runCheckCommand(opts.json, opts.tool).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program
  .command('upgrade')
  .description('Selectively upgrade skills with confirmation')
  .argument('[skill]', 'Upgrade specific skill')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .action((skill, opts) => {
    runUpgrade(skill, opts.tool).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program
  .command('analyze')
  .description('Detect conflicts, stale skills, and content drift')
  .option('--json', 'Output in JSON format')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .action((opts) => {
    runAnalyzeCommand(opts.json, opts.tool);
  });

program
  .command('report')
  .description('Full performance impact analysis and health score')
  .option('--json', 'Output in JSON format')
  .option('--tool <tool>', 'Filter by tool (claude, opencode, codex)')
  .action((opts) => {
    runReportCommand(opts.json, opts.tool).catch(err => {
      console.error('Error:', err.message);
      process.exit(1);
    });
  });

program.parse();
