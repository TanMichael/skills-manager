# Skills Manager (`mgr-skills`) - AI Agent 技能管理工具

`mgr-skills` 是一个用于管理当前电脑上 AI agent skills 的工具包。

它可以帮助你盘点、分析、检查更新、升级、安装、删除和替换 Claude Code、OpenCode、Codex 使用的 skills。你可以用两种方式使用它：

- 直接在命令行调用
- 安装本仓库提供的 agent skills，让大模型调用这些工具来帮你分析和执行

## 为什么需要它

随着 AI 编程助手的 skill 生态变多，用户会从 GitHub 仓库、插件市场、本地目录安装各种 skills。时间一长，就很难回答这些基础问题：

- 我到底装了哪些 skills？
- 哪个工具能看到哪个 skill？
- 有没有重复、冲突或过期？
- 是否有 skills 占用了过多上下文？
- 哪些 skills 可以更新？
- 哪些应该安装、删除或替换？

`mgr-skills` 提供的是一套先读取、先分析、先确认，再执行的工具包。

## 你可以用它做什么

| 目标 | 命令或 skill |
|------|-------------|
| 查看当前安装了哪些 skills | `mgr-skills list` |
| 查看整体健康状态和上下文影响 | `mgr-skills report` |
| 查找冲突、重叠、过期和过大的 skills | `mgr-skills analyze` |
| 只读检查可用更新 | `mgr-skills check` |
| 经确认后升级 GitHub 来源 skills | `mgr-skills upgrade` |
| 安装、删除或替换 skills | `mgr-skills install/remove/replace` |
| 让 agent 抓取热门候选 skills | `skills/skill-catalog-researcher` |
| 让 agent 对比候选和本机已装 skills | `skills/skill-replacement-advisor` |
| 让 agent 完成推荐、分析、dry-run 规划的端到端流程 | `skills/skill-recommendation-orchestrator` |

## 快速开始

```bash
npm install
npm run build
node bin/mgr-skills.js list
```

如果希望本机直接使用 `mgr-skills` 命令，可以 link 到当前环境：

```bash
npm link
mgr-skills list
```

兼容别名：

```bash
skl-mgr list
```

开发时也可以直接运行 TypeScript：

```bash
npm run dev -- list
```

## 常见任务

### 盘点已安装 Skills

```bash
mgr-skills list
mgr-skills list --tool codex
mgr-skills list --group-by-tool
mgr-skills list --json
```

### 分析健康状态和冲突

```bash
mgr-skills analyze
mgr-skills analyze --tool claude
mgr-skills analyze --json
mgr-skills report
mgr-skills report --tool codex
```

`analyze` 关注名称冲突、内容重叠、过期 skills 和过大 skills。`report` 会给出更整体的健康状态，包括上下文压力和建议。

### 检查更新和升级

```bash
mgr-skills check
mgr-skills check --tool claude
mgr-skills check --json
mgr-skills upgrade
mgr-skills upgrade --tool claude
mgr-skills upgrade find-skills
```

`check` 是只读操作。`upgrade` 会要求确认，目前对记录在 `~/.agents/.skill-lock.json` 的 GitHub 来源 skills 支持最完整。

### 安装、删除、替换

```bash
mgr-skills install vercel-labs/skills
mgr-skills install vercel-labs/skills --skill find-skills
mgr-skills remove find-skills --dry-run
mgr-skills replace find-skills openai/skills --dry-run
mgr-skills replace find-skills openai/skills --apply
```

给 agent 编排时，优先使用 JSON 和 dry-run：

```bash
mgr-skills install vercel-labs/skills --json --dry-run
mgr-skills remove find-skills --json --dry-run
mgr-skills replace find-skills openai/skills --json --dry-run
```

`install` 封装 `npx skills add`。`remove` 封装 `npx skills remove`。`replace` 会生成两步替换计划，只有传入 `--apply` 时才会执行。

## 让 Agent 使用

本仓库包含可安装的 skills，让 Codex、Claude Code、OpenCode 或其他兼容 agent 可以把 `mgr-skills` 当作工具来调用。

### 根 Skill

当你希望 agent 能调用主要 `mgr-skills` 命令时，安装根目录的 skill：

```bash
mkdir -p ~/.codex/skills/mgr-skills
cp SKILL.md ~/.codex/skills/mgr-skills/SKILL.md
```

Claude Code：

```bash
mkdir -p ~/.claude/skills/mgr-skills
cp SKILL.md ~/.claude/skills/mgr-skills/SKILL.md
```

OpenCode：

```bash
mkdir -p ~/.config/opencode/skills/mgr-skills
cp SKILL.md ~/.config/opencode/skills/mgr-skills/SKILL.md
```

### 内置工作流 Skills

内置 skills 位于 [`skills/`](./skills)。需要哪个工作流，就安装对应的完整目录：

```bash
# Codex
cp -R skills/skill-recommendation-orchestrator ~/.codex/skills/

# Claude Code
cp -R skills/skill-recommendation-orchestrator ~/.claude/skills/

# OpenCode
cp -R skills/skill-recommendation-orchestrator ~/.config/opencode/skills/
```

当前内置 skills：

| Skill | 使用场景 |
|-------|----------|
| `skill-catalog-researcher` | 让 agent 研究热门或相关的外部 skill 候选 |
| `skill-replacement-advisor` | 让 agent 对比候选和本机已安装 skills，并给出保留、删除、替换建议 |
| `skill-recommendation-orchestrator` | 让 agent 完成端到端推荐流程，包括 dry-run 安装、删除、替换计划 |

## 支持的工具和扫描路径

| 工具 | Skills | Plugins | 说明 |
|------|--------|---------|------|
| Claude Code | `~/.claude/skills/` | `~/.claude/plugins/cache/` | 同时扫描 `~/.claude/rules/`，以及来自 `~/.agents/.skill-lock.json` 的 GitHub 来源 skills |
| OpenCode | `~/.config/opencode/skills/` | 暂未一等支持 | 当前主要支持已安装 skill 发现 |
| Codex | `~/.codex/skills/` | `~/.codex/plugins/cache/` | 包括 `.system` skills 和插件缓存 skills |

## 能力和限制

- GitHub 来源 skills 会通过本地记录的 skill folder hash 与上游 GitHub tree 对比。
- Claude plugin skills 会在 marketplace 元数据暴露 GitHub repo 时尽力检查。
- Codex plugin 检查会读取 `~/.codex/config.toml`，并在可能时回退到 `.codex-plugin/plugin.json` 的 repository 元数据。
- 如果能识别插件在仓库中的相对路径，会比较插件子目录，而不是只比较整个仓库 HEAD。
- 手动、本地和规则类 skills 会进入盘点和分析，但当前不支持自动升级。
- 在网络受限环境中，远程 GitHub 检查可能显示为 `check-failed`。

## 命令参考

```bash
mgr-skills install [options] <packageRef>
mgr-skills remove [options] <skillName>
mgr-skills replace [options] <currentSkill> <packageRef>
mgr-skills list [options] [scope]
mgr-skills check [options]
mgr-skills upgrade [options] [skill]
mgr-skills analyze [options]
mgr-skills report [options]
```

常用选项：

| 选项 | 适用命令 | 作用 |
|------|----------|------|
| `--tool <claude|opencode|codex>` | 多数命令 | 过滤或提示目标工具 |
| `--json` | 多数命令 | 输出机器可读 JSON，适合 agent 使用 |
| `--dry-run` | install/remove/replace | 只展示计划，不修改本机状态 |
| `--apply` | replace | 经确认后执行替换 |
| `--skill <name>` | install/replace | 指定 package 中的某个 skill |
| `--group-by-tool` | list | 按 Claude Code、OpenCode、Codex 分组 |

## 运行要求

- Node.js 20+ LTS
- npm
- 可选：`MGR_SKILLS_GITHUB_TOKEN` 或 `GITHUB_TOKEN`，用于提高 GitHub API 限额

## GitHub Token 设置

远程更新检查会调用 GitHub API。没有 token 时，GitHub 对匿名请求的限额较低。如果你要检查较多 skills 或插件仓库，建议设置 `MGR_SKILLS_GITHUB_TOKEN` 或 `GITHUB_TOKEN`。

可以在 GitHub 设置里创建 token。对于公开 skill 仓库，只需要 public repository 读权限。如果要检查私有 skill 仓库，则需要给对应仓库读权限。

zsh/macOS 持久化设置：

```bash
echo 'export MGR_SKILLS_GITHUB_TOKEN=ghp_your_token_here' >> ~/.zshrc
source ~/.zshrc
```

bash 持久化设置：

```bash
echo 'export MGR_SKILLS_GITHUB_TOKEN=ghp_your_token_here' >> ~/.bashrc
source ~/.bashrc
```

Windows PowerShell 持久化设置：

```powershell
[Environment]::SetEnvironmentVariable("MGR_SKILLS_GITHUB_TOKEN", "ghp_your_token_here", "User")
```

不要把真实 token 提交到仓库。`.env` 只适合本地实验，且已经被 git ignore。

## 项目结构

```text
mgr_skills/
├── bin/                        # CLI 入口
├── src/                        # TypeScript 源码
│   ├── cli.ts                  # commander CLI 配置
│   ├── commands/               # 命令实现
│   ├── core/                   # 发现、更新检查、共享类型
│   └── utils/                  # 输出工具
├── skills/                     # 给 agent 安装的内置 skills
├── SKILL.md                    # 本工具包的根 agent skill
├── README.md
├── README-zh.md
├── package.json
└── tsconfig.json
```
