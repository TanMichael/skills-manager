import { GITHUB_API_BASE } from './constants.js';

const githubToken = process.env.MGR_SKILLS_GITHUB_TOKEN || process.env.GITHUB_TOKEN || '';

type GitHubStatus = 'ok' | 'rate-limited' | 'not-found' | 'error';

interface GitHubResult<T> {
  status: GitHubStatus;
  data?: T;
}

interface RepoMetadata {
  defaultBranch: string;
}

interface CommitMetadata {
  sha: string;
}

interface TreeEntry {
  path: string;
  sha: string;
  type: string;
}

interface TreeMetadata {
  sha: string;
  tree: TreeEntry[];
}

async function githubFetch<T>(url: string): Promise<GitHubResult<T>> {
  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };

    if (githubToken) {
      headers.Authorization = `Bearer ${githubToken}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timeout);

    if (res.status === 404) {
      return { status: 'not-found' };
    }

    if (res.status === 403 || res.status === 429) {
      return { status: 'rate-limited' };
    }

    if (!res.ok) {
      return { status: 'error' };
    }

    return {
      status: 'ok',
      data: await res.json() as T,
    };
  } catch {
    return { status: 'error' };
  }
}

export async function getRepoMetadata(repo: string): Promise<GitHubResult<RepoMetadata>> {
  const result = await githubFetch<{ default_branch?: string }>(`${GITHUB_API_BASE}/repos/${repo}`);
  if (result.status !== 'ok' || !result.data?.default_branch) {
    return { status: result.status };
  }

  return {
    status: 'ok',
    data: { defaultBranch: result.data.default_branch },
  };
}

export async function getLatestCommit(repo: string, branch?: string): Promise<GitHubResult<CommitMetadata>> {
  let targetBranch = branch;
  if (!targetBranch) {
    const repoMeta = await getRepoMetadata(repo);
    if (repoMeta.status !== 'ok' || !repoMeta.data) {
      return { status: repoMeta.status };
    }
    targetBranch = repoMeta.data.defaultBranch;
  }

  const result = await githubFetch<{ sha?: string }>(`${GITHUB_API_BASE}/repos/${repo}/commits/${targetBranch}`);
  if (result.status !== 'ok' || !result.data?.sha) {
    return { status: result.status };
  }

  return {
    status: 'ok',
    data: { sha: result.data.sha },
  };
}

export async function getPathTreeSha(repo: string, ref: string, skillPath: string): Promise<GitHubResult<{ sha: string }>> {
  const treeResult = await githubFetch<{ sha?: string; tree?: TreeEntry[] }>(
    `${GITHUB_API_BASE}/repos/${repo}/git/trees/${ref}?recursive=1`
  );

  if (treeResult.status !== 'ok' || !treeResult.data?.sha || !Array.isArray(treeResult.data.tree)) {
    return { status: treeResult.status };
  }

  const tree = treeResult.data as TreeMetadata;
  const normalizedPath = skillPath.replace(/^\.?\//, '').replace(/\\/g, '/');
  const folderPath = normalizedPath.includes('/') ? normalizedPath.slice(0, normalizedPath.lastIndexOf('/')) : '';

  if (!folderPath) {
    return {
      status: 'ok',
      data: { sha: tree.sha },
    };
  }

  const match = tree.tree.find((entry) => entry.type === 'tree' && entry.path === folderPath);
  if (!match) {
    return { status: 'not-found' };
  }

  return {
    status: 'ok',
    data: { sha: match.sha },
  };
}
