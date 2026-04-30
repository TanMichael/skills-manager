import os from 'node:os';
import path from 'node:path';

const homeDir = os.homedir();

function p(...segments: string[]): string {
  return path.join(homeDir, ...segments);
}

export const CLAUDE = {
  home: p('.claude'),
  skills: p('.claude', 'skills'),
  rules: p('.claude', 'rules'),
  settings: p('.claude', 'settings.json'),
  pluginsJson: p('.claude', 'plugins', 'installed_plugins.json'),
  marketplacesJson: p('.claude', 'plugins', 'known_marketplaces.json'),
  pluginCache: p('.claude', 'plugins', 'cache'),
} as const;

export const OPENCODE = {
  home: p('.config', 'opencode'),
  skills: p('.config', 'opencode', 'skills'),
  config: p('.config', 'opencode', 'opencode.json'),
} as const;

export const CODEX = {
  home: p('.codex'),
  skills: p('.codex', 'skills'),
  configJson: p('.codex', 'config.json'),
  configToml: p('.codex', 'config.toml'),
  tempPlugins: p('.codex', '.tmp', 'plugins'),
  pluginCache: p('.codex', 'plugins', 'cache'),
} as const;

export const AGENTS = {
  skills: p('.agents', 'skills'),
  skillLock: p('.agents', '.skill-lock.json'),
} as const;
