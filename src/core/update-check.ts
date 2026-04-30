import fs from 'node:fs';
import path from 'node:path';
import { SkillRecord, UpdateStatus } from './types.js';
import { getLatestCommit, getPathTreeSha } from './github-api.js';
import { CLAUDE, CODEX } from './paths.js';

type MarketplaceSource = {
  repo?: string;
  sourceType?: string;
  source?: string;
};

type RepoLocation = {
  repo?: string;
  repoPath?: string;
  cannotCheckReason?: string;
};

let claudeMarketplaceCache: Record<string, MarketplaceSource> | null = null;
let codexMarketplaceCache: Record<string, MarketplaceSource> | null = null;
const codexPluginRepoCache = new Map<string, string>();
const codexMarketplacePathCache = new Map<string, string>();

function readClaudeMarketplaceRepo(marketplaceName?: string): string {
  if (!marketplaceName || !fs.existsSync(CLAUDE.marketplacesJson)) {
    return '';
  }

  try {
    if (!claudeMarketplaceCache) {
      const marketplaces = JSON.parse(fs.readFileSync(CLAUDE.marketplacesJson, 'utf-8')) as Record<
        string,
        { source?: { repo?: string } }
      >;

      claudeMarketplaceCache = Object.fromEntries(
        Object.entries(marketplaces).map(([name, marketplace]) => [
          name,
          { repo: marketplace?.source?.repo || '' },
        ]),
      );
    }

    return claudeMarketplaceCache[marketplaceName]?.repo || '';
  } catch {
    return '';
  }
}

function readCodexMarketplaces(): Record<string, MarketplaceSource> {
  if (codexMarketplaceCache) {
    return codexMarketplaceCache;
  }

  if (!fs.existsSync(CODEX.configToml)) {
    codexMarketplaceCache = {};
    return codexMarketplaceCache;
  }

  const marketplaces: Record<string, MarketplaceSource> = {};
  const lines = fs.readFileSync(CODEX.configToml, 'utf-8').split(/\r?\n/);
  let currentMarketplaceName = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }

    const sectionMatch = line.match(/^\[marketplaces\.([^\]]+)\]$/);
    if (sectionMatch) {
      currentMarketplaceName = sectionMatch[1];
      marketplaces[currentMarketplaceName] ||= {};
      continue;
    }

    if (!currentMarketplaceName) {
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"$/);
    if (!kvMatch) {
      continue;
    }

    const [, key, value] = kvMatch;
    if (key === 'repo') {
      marketplaces[currentMarketplaceName].repo = value;
    } else if (key === 'source_type') {
      marketplaces[currentMarketplaceName].sourceType = value;
    } else if (key === 'source') {
      marketplaces[currentMarketplaceName].source = value;
    }
  }

  codexMarketplaceCache = marketplaces;
  return codexMarketplaceCache;
}

function normalizeGithubRepo(value?: string): string {
  if (!value) {
    return '';
  }

  const trimmed = value.trim().replace(/\.git$/, '');
  const githubUrlMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)(?:\/.*)?$/);
  if (githubUrlMatch) {
    return githubUrlMatch[1];
  }

  const githubShorthandMatch = trimmed.match(/^github:([^/]+\/[^/]+)$/);
  if (githubShorthandMatch) {
    return githubShorthandMatch[1];
  }

  if (/^[^/]+\/[^/]+$/.test(trimmed)) {
    return trimmed;
  }

  return '';
}

function normalizeRepoPath(value?: string): string {
  if (!value) {
    return '';
  }

  return value
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');
}

function parseGitHubRepositoryUrl(value?: string): { repo?: string; repoPath?: string } {
  if (!value) {
    return {};
  }

  const trimmed = value.trim().replace(/\.git$/, '');
  const treeMatch = trimmed.match(/^https?:\/\/github\.com\/([^/]+\/[^/]+)\/tree\/[^/]+\/(.+)$/);
  if (treeMatch) {
    return {
      repo: treeMatch[1],
      repoPath: normalizeRepoPath(treeMatch[2]),
    };
  }

  const repo = normalizeGithubRepo(trimmed);
  return repo ? { repo } : {};
}

function readJsonFile<T>(filePath: string): T | null {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function readCodexPluginRepository(skill: SkillRecord): string {
  if (codexPluginRepoCache.has(skill.path)) {
    return codexPluginRepoCache.get(skill.path) || '';
  }

  let currentDir = path.dirname(skill.path);

  while (true) {
    const pluginJsonPath = path.join(currentDir, '.codex-plugin', 'plugin.json');

    if (fs.existsSync(pluginJsonPath)) {
      try {
        const pluginJson = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf-8')) as { repository?: string };
        const repo = normalizeGithubRepo(pluginJson.repository);
        codexPluginRepoCache.set(skill.path, repo);
        return repo;
      } catch {
        codexPluginRepoCache.set(skill.path, '');
        return '';
      }
    }

    const nextDir = path.dirname(currentDir);
    if (!nextDir || nextDir === currentDir) {
      break;
    }
    currentDir = nextDir;
  }

  codexPluginRepoCache.set(skill.path, '');
  return '';
}

function readCodexMarketplacePluginPath(skill: SkillRecord): string {
  const cacheKey = `${skill.pluginMarketplace || 'unknown'}:${skill.source}`;
  if (codexMarketplacePathCache.has(cacheKey)) {
    return codexMarketplacePathCache.get(cacheKey) || '';
  }

  const candidateRoots = new Set<string>();
  const configuredMarketplace = skill.pluginMarketplace
    ? readCodexMarketplaces()[skill.pluginMarketplace]
    : undefined;

  if (configuredMarketplace?.sourceType === 'local' && configuredMarketplace.source) {
    candidateRoots.add(configuredMarketplace.source);
  }

  candidateRoots.add(CODEX.tempPlugins);

  for (const root of candidateRoots) {
    const manifestPath = path.join(root, '.agents', 'plugins', 'marketplace.json');
    const manifest = readJsonFile<{
      name?: string;
      plugins?: Array<{ name?: string; source?: { path?: string } }>;
    }>(manifestPath);

    if (!manifest || !Array.isArray(manifest.plugins)) {
      continue;
    }

    if (skill.pluginMarketplace && manifest.name && manifest.name !== skill.pluginMarketplace) {
      continue;
    }

    const pluginEntry = manifest.plugins.find((plugin) => plugin.name === skill.source);
    const pluginPath = normalizeRepoPath(pluginEntry?.source?.path);
    if (pluginPath) {
      codexMarketplacePathCache.set(cacheKey, pluginPath);
      return pluginPath;
    }
  }

  codexMarketplacePathCache.set(cacheKey, '');
  return '';
}

function inferPluginCommit(skill: SkillRecord): string {
  if (skill.pluginCommit) {
    return skill.pluginCommit;
  }

  if (skill.pluginVersion && /^[0-9a-f]{7,40}$/i.test(skill.pluginVersion)) {
    return skill.pluginVersion;
  }

  return '';
}

function resolvePluginMarketplace(skill: SkillRecord): RepoLocation {
  if (!skill.pluginMarketplace) {
    return { cannotCheckReason: 'Unknown plugin marketplace' };
  }

  if (skill.tool === 'claude') {
    const repo = readClaudeMarketplaceRepo(skill.pluginMarketplace);
    return repo
      ? { repo }
      : { cannotCheckReason: 'Unknown Claude plugin marketplace' };
  }

  if (skill.tool === 'codex') {
    const marketplace = readCodexMarketplaces()[skill.pluginMarketplace];
    if (marketplace) {
      const repoPath = readCodexMarketplacePluginPath(skill);
      const marketplaceRepo = parseGitHubRepositoryUrl(marketplace.repo);
      const sourceRepo = parseGitHubRepositoryUrl(marketplace.source);
      const repo = marketplaceRepo.repo || sourceRepo.repo;
      if (repo) {
        return {
          repo,
          repoPath: marketplaceRepo.repoPath || sourceRepo.repoPath || repoPath,
        };
      }

      if (marketplace.sourceType === 'local') {
        const pluginRepository = parseGitHubRepositoryUrl(readCodexPluginRepository(skill));
        if (pluginRepository.repo) {
          return {
            repo: pluginRepository.repo,
            repoPath: pluginRepository.repoPath || repoPath,
          };
        }

        return { cannotCheckReason: 'Local Codex marketplace; no remote repo configured' };
      }

      if (marketplace.sourceType) {
        const pluginRepository = parseGitHubRepositoryUrl(readCodexPluginRepository(skill));
        if (pluginRepository.repo) {
          return {
            repo: pluginRepository.repo,
            repoPath: pluginRepository.repoPath || repoPath,
          };
        }

        return {
          cannotCheckReason: `Codex marketplace source_type=${marketplace.sourceType} has no GitHub repo`,
        };
      }

      const pluginRepository = parseGitHubRepositoryUrl(readCodexPluginRepository(skill));
      if (pluginRepository.repo) {
        return {
          repo: pluginRepository.repo,
          repoPath: pluginRepository.repoPath || repoPath,
        };
      }

      return { cannotCheckReason: 'Codex marketplace has no remote repo metadata' };
    }

    const repoPath = readCodexMarketplacePluginPath(skill);
    const pluginRepository = parseGitHubRepositoryUrl(readCodexPluginRepository(skill));
    if (pluginRepository.repo) {
      return {
        repo: pluginRepository.repo,
        repoPath: pluginRepository.repoPath || repoPath,
      };
    }

    return { cannotCheckReason: 'Unknown Codex marketplace' };
  }

  return { cannotCheckReason: 'Plugin update checks are not configured for this tool' };
}

export async function checkSkillUpdate(skill: SkillRecord): Promise<UpdateStatus> {
  const base: Omit<UpdateStatus, 'status' | 'detail'> = {
    name: skill.name,
    tool: skill.tool,
    scope: skill.scope,
    source: skill.source,
    localHash: skill.localHash,
    installedAt: skill.installedAt,
  };

  if (skill.scope === 'github-sourced') {
    const repo = skill.skillLockSource;
    const skillPath = skill.skillLockPath;
    const localFolderHash = skill.skillLockFolderHash;

    if (!repo || !skillPath || !localFolderHash) {
      return { ...base, status: 'cannot-check', detail: 'Missing lock metadata for GitHub skill' };
    }

    const latestCommit = await getLatestCommit(repo);
    if (latestCommit.status === 'rate-limited') {
      return { ...base, status: 'rate-limited', detail: 'GitHub API rate limit exceeded' };
    }
    if (latestCommit.status === 'not-found') {
      return { ...base, status: 'repo-not-found', detail: 'Source repository may have been deleted' };
    }
    if (latestCommit.status !== 'ok' || !latestCommit.data) {
      return { ...base, status: 'check-failed', detail: 'Could not fetch remote commit' };
    }

    const remoteTree = await getPathTreeSha(repo, latestCommit.data.sha, skillPath);
    if (remoteTree.status === 'rate-limited') {
      return { ...base, status: 'rate-limited', detail: 'GitHub API rate limit exceeded' };
    }
    if (remoteTree.status === 'not-found') {
      return { ...base, status: 'repo-not-found', detail: 'Tracked skill path no longer exists upstream' };
    }
    if (remoteTree.status !== 'ok' || !remoteTree.data) {
      return { ...base, status: 'check-failed', detail: 'Could not fetch remote skill tree' };
    }

    if (localFolderHash === remoteTree.data.sha) {
      return {
        ...base,
        status: 'up-to-date',
        detail: 'Current',
        remoteHash: latestCommit.data.sha,
      };
    }

    return {
      ...base,
      status: 'update-available',
      detail: latestCommit.data.sha.slice(0, 12),
      remoteHash: latestCommit.data.sha,
    };
  }

  if (skill.scope === 'plugin') {
    const pluginCommit = inferPluginCommit(skill);
    const marketplace = resolvePluginMarketplace(skill);
    if (!marketplace.repo) {
      return {
        ...base,
        status: 'cannot-check',
        detail: marketplace.cannotCheckReason || 'Unknown plugin marketplace',
      };
    }

    if (!pluginCommit) {
      return { ...base, status: 'cannot-check', detail: 'No version tracking for this plugin' };
    }

    const latestCommit = await getLatestCommit(marketplace.repo);
    if (latestCommit.status === 'rate-limited') {
      return { ...base, status: 'rate-limited', detail: 'GitHub API rate limit exceeded' };
    }
    if (latestCommit.status === 'not-found') {
      return { ...base, status: 'repo-not-found', detail: 'Plugin marketplace repository not found' };
    }
    if (latestCommit.status !== 'ok' || !latestCommit.data) {
      return { ...base, status: 'check-failed', detail: 'Could not check plugin updates' };
    }

    if (marketplace.repoPath) {
      const localTree = await getPathTreeSha(marketplace.repo, pluginCommit, marketplace.repoPath);
      if (localTree.status === 'rate-limited') {
        return { ...base, status: 'rate-limited', detail: 'GitHub API rate limit exceeded' };
      }
      if (localTree.status === 'not-found') {
        return { ...base, status: 'repo-not-found', detail: 'Tracked plugin path no longer exists upstream' };
      }
      if (localTree.status !== 'ok' || !localTree.data) {
        return { ...base, status: 'check-failed', detail: 'Could not fetch local plugin tree' };
      }

      const remoteTree = await getPathTreeSha(marketplace.repo, latestCommit.data.sha, marketplace.repoPath);
      if (remoteTree.status === 'rate-limited') {
        return { ...base, status: 'rate-limited', detail: 'GitHub API rate limit exceeded' };
      }
      if (remoteTree.status === 'not-found') {
        return { ...base, status: 'repo-not-found', detail: 'Tracked plugin path no longer exists upstream' };
      }
      if (remoteTree.status !== 'ok' || !remoteTree.data) {
        return { ...base, status: 'check-failed', detail: 'Could not fetch remote plugin tree' };
      }

      if (localTree.data.sha === remoteTree.data.sha) {
        return { ...base, status: 'up-to-date', detail: 'Current', remoteHash: latestCommit.data.sha };
      }

      return {
        ...base,
        status: 'update-available',
        detail: latestCommit.data.sha.slice(0, 12),
        remoteHash: latestCommit.data.sha,
      };
    }

    if (pluginCommit === latestCommit.data.sha || latestCommit.data.sha.startsWith(pluginCommit)) {
      return { ...base, status: 'up-to-date', detail: 'Current', remoteHash: latestCommit.data.sha };
    }

    return {
      ...base,
      status: 'update-available',
      detail: latestCommit.data.sha.slice(0, 12),
      remoteHash: latestCommit.data.sha,
    };
  }

  return { ...base, status: 'manual', detail: 'No update mechanism for local/manual skills' };
}

export async function checkAllSkills(): Promise<UpdateStatus[]> {
  const { discoverAllSkills } = await import('./skill-discovery.js');
  const skills = discoverAllSkills();
  const results: UpdateStatus[] = [];

  for (const skill of skills) {
    results.push(await checkSkillUpdate(skill));
  }

  return results;
}
