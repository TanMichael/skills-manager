import { CODEX, OPENCODE } from './paths.js';
import { ToolName } from './types.js';

export const TOOL_NAMES: ToolName[] = ['claude', 'opencode', 'codex'];

export function toolForPath(pathname: string): ToolName {
  if (pathname.startsWith(OPENCODE.home)) return 'opencode';
  if (pathname.startsWith(CODEX.home)) return 'codex';
  return 'claude';
}

export function isToolName(value?: string): value is ToolName {
  return !!value && TOOL_NAMES.includes(value as ToolName);
}

export function toolLabel(tool: ToolName): string {
  switch (tool) {
    case 'claude':
      return 'Claude Code';
    case 'opencode':
      return 'OpenCode';
    case 'codex':
      return 'Codex';
  }
}
