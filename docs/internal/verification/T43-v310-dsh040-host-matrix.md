# T43（v3.1.0）DSH 0.4.0-alpha.1 适配与宿主版本声明矩阵验证记录

- 任务：用户请求「插件适配 dsh 新版本」。运行宿主为 DSH **0.4.0-alpha.1**（`/vol2/@appdata/Harness/server/0.4.0-alpha.1`），工作区为 `dsh-expert-orchestrator`；基线 `origin/main 81134d7`（3.0.3），工作树另有既有未跟踪评测文档（未纳入本轮提交）。
- 范围：0.4.0-alpha.1 升级指南影响面、宿主插件/子代理/工具/系统提示/Remote/客户端 API 核对、版本声明、预设组合清理、客户端服务键与工具枚举回退、静态 semver 矩阵与自测。
- 验证日期：2026-12-24。

## 一、结论

- **版本声明**：`engines.dsh` 与 `@deepseek-ai/dsh-tools` / `@deepseek-ai/dsh-typert-protocol` peer 追加 `>=0.4.0-alpha.1 <0.5.0-0`；静态矩阵 **19/19 行通过**（exit 0，包含 0.4.0-alpha.1 / 0.4.0-rc.1 / 0.4.0 命中与 0.4.0-alpha.0 / 0.4.1-alpha.1 / 0.5.0-alpha.1 落选）。
- **预设组合**：删除 0.4.0 已移除的 `workflow-ptc`、`tool-workflow`、`tool-ralph` 三行与 delegation 组的 `isolate.workflowEngine`，重生成 `cordis.patch.yml`；`tool-subagent` 增加 0.3/0.4 配置键 `modelSelection` / `modelDiscovery`，同时保留 0.2 及更早宿主的 `modelSelectionSettings` / `backgroundMode`（未知键由宿主 Config 丢弃）。
- **API 适配**：客户端 remote 服务键先取 `remote:<ns>`、旧宿主回退 `remote.<ns>`；`dsh.client.inject` 移除 0.4 已不存在的 `@deepseek-ai/dsh-client-runtime`；系统提示花名册守门改读 `context.session`（兼容 `context.agent.session`）；MCP 白名单工具枚举在 `tools.schemas()` 缺失时回退 `tools.getAll()`。
- **自测**：`npm test` 305 tests / 304 pass / 0 fail / 1 skipped（T14 固定路径宿主模块不可用，既有基线）；`node scripts/semver-matrix.mjs` → `MATRIX: 19/19`。

## 二、区间原文（v3.1.0）

```
engines.dsh          = ">=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0"
peer dsh-tools       = ">=0.1.6-alpha.1 <0.1.7-0 || >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.4.0-alpha.1 <0.5.0-0"
peer typert-protocol = ">=0.2.0-rc.1 <0.3.0-0 || >=0.4.0-alpha.1 <0.5.0-0"
```

相对 3.0.3：engines / dsh-tools peer / typert-protocol peer 各追加 0.4 分支。0.3.x 在 dsh-tools peer 仍留空（3.0.3 既有状态，本轮不扩大改动面）；`0.4.0-alpha.1` 为实测运行版本原样下界。

## 三、矩阵实测输出（2026-12-24，exit 0）

```
engines.dsh      = ">=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0"
peer dsh-tools   = ">=0.1.6-alpha.1 <0.1.7-0 || >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.4.0-alpha.1 <0.5.0-0"

version          engines  peer    note
0.1.6-alpha.1    false   true    PASS  peer-only 0.1.6-alpha line (kept since 2.5.1)
0.1.7-alpha.1    false   false   PASS  negative: alpha.1 < alpha.2 on the same tuple
0.1.7-alpha.2    true    true    PASS  old-generation host (verified generation)
0.2.0-rc.1       true    true    PASS  rc branch appended in 2.5.4
0.2.1-alpha.1    true    true    PASS  long-running host line
0.2.1            true    true    PASS  stable within >=0.2.1-0
0.2.2-alpha.1    true    true    PASS  0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3
0.2.2-rc.2       true    true    PASS  0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3
0.2.3-alpha.3    true    true    PASS  0.2.3 tuple branch >=0.2.3-0 <0.3.0-0 — newly declared in 3.0.3
0.3.0-rc.1       true    false   PASS  engines: >=0.3.0-alpha.1 floor; peer: no 0.3.x branch
0.3.0-rc.2       true    false   PASS  engines: within >=0.3.0-alpha.1 <0.4.0-0; peer unchanged
0.3.0            true    false   PASS  engines: stable within >=0.3.0-alpha.1 <0.4.0-0; peer 0.3.x undeclared
0.3.1-alpha.1    false   false   PASS  negative (known limitation): comparator (0,3,0), candidate (0,3,1)
0.4.0-alpha.0    false   false   PASS  negative: alpha.0 < alpha.1 on the same tuple
0.4.0-alpha.1    true    true    PASS  0.4.0-alpha.1 tuple branch appended in 3.1.0 — running host
0.4.0-rc.1       true    true    PASS  0.4.0 tuple branch appended in 3.1.0 — includes rc prereleases
0.4.0            true    true    PASS  0.4.0 stable within >=0.4.0-alpha.1 <0.5.0-0
0.4.1-alpha.1    false   false   PASS  negative (known limitation): comparator (0,4,0), candidate (0,4,1)
0.5.0-alpha.1    false   false   PASS  negative: excluded by the <0.5.0-0 upper bound
MATRIX: 19/19
```

## 四、0.4.0 宿主契约核对（源码 / d.ts 证据）

- 升级指南（`dsh/docs/upgrade-guide/versions/v0.4.0-alpha.1/`，11 项）与 0.3.0-rc.4 指南逐项核对；插件实际命中的 0.4 项：`cordis-associate-colon`（关联服务键分隔符）、`subagent-parent-options`（未使用）、`subagent-results`（未使用 `outputSchema`）、`tool-registry-selector`（未使用 `dsh-agent-tool-presentation`）。指南 `workflow-ralph-removal` 为 0.3 期移除，本插件预设仍引用相关包，本轮清理。
- 缺失包（0.4 安装树）：`dsh-tool-ralph`、`dsh-tool-workflow`、`dsh-workflow-ptc`；`@deepseek-ai/dsh-client-runtime` 亦不存在；`dsh-tool-subagent-control` 不再导出 `./list-agents`（预设中的门控行仍会自行停用）。
- 子代理：`startActivation` / `sendMessage` / `subagent/end` 载荷与激活 spec 同形；`SubagentCapabilities` 为 `{agentOptions, agentPreset, depthLimit}`；spawn provider `{agentOptions:true, agentPreset:true, depthLimit:true}`、`continuable:true`；fork provider 仍无 preset/persona 通道（现宿主默认通道为 spawn）。
- 系统提示：`systemPrompt.section()` 签名未变；`AssembleContext` 在 0.3/0.4 均为 `{session?, scope?, signal?}`，本轮修正花名册守门读取 `context.session`。
- 工具：`ToolsService` 在 0.3/0.4 均无 `schemas()`，有 `getAll(scope?)`；`expandMcpWhitelistDeny` 增加 `getAll()` 回退（`hostRestrictableNames` 仍只信 `schemas()`，因 `getAll` 无法区分 own/generation 层，避免把不可 restrict 的名字放入 toolFilter）。
- 客户端：0.4 `dsh-client-modules` 对 `dsh.client.inject` 中缺失的包静默跳过，但仍清理 `dsh-client-runtime`；`remote:<ns>` 为 0.4 新键，0.3.0-rc.4 Cordis 4.2.1 只认点号，故保留点号回退。Tag 的 `title` 与 Input 的 `className` 落在 wrapper 上在 0.3/0.4 组件中均同形（既有 UI 细节，非 0.4 回归，本轮不改）。

## 五、验证边界与待补测

- 本轮为静态声明 + 源码/d.ts 契约 + 静态矩阵 + 自测验证。**尚未在 0.4.0 实例中重装本地插件并重启验证**（当前 GUI 实例仍挂载 profile 中已安装的 3.0.3，引擎拒载）；宿主运行态项（bundle 挂载、预设选择器出现、summon 工具注册、客户端三贡献）待发布/重装后由用户重启宿主补测。
- `dsh.plugin.json` 的消费方不在 0.4.0 安装树内，schema 是否变更无法从已装包取证；本地部署路径沿用既有 `resolvePresetTargetDir` 约定。
