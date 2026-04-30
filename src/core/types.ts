export type SkillScope = 'github-sourced' | 'plugin' | 'manual' | 'rule';
export type ToolName = 'claude' | 'opencode' | 'codex';

export interface SkillRecord {
  name: string;
  tool: ToolName;
  scope: SkillScope;
  source: string;
  sourceType: string;
  path: string;
  description: string;
  sizeBytes: number;
  lineCount: number;
  installedAt?: string;
  updatedAt?: string;
  localHash: string;
  namespacedId: string;
  skillLockSource?: string;
  skillLockPath?: string;
  skillLockFolderHash?: string;
  pluginVersion?: string;
  pluginCommit?: string;
  pluginMarketplace?: string;
}

export interface UpdateStatus {
  name: string;
  tool: ToolName;
  scope: SkillScope;
  source: string;
  status: 'up-to-date' | 'update-available' | 'cannot-check' | 'rate-limited' | 'repo-not-found' | 'check-failed' | 'manual';
  detail: string;
  localHash?: string;
  remoteHash?: string;
  installedAt?: string;
}

export interface NameCollision {
  skillName: string;
  instances: { namespacedId: string; scope: string }[];
}

export interface ContentOverlap {
  skillA: string;
  skillB: string;
  similarityPct: number;
  sharedKeywords: string[];
}

export interface HealthReport {
  totalCount: number;
  totalBytes: number;
  totalTokens: number;
  pressurePct: number;
  healthScore: number;
  healthLabel: string;
  byScope: Record<string, number>;
  topSkills: { name: string; sizeBytes: number }[];
  recommendations: { priority: 'HIGH' | 'MEDIUM' | 'LOW'; message: string }[];
}

export interface PlanItem {
  action: 'install' | 'remove';
  tool?: ToolName;
  skillName?: string;
  packageRef?: string;
  reason: string;
}

export interface CommandResult {
  ok: boolean;
  action: 'install' | 'remove' | 'replace';
  dryRun: boolean;
  message: string;
  tool?: ToolName;
  details?: Record<string, unknown>;
}
