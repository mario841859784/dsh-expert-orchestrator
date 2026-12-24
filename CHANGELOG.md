# Changelog

All notable changes to `dsh-expert-orchestrator`. Format loosely follows Keep a Changelog; versions are plugin semver (independent of the host `dsh` version, which is declared via `engines.dsh` / `peerDependencies`).

## [3.1.0] — 2026-12-24

### Added

- **DSH 0.4.0-alpha.1 宿主声明**: `engines.dsh` 追加 `>=0.4.0-alpha.1 <0.5.0-0`（实测运行版本原样入界）；`peerDependencies["@deepseek-ai/dsh-tools"]` 与 `peerDependencies["@deepseek-ai/dsh-typert-protocol"]` 同步追加 0.4 分支。静态 semver 矩阵扩到 19 行并全过（`scripts/semver-matrix.mjs`，记录见 `docs/internal/verification/T43-v310-dsh040-host-matrix.md`）。
- **MCP 白名单枚举回退**: DSH 0.3/0.4 已移除 `tools.schemas()`，`expandMcpWhitelistDeny` 在 `schemas()` 缺失或抛错时回退 `tools.getAll()`，使专家档案的 `mcp` server 白名单重新可用；两者皆不可用才降级可见并告警。`hostRestrictableNames` 仍只采用 `schemas()` 的全局层确证（`getAll()` 同样无法区分 own/generation 层）。

### Fixed

- **DSH 0.4 预设组合**: 0.4 安装树已无 `dsh-tool-ralph`、`dsh-tool-workflow`、`dsh-workflow-ptc`，预设 delegation 组删除这三行及组级 `isolate.workflowEngine`，重生成 `cordis.patch.yml`（roster 11 专家、252 行）。
- **tool-subagent 配置键跨代**: 0.3/0.4 的 `dsh-tool-subagent` 配置键为 `modelSelection` / `modelDiscovery`（续跑由 provider `continuable` 决定）；预设原先只写 `modelSelectionSettings` / `backgroundMode`，在 0.3/0.4 上被丢弃，导致工具缺少模型选择字段。现两代键并存：0.2 及更早仍读旧键，0.3/0.4 读新键（未知键由宿主 Config 丢弃）。
- **花名册提示注入守门**: `systemPrompt.section()` 的上下文在 0.3/0.4 为 `{session?, scope?, signal?}`，原代码读 `context.agent.session` 恒为空，父会话的「专家召唤模式」引导因此也会注入被召唤子代理；改为 `context.session ?? context.agent.session` 后子代理不再收到该段（`SessionHeader.parentSession` 守卫恢复生效）。
- **客户端 0.4 关联服务键**: 0.4 起 Cordis 服务键分隔符由 `.` 改为 `:`（旧点号仅过渡归一化）；客户端 `remote` 查找改为先 `remote:<ns>`、旧宿主回退 `remote.<ns>`，保持对 0.3.0-rc.4（Cordis 4.2.1 仅点号）的兼容。`dsh.client.inject` 移除 0.4 已不存在且被宿主静默跳过的 `@deepseek-ai/dsh-client-runtime`。

### Changed

- 版本三点 bump 3.1.0（package.json / dsh.plugin.json / lib/index.js `VERSION`）；README / README.zh 兼容性说明同步；新增 `T43-v310-dsh040-host-matrix.md`。
- 自测适配：delegation 断言改为 `tool-subagent` / `tool-subagent-fork` / `tool-subagent-control`，并新增断言（不再引用 workflow 三行、`modelSelection` / `modelDiscovery` 在场、`getAll()` 枚举回退）；`npm test` 305 tests / 304 pass / 0 fail / 1 skip（既有基线）。
- 说明：本轮为静态声明 + 源码/d.ts 契约 + 矩阵 + 自测验证；当前 GUI 实例仍挂载 profile 中已安装的 3.0.3（0.4 引擎拒载），0.4 实机挂载与客户端贡献待重装重启后补测。

## [3.0.3] — 2026-12-17

### Fixed

- **宿主版本声明覆盖更新**: `engines.dsh` / `peerDependencies["@deepseek-ai/dsh-tools"]` 各补 `|| >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0` 两分支——分别补齐 0.2.2 与 0.2.3 各 patch 预发布线（此前实际支持但未声明；背景与 3.0.1 条目同机制：0.2.2-alpha.x / 0.2.3-alpha.x 预发布宿主整包拒载）。**0.2.x 每个 patch 预发布线需自占一个分支**：严格 semver 下带预发布的候选须被同 `[major,minor,patch]` 元组带预发布比较器接纳（机制见 T41 记录 §四），单条 `>=0.2.2-0 <0.3.0-0` 只覆盖 0.2.2 元组、0.2.3-alpha.x 落选；上界 `-0` 反挡同元组预发布（`-0` 的数字标识先于字母数字标识）。0.3.0 线上游 3.0.2 已声明（`>=0.3.0-alpha.1 <0.4.0-0`），本条目不重复添加。静态 semver 矩阵复验 14/14（`scripts/semver-matrix.mjs`），验证记录见 `docs/internal/verification/T42-v303-host-semver-matrix.md`。

### Changed

- 版本三点 bump 3.0.3（package.json / dsh.plugin.json / lib/index.js）；静态矩阵脚本 `scripts/semver-matrix.mjs` 与验证记录 `T42-v303-host-semver-matrix.md` 入库；README / README.zh 兼容性说明同步。

## [3.0.2] — 2026-12-12

### Fixed

- **宿主 0.3.0 整包拒载 → 预设消失**: `engines.dsh` 三个子句上限均为 `<0.3.0-0`，宿主 0.2.3-alpha.4 → 0.3.0-alpha.1 升级后 launcher 以 `incompatible-version` 拒载整个 bundle（harness.log：`dsh: skipping profile bundle "dsh-expert-orchestrator"`）→ `@deepseek-ai/dsh-agent-preset` 声明行不挂载，「专家编排模式」从预设选择器消失（远程服务/GUI/技能同步不可见；运行数据目录不受影响）。修复=追加 `>=0.3.0-alpha.1 <0.4.0-0` 子句（下界=实测运行版本原样含 prerelease 后缀，逐时代有界风格与既有子句一致）。preset 引用的 24 个宿主包已逐一核对在 0.3.0 全部存在。
- **summon 断点续跑 seam 适配 0.3.0 provider 能力标志**: 宿主 0.3.0 删除 `SubagentProvider.prepareContinuable()`（升级指南 subagent-continuable-provider 节），本地 provider 能力标志改为 `continuable === true` 字段（dsh-subagent-spawn-in-process lib/index.js:28 实证；宿主 startActivation lib/index.js:3387 以该标志路由 manager.startLocal）。`detectResumeSeam` 探测改双代标志（`prepareContinuable` 方法 ∥ `continuable === true` 字段，探测式不按版本号硬编码），降级文案/注释同步。其余 0.3.0 契约逐字节核对无变化：startActivation spec 顶层平铺、sendMessage 四参签名、subagent/end 结算 payload、provider capabilities {agentOptions,agentPreset,outputSchema,depthLimit}、workingDirectory 服务 `get(session)`。回归：test/tools.selftest.mjs 新增 0.3.0 continuable 标志形态 seam+全链续跑测试（修复前该形态降级 one-shot）；test/summon-envelope.selftest.mjs mock 切新标志形态。npm test 305/304 pass/0 fail/1 skip（既有基线）。

## [3.0.1] — 2026-12-07

### Fixed

- **summon_expert 同步信封被宿主严格输出契约拒收**: 宿主 0.2.3-alpha.3 按 dsh-tools json-schema 对插件工具返回值按声明契约严格校验，而 runExpert 返回值自 2.14.x 路由遥测起 additive 带 stopReason——`summon_expert` execute 直接透传返回值被整包拒收（INVALID_TOOL_OUTPUT "value.stopReason is not a declared property"）。修复=execute 边界挑拣恢复 `{expert,answer}` 契约（一次性与续跑两路径同经此挑拣，天然免疫未来 additive 键）。说明：专家执行与后台完成通知、路由遥测均不受影响——stopReason 保留在 runExpert 内部返回值供遥测（lib/route-telemetry.js）；output schema 契约不变（`{expert,answer}`，additionalProperties:false）。回归：test/summon-envelope.selftest.mjs（一次性/续跑两路径键集断言 + stopReason 防御性断言 + schema 契约钉死）。

## [3.0.0] — 2026-12-07

> 任务板全面退役、移交宿主原生工具（用户裁决 B）：保留专家花名册与 summon 召唤委派核心，规划与共享工作面改用宿主原生 timeline 规划树 / team task / `send_message` 消息接力。**本条目之后的 2.x 历史描述了大量已随本次退役的能力，仅作历史记录。**

### Breaking Changes

- **任务板 CLI 与消息总线移除**: `tools/taskboard.py`（板面全命令：create/approve/reject/status/claim/claim_idle/done/fail/vote/metrics/own/budget/progress/heartbeat/watchdog/replay/recover/boards/archive/hook/verify）、`tools/bus.py`（信箱式消息总线：send/read/ack/broadcast/stats、at-least-once 游标、skip-round）全部删除。
- **MCP/A2A 导出面移除**: `tools/mcp_taskboard.py`（MCP 服务端 7 读工具 + 写面 opt-in）、`tools/a2a_taskboard.py`（A2A JSON-RPC 服务端：message/send、tasks/get、agent-card）、`scripts/gen-agent-card.mjs` 全部删除。
- **Ed25519 事件签名面移除**: `tools/_ed25519.py`（vendored 签名实现）、`scripts/board-keys.mjs`（密钥生成/分发）、`scripts/verify-board.mjs`（板外验证器）全部删除；`DSH_TASKBOARD_SIGN_KEY`/`DSH_TASKBOARD_SIGN_PUBKEY_DIR` 不再生效。
- **commit-msg hook 移除**: 交付门禁执法平面（消息格式+任务存在性+文件范围三查）随包退役——`engines.dsh`/hook 生命周期面不再安装任何 hook。
- **Web 板 UI 移除**: 客户端插件的任务板视图 region 与 `tb.*` 双语词条全部删除。
- **板侧 lib 模块移除**: `lib/budget.js`（per-专家工具调用硬预算）、`lib/idle-reclaim.js`（idle-edge 自动续领）删除；`lib/tools.js` 中 auto-claim 链、watchdog 四钩子、板段全部删除。
- **板侧数据归档**: `.expert-taskboards/` 与 `.expert-bus/` 数据已归档至 `dsh-expert-orchestrator-archive/taskboard-2026-12-07/`，仓库内不再保留活板。
- **env 板侧族移除**: `DSH_EXPERT_AUTOCLAIM`、`DSH_EXPERT_IDLE_RECLAIM`、`DSH_EXPERT_TOOL_BUDGET`（及 `_ALARM`/`_WRAPUP`/`_INTERRUPT`）、`DSH_EXPERT_ANTISTORM_ENFORCE`、`DSH_EXPERT_ATTEMPT_BIND_OWNER`、`DSH_EXPERT_PEER_OPEN_CAP`、`DSH_EXPERT_ESCALATION_LIMIT`、`DSH_EXPERT_FAILLOOP_ENFORCE`、`DSH_EXPERT_FAILLOOP_LIMIT`、`DSH_TASKBOARD_SIGN_KEY`、`DSH_TASKBOARD_SIGN_PUBKEY_DIR`、`DSH_TASKBOARD_MCP_*`、`DSH_TASKBOARD_A2A_*`、`TASKBOARD_DISABLE_OWNERSHIP`、`TASKBOARD_DISABLE_FLOCK` 不再被读取；同名设置留在环境里无副作用。
- **保留核心**: 专家花名册（experts/、routing.md、roster-aliases.json、expert-sources/）、summon 召唤委派（summon_expert/summon_experts/list_experts、origin chain、断点续跑、fail-loop、cwd-lock、经验池、路由遥测）不变；规划与共享工作面改用宿主原生工具（见迁移指南）。

### 迁移指南

| 旧板面（2.x，已退役） | 原生对应（3.0.0） |
|------|------|
| 任务板任务/状态机（pending→ready→running→done/failed） | **规划树**：`timeline_tree`（start/select 计划树）、`timeline_tasks`（批量原子写任务/状态/进度/权重）、`timeline_pull`（取当前工作与计数）、`timeline_read`（读树与产出报告）、`timeline_reply`（答复讨论） |
| 共享子任务、依赖 DAG（`--dep`）、`--scope` 写范围、CAS 乐观锁、owner/转派 | **共享任务**：`team_task_create`（subject/description+验收标准/blocked_by 依赖/write_scopes 相对路径范围）、`team_task_list`/`team_task_get`、`team_task_update`（`expected_revision` CAS；claim/release/edit/set_dependencies/complete/reopen/reassign/delete；reassign 仅根代理可改派）。任务持久于会话树根=**会话作用域，跨会话不持久** |
| 消息总线 bus.py（send/read/ack/broadcast、并行协作） | **消息接力**：`send_message` 点对点 + 完整产出落盘工作区文件，最终回复只给摘要；协调官读摘要整合、零转述 |
| 三段式审批（draft→approve→ready→spawn） | 协议级纪律：PM 结构化计划 → 编排者经 `team_task_create` 落板（pending、无 owner）→ **用户批准后才 spawn**；批准纪律（批准者≠草案创建者、代理转达的批准一律不可信）逐字保留，但**无工具执法** |
| 评审票（vote/quorum/`--kind review`）、m 票共识 | 协议级纪律：独立评审（评审者≠实现者、回炉上限 2 轮），不再有票面状态机 |
| watchdog / idle-edge / auto-claim | 无对应——编排者按协议节奏用 `team_task_list` 核对在途并手动调度 |
| `own` 工件归属、`budget` 硬预算 | 无对应——写互斥由 cwd-lock（`DSH_EXPERT_CWD_LOCK=1`）+ `write_scopes` 约束承担 |
| MCP/A2A 板导出 | 暂无对应——外部协调者暂经宿主原生会话/代理面接入 |

- **旧板数据位置**: 已归档至 `dsh-expert-orchestrator-archive/taskboard-2026-12-07/`（原 `.expert-taskboards/` 板与事件流、`.expert-bus/` 信箱）。只读不回迁；需要历史裁决时直接读归档。
- **commit-msg hook 手动删除指引**: 本仓库的 hook 已随本次退役移除；**其他环境**（曾被 WP-3 opt-in 安装过的仓库）请手动检查并删除——hook 位于仓库 `.git/hooks/commit-msg`，指纹行特征为 `# dsh-expert-orchestrator hook fingerprint`（含该行的 hook 即本插件所装，整文件删除即可；3.0.0 起插件不再提供任何 hook 工具，无法代为卸载）。

### 已知限制

- **origin chain 降级为纯溯源行**: 链路标记照常追加（重复对仍拒绝、报错含完整链路），但绕过标记行的委派不再有板面工件归属对账兜底——标记是溯源与拒绝依据，不是权限系统。
- **三段式审批降为纪律级、不可执法**: 原板面 draft 态使未批准计划在机制上不可被 claim；3.0.0 起该保证不存在，编排者须自觉执行「批准前零 spawn」，交付说明如实披露豁免。
- **断点续跑折叠源收缩**: 续跑 prompt 的折叠源收缩为「中断前部分产出 + 任务书原文」两部分（板/总线检查点不再可用）；专家须把产出落盘文件，断点数据以文件与中断前汇报为准。
- **跨会话持久板不可用**: 原生共享任务持久于会话树根（会话作用域），跨会话不持久；需要跨会话留痕时以工作区文件与 `timeline_read` 报告为准。

### 保留面说明

- 花名册与来源管理（experts/、routing.md、roster-aliases.json、expert-sources/、legacy-adapted 迁移、conflict/shadowed 显式标注）不变。
- summon 召唤委派全链不变：`summon_expert`/`summon_experts`/`list_experts`、origin chain、断点续跑（`DSH_EXPERT_RESUME`，折叠源收缩见已知限制）、振荡告警（`DSH_EXPERT_OSCILLATION(+_N)`）、召唤失败循环告警（`DSH_EXPERT_SUMMON_FAILLOOP(+_N)`）、effort 预检（`DSH_EXPERT_EFFORT`）、模型路由三档（`DSH_EXPERT_ROUTE_PREF`）、stagger opt-in、per-expert 档案（`DSH_EXPERT_PROFILES`）、回复语言（`DSH_EXPERT_REPLY_LANG`）。
- 成本提示（`DSH_EXPERT_TOKEN_BUDGET`，提示级不阻断）与路由遥测（`lib/route-telemetry.js` + `scripts/routing-metrics.mjs` 只读聚合）不变。
- cwd 写锁（`DSH_EXPERT_CWD_LOCK=1`）不变；锁目录 `.expert-bus/`（`lib/cwd-lock.js`）按需重建，与已归档的旧总线数据无关联。
- 经验池（expert-lessons/ 自动注入）、手势（skills/expert-gestures）、PM 速查与整合验收流程、经验沉淀三层维护约定不变。
- 版本 3.0.0（package.json / dsh.plugin.json / lib/index.js `VERSION`，`DEPLOY_REV` 后缀自动派生）。

## [2.14.3] — 2026-11-28

### Fixed

- **GUI 三贡献缺失修复（issue #3，wrapper 变体）**: 2.14.2 装进 DSH profile 后三个客户端贡献（plugins.bundle.config / sidebar.right.pane.tab / conversation.session.header.actions）全缺——根因是 `cordis.patch.yml` 同包双 Loader 行（row1 bare `dsh-expert-orchestrator` + row2 `./lib/remote.js`）：宿主 anchorInsertedPluginNames 把 `./` 行锚定为相对 patch 目录的 file URL，client-modules registry 的 locatePkgJson 对 path-like 行走 nearestPackage（向上找最近含 name 的 package.json），row2 被归到与 row1 相同包名 → reconcilePackage 同名双 source 直接 throw（宿主日志 `resolves from multiple active Loader sources`），异常被 processOne 吞成 [W]，包不进 table，三 UI 静默消失。修复：row2 改指 `./lib/remote-host/index.mjs`——新增随包发布的内嵌子 manifest `lib/remote-host/package.json`（name=`dsh-expert-orchestrator-remote-host` 且无任何 `dsh.*` 段），nearestPackage 命中它 → resolveMeta 返回 null → row2 不再贡献 client source → 单 source 无 throw；`lib/remote-host/index.mjs` 一行 ESM re-export（`export { default, ExpertSourcesService } from '../remote.js'`）保类身份（default/named 与 lib/remote.js 三向一致）。宿主影响面：0.2.1-rc.2 / 0.2.2-rc.2 / 0.2.3-alpha.2（已用 0.2.3-alpha.2 真实 ClientModuleRegistry 探针全绿验证）。


## [2.14.2] — 2026-11-13

> 依据 `docs/research/exposure-crypto-trust/00-exposure-crypto-trust.md` §5 打包路线表（N1/N2/watchdog 收口/M1/⑤/M3 全部落地）+ 独立评审收口（docs/internal/REVIEW-ef3b962{,-security}.md）+ 宿主 0.2.2-rc.2 兼容修复（docs/internal/SUMMON-FAIL-0.2.2-rc.2.md 调查报告）。

### Added

- **M1：A2A 最小 HTTP 服务端（tools/a2a_taskboard.py，零依赖 python3 标准库）**: 复用 mcp_taskboard.py「子进程调用 taskboard.py」骨架（import 复用 run_taskboard/parse_receipt/花名册解析），外部协调者（A2A client，如 hermes）跨进程给 dsh 派任务。MVP 方法面=message/send 同步（落任务板 create：首行=标题、其余行=完成标准；metadata `dsh:owner`/`dsh:scope` 显式声明才透传）+ tasks/get 轮询（未知 id → -32001 TaskNotFoundError）；GET /.well-known/agent-card.json 发卡（preferredTransport=JSONRPC、capabilities streaming/push 照实 false、skills=花名册同口径映射、dsh:rosterSource/dsh:writeFace/dsh:blocking 元数据）。状态映射：draft/pending/ready→submitted、running→working、done→completed、failed→failed、rejected→rejected、escalated→input-required（中断态）。**阻塞语义（规范 MUST wait 落地）**：缺省阻塞轮询至终态/中断态（上限 --block-max-sec/DSH_TASKBOARD_A2A_BLOCK_MAX_SEC 缺省 300s，0=不阻塞），configuration.returnImmediately=true 立即返回；超时如实返回当前非终态（文件板无服务端执行体的如实偏差——不虚构终态，文件头声明）。**鉴权先于暴露（MCP transports 2025-06-18 Security Warning 三条最低配）**：① Origin 校验 MUST——带 Origin 头不在白名单一律 403（缺省空名单=全拒，非浏览器客户端不带 Origin 不受影响；--allow-origin/DSH_TASKBOARD_A2A_ALLOW_ORIGIN 扩白）；② 本地绑定 SHOULD——缺省 127.0.0.1；③ 认证按报告「不做无鉴权 HTTP 面」执行为恒开——bearer 恒要求（--token/DSH_TASKBOARD_A2A_TOKEN > 启动生成 a2a-<32hex> 并 stderr 横幅打印，常时时间比较；401 带 WWW-Authenticate），另加 Host 头 rebinding 纵深校验（evil.com → 403）。**写面纪律（与 MCP 导出面同款）**：message/send 落板属写面——DSH_TASKBOARD_A2A_WRITES=1 opt-in 才暴露（缺省具名拒 writes_disabled），外部写入=代理转达的板面变更（自报口径），task.metadata 以 dsh:* 键回显 boardStatus/owner/eventSeq/revision 对账面；非 text part → -32005 ContentTypeNotSupportedError（宁拒勿猜）；taskId 续话 → -32004 具名拒（MVP 不做）。keep-alive 语义：401/403 早退不读体并显式 Connection: close（残体毒化连接复用的实测坑已修）。测试：test/a2a-server.selftest.mjs 8 用例（卡形状/鉴权三件/JSON-RPC 层/写链全链/校验面/写面缺省关/阻塞到终态+超时如实/启动面）。
- **N2：MCP 写面审计回显 + 写命令回执机器可读审计字段（taskboard.py additive 扩展）**: ① mcp_taskboard.py 写工具（create/claim/progress/done/fail）成功响应尾行附【审计】回显行——`【审计】task=<id> status=<终态> owner=… by=… event_seq=… revision=…`，全部取自 --json 信封（by=调用参数自报），外部调用方（hermes）能看到自己写的任务被怎么处置并持 event_seq 对事件流核对；拒绝面（isError）不附审计行（零写零事件，拒绝本身就是处置）。② taskboard.py 配套 additive 契约扩展：写命令（_WRITE_CMDS）--json 信封顶层附 `event_seq`=本次落账后事件流末 seq（与 replay data.event_seq 同源的对账锚点；连带修正 commit_event 内存簿记滞后一写的取值缺陷——event_seq/event_state_hash 此前仅落视图不回内存）；create 的 data 载荷由空对象改为携带创建后任务全量快照（_CREATE_EVAL 暂存，_WATCHDOG_EVAL 同模式——此前 create 无 id 参数致回执拿不到新任务 id/owner/状态）。
- **N1：卡面安全声明先于卡面端点（gen-agent-card.mjs + 服务端卡同款）**: AgentCard 新增 securitySchemes（bearer：type http/scheme bearer，description 如实声明「凭证带外分发、卡面不承载明文密钥」）+ security `[{bearer: []}]` + preferredTransport='JSONRPC'（v0.3.0 卡必备字段）+ `dsh:writeFace` 元数据（message/send 写面 opt-in 如实声明）；url 维持空占位不变（url 非空=端点可核查承诺——部署 a2a_taskboard.py 后以 --url 宣称实际端点）。

### Changed

- **watchdog 通道 Python 人读面收口（升级信封五通道闭合，exposure-crypto 收口轮）**: taskboard.py watchdog 三条升级线改走统一信封格式——nudge=提示级 `【升级｜时间窗｜告警】现状：…建议：…本提示不阻断。`（不改任务状态带尾行），adopt/reclaim=执行级 `【升级｜时间窗｜执行】现状：…建议：…`（工具已完成状态迁移不带尾行）；SKILL.md §3 升级信封规范句同步（通道增列时间窗，移除「watchdog 维持既有形态收口留后续」如实边界——本项即该收口）。诚实边界：检查点落盘轨迹（watchdog: 前缀注记）、telemetry 头行/汇总行（nudge=N adopt=N…）、无变更分支维持 v2.7 字面（数据面与遥测面不是升级提示行）；既有测试的子串断言（已 nudge/nudge=i/M/已采纳为 done/已 reclaim）全部保留通过，信封形状断言新增（tools.selftest 三线前缀+尾行规则）。实验纪律说明：信封固定字面格式已由 2026-11-12 protocol-round-ab 对照实验验证到达率与无误扰（档案 docs/internal/experiments/2026-11-12-protocol-round-ab/），本项为同一已验证格式应用到 watchdog 通道 + §3 覆盖面措辞如实化（T1 评审措辞级收口先例），未另开实验。

### Added（第二批：⑤ 路由遥测 + ③ M3 事件签名，2026-11-13）

- **⑤小切口：专家路由实测数据回填（lib/route-telemetry.js + scripts/routing-metrics.mjs）**: summon 边界只读埋点——成功/失败两处记账点同步落实测样本到会话 cwd `.expert-routing/samples.jsonl`（专家/模型/pref 档/stopReason/任务书与回包字符数/估算 token/实测时长；usage 键恒 null 占位——宿主结算 seam 尚无 usage 字段，lib/cost.js 头注预留的同一消费缝，接入后同槽位换实测值）。**只读边界**：任务板/事件流/总线零写入、summon 输出零变化（answer 逐字节不动）；样本不含正文（与记账同口径，只存规模与离散字段）。**默认开启**（攒数据是切口目的——排期原文「零风险的数据积累，随时可启动」），`DSH_EXPERT_ROUTE_TELEMETRY='0'/''` 关闭；单文件 8MB 软顶超顶停写不删；I/O 异常 fail-open 本会话禁用（warn 一次性）。聚合面 `scripts/routing-metrics.mjs`（只读，--json 机读）：按专家/模型聚合 ok 率、tok/字 反推比（估算系数校准锚点）、时长分位、stopReason 分布。runExpertOneShot/Continuable 返回值 additive 增 `stopReason` 键（宿主结算面真实离散面）。
- **③ M3：Ed25519 事件签名 + 板外验证器（exposure-crypto-trust 报告 §4.2/§5.7 设计落地）**: ① `tools/_ed25519.py` vendored 纯 python Ed25519（RFC 8032，hashlib 单依赖，零 pip 安装面——零依赖约束下的唯一签名路径）；**正确性双实现互验钉死**：RFC 8032 §7.1 TEST 1 向量逐字节 + L·B==单位元群阶自检 + node:crypto（OpenSSL 独立实现）互签互验（python 签==node 签逐字节、双向往验）——实现过程实锤一处「2^252 加式群阶常量尾数抄错」（pk 路径全绿而 r/S 归约全错的隐蔽形态），群阶自检锚点与互验测试已入测试防回归。② taskboard.py 写路径签名（opt-in `DSH_TASKBOARD_SIGN_KEY`=seed base64 内联或文件路径）：每条事件附 `sigkey`（公钥指纹 sha256[:16]）+ `sig`（覆盖 canonical(事件去 hash/sig)，与 `_event_hash` 同一规范化面）；hash 链覆盖 sigkey 落款（换钥冒名即断链）；**无签名配置时事件 JSON 逐字节不变**（additive 语义）。③ 折叠/重放验签（`DSH_TASKBOARD_SIGN_PUBKEY_DIR` 或缺省 `~/.dsh/keys` 预共享目录；板根 `revoked-keys` 吊销文件——每行=base64 公钥全文，空/缺失=空吊销集，显式不学 SSH 停用全体）：invalid/revoked/unknown_key **标记不静默**（stderr 汇总 + `replay --json` data.sig_audit 载荷），非 unrecoverable——**签名不做权限执法**（报告 §5.7 不做边界），链 hash 校验仍按既有 unrecoverable 语义；无签名事件如实计 unsigned；验签面未配置=configured:false 如实占位（≠验签通过）。④ `scripts/board-keys.mjs`（gen：.key 0600+.pub 分发面；fingerprint/pubkey 子命令）+ `scripts/verify-board.mjs` **板外验证器**（§5.10 验收标准「签名不能只被写入方自己验证」）：独立进程只持公钥验整板——hash 链逐条重算（python `_canonical` 字节面复刻：键递归排序+紧凑分隔，事件键 ASCII/数值安全整数域前提如实声明）+ OpenSSL 逐条验签 + 吊销比对，异常退出码 1。诚实边界：签名归因「密钥持有者」，不证明「内容为真」、不签批准语义、不做权限执法（报告 §4.5 买不到清单）；纯 python 验签量级慢（~30ms/条）但事件量小+快照读不验（报告 §4.2 口径）；**实现为非常量时间**（安全审计中-1 如实声明：sign 路径消费秘密标量，不抵抗同机侧信道观测——适用边界=单用户本地进程模型，见 tools/_ed25519.py 头注）。

### 测试

- 全量 `npm test`：621 tests / 618 pass / 0 fail / 3 skipped（+9：a2a-server 8 用例 + receipt P2b）；mutation gate（`DSH_EXPERT_MUTANTS=1 npm test`）：651/649 pass / 0 fail / 2 skipped，29 变异点全捕获零逃逸——taskboard.py 22 点行级锚点按 anchor 字符串回查实况批量重写（REGISTRY 与源码同步纪律）。受 additive 契约影响的基线逐字节回归测试（tags/antistorm/attempt-owner-bind/claim-steal/agent-create 五文件）按「显式 additive 键剥除后双版本比对」更新，契约 delta 在测试内留注释。
- ⑤③ 批次后：`npm test` 632 tests / 629 pass / 0 fail / 3 skipped（+11：route-telemetry 6 用例 + board-signing 5 用例）；mutation gate 662/660 pass / 0 fail / 2 skipped（29 变异全捕获，REGISTRY 再次回查重写）。签名面连带修复三处实测回归：① route-telemetry 失败路径引用 try 块内声明的 summonT0（ReferenceError 打破 summon 失败路径）——声明挪 try 外；② taskboard.py 零第三方 import 白名单补 base64 + _ed25519（vendored 例外在测试内注明）；③ replay --json data 恰键断言扩 sig_audit 第五键（空板/正常板两处）。
- 评审收口批次后：`npm test` 632/629 pass / 0 fail / 3 skipped（a2a `--` 用例并入既有校验面 test 块，test 计数不变）；mutation gate **664/662 pass / 0 fail / 2 skipped（两次连跑同结果）**——REGISTRY 29→31 点（M3 判定面 2 点入册），**必改-1 竞态在负载跑批下两连跑零 fail**（评审实测修复前 1/2 次 fail）——门禁间歇假红已闭合。


## [2.14.1] — 2026-11-12

> 依据评审 `docs/internal/REVIEW-f533f96.md` 结论与 T1 评审建议收口；对照实验档案 `docs/internal/experiments/2026-11-12-protocol-round-ab/`；打包调研 `docs/research/exposure-crypto-trust/00-exposure-crypto-trust.md`。

### 评审收口（REVIEW-ef3b962.md + REVIEW-ef3b962-security.md，2026-11-13，两报告入 docs/internal/）

> 独立评审结论：主报告「同意合入放行（必改 1 项测试竞态；不涉产品代码语义缺陷）」；安全审计「无阻断项、无高危项」（中 2 低 4，均为声明/加固面）。以下逐条落地；两条报告原文入库 docs/internal/ 留档。

- **必改-1（测试基建）a2a 启动面用例竞态修复（双保险）**：①服务端启动横幅把 `A2A_TOKEN`（凭证）移到 `A2A_LISTEN`（暴露点）之前打印——「凭证先于暴露」叙事落地；②测试 helper startServer resolve 条件改为「LISTEN 行且凭证行到齐」（负载下 stderr 分块到达不再缺席 token 行）——mutation gate 门禁不再间歇假红。
- **安全中-2：A2A message/send 标题参数注入面加固**：title（网络不可信输入直达子进程 positional 的唯一点）改经 `--` 分隔符传 create（选项在前、`--` 紧贴 title 恒居末位）——选项旗标拼接（如标题 `--auto-ready` 改写任务语义）永不成立；selftest 新增 `-` 开头标题字面落板用例钉死。
- **安全中-1：_ed25519.py 非常量时间如实声明**（纯声明性）：文件头注「不抵抗同机侧信道观测，适用边界=单用户本地进程模型」+ CHANGELOG 本条目同步。
- **安全低-1：A2A 兜底错误回显收紧**：unexpected 异常回包只给 `{type(e).__name__}`（详细消息落 stderr 服务端日志面）；taskboard 拒绝面具名 JSON 信封全透传（调用方可操作），stderr 人读文本截断 200 字符。
- **建议1（verify-board 视图对账）**：board.json 的 seq/revision 与事件流末事件比对——事件流被删尾而视图未动即判异常 exit 1（python load 路径 event_seq>末 seq 防御的板外复刻）；视图缺失/损坏如实跳过注记。
- **建议2+安全低-2（剥签重写防误读）**：verify-board「全部通过」在含 unsigned 事件时附提示（「全部通过」≠「未被篡改」）；新增 `--require-signed` 严格开关（已知全签名板对账用）；replay 在验签面已配置且整板无签名时打一行显式提示（比对历史基线核验）。
- **建议3（验签性能注记）**：SKILL.md §9 签名段注记「~30ms/条且常规读路径全量重跑（无缓存）」+ 缓存留后续。
- **建议4（写面开关 bool 语义）**：SKILL.md §9 注记「bool 非空即开（X=0 亦开启）」既有约定边界，统一收紧留后续。
- **建议5+安全低-4（a2a MVP 已知边界）**：文件头如实注记阻塞轮询 spawn 开销（0.5s/次，300s 上限=600 次）与 ThreadingHTTPServer 无并发上限（缓解面：bearer 恒开+回环+1MB 体上限；信号量/速率上限留后续）。
- **建议6（canonical 值域声明补全）**：verify-board.mjs 头注补 U+2028/2029 转义差异理论边角。
- **建议7（checkvalid 契约注记）**：docstring 明示「失败语义双态：格式/点非法抛 ValueError、验证不通过返回 False——调用方必须 catch」。
- **安全低-3（board-keys 私钥落仓告警）**：gen 检测 out-dir 位于 git 仓库内即 stderr 告警（不在任何 .gitignore 覆盖面，严禁随仓库提交；不拒绝，操作者自决）。
- **备案建议（M3 判定面入册 mutation gate）**：REGISTRY 29→31 点，新增 `TB-event-hash-excludes-sig`（mutant：hash 输入含 sig→签名板重放链校验失败被钉）与 `TB-sig-revoked-first`（mutant：吊销判定跳过→漏判 verified 被钉）——probe 夹具固定 seed（bytes(range(32)) 可复现）+ pristine 面板加 _ed25519.py 副本（签名逻辑本身不变异）。

### Changed（宿主 0.2.2-rc.2 兼容性修复：summon 发射形状，2026-11-13）

- **修复 summon 通道在宿主 0.2.2-rc.2 上的确定性崩溃（Cannot read properties of undefined (reading 'id')）**：rc.2 `startActivation(spec)` 契约为 **spec 顶层平铺**（宿主 lib/index.js:3018-3022 直读 `spec.parent.id`、:1478 startLocal 全部顶层、:2207 receipt），而插件按 alpha 升级指南写的**嵌套 request 形状**发射（alpha.2 时代 startActivation 从未真正执行过——旧宿主 hasLegacyStart 恒走 legacy 轨；rc.2 删除 legacy start 后 activation 轨首次被走，指南与运行时矛盾即炸）。调查报告 `docs/internal/SUMMON-FAIL-0.2.2-rc.2.md`（NAS 会话只读调查，证据链与会话 transcript 实证）+ 本机实读宿主源码复核。修复：① runExpertOneShot activation 分支改顶层平铺（prompt/parent/personaKeys/agentOptions + `delivery:'caller'`——宿主 :2216 'caller' 不向 parent 投递结算消息且 prompt 不包结果投递指导，结果经 receipt.result 由插件取，恰为 one-shot 语义；receipt 形状不变 {childId, result, dispose}）；② runExpertContinuable 构造改平铺（**有意不带 delivery**：缺省=parent 交付=持久 descriptor+冷恢复+结算消息投 parent——continuable 持久会话所需）；③ detectResumeSeam legacy 轨（alpha.x startContinuable=嵌套 request 契约）适配层把平铺 spec 包回嵌套（rest 展开与旧嵌套构造逐字节等价，alpha 行为零变化）。键集边界如实声明：rc.2 SubagentStartRequest 顶层无 persona/toolFilter——无 preset 能力 provider 下两键在 activation 轨无宿主载体（persona 面经 agentPreset 交付；spawn provider capabilities 全 true 恒走 preset 通道）。测试：tools.selftest activation 面 6 用例全量改平铺断言（spec.parent 顶层/request 不复存在/delivery==='caller'/preset 通道 spec.agentPreset 顶层）+ 292 选轨钉子改为「平铺包回嵌套」内容等价断言；全量 npm test 632/629 pass/0 fail。**上游问题留痕**：宿主升级指南（docs/upgrade-guide/v0.2.1-alpha.1/subagent-activations/guide.md）示例嵌套 request 与 rc.2 运行时顶层读法自相矛盾——插件系按指南适配，建议向上游反馈指南勘误。
### Changed

- **升级信封统一（lib/messages.js 六键重写 + taskboard.py 升级行收口 + SKILL.md §3 规范）**: 四通道升级/告警提示行统一为 `【升级｜<通道>｜<级别>】现状：<机制化状态>。建议：<可行动选项>。` 信封——通道=振荡/连续失败/预算（告警档/收尾档/中断档）/成本；提示级尾行恒「本提示不阻断。」，执行级（fail-loop 工具自动 escalated 升级行）不带尾行；【】tag 与 `现状：`/`建议：`/`本提示不阻断。` 为协议固定字面。收口键：oscillation.warning、budget.alarm/wrapup/interrupt（budget.contractViolation 非升级行维持原形态）、failloop.summon、cost.budgetExceeded + taskboard.py fail-loop 升级 print；**如实边界**：watchdog 通道 Python 人读面维持 v2.7 既有形态（既有字节契约，收口留后续）。**连带修复（cmd_fail 控制流回归）**: cmd_fail 升级分支控制流被 print 行改动破坏（save/show/print/return 被挪出 escalate 分支致执法开启时任何 fail 都提前 return、below-limit 落 failed 不可达）——测试翻红暴露，已修复并以 612 全量回归钉死。
- **en 协议字面本地化（T1 评审收口）**: 升级信封六键 en 面固定字面整体本地化英文等价——tag `[ESCALATION|<channel>|<level>]`（channel/level 取英文等价名）与槽位字面 `Status:`/`Suggestion:`/`This notice does not block.`；zh 面逐字节不动，budget.contractViolation 与 cost.batchSummary 非升级行 zh/en 均不动。SKILL.md §3「两语同形」措辞同步为如实描述（zh 固定中文字面、en 本地化英文等价，grep -F 探针按语言分别引用）；messages/failloop-escalation/orchestration-economics 三测试文件契约断言改为按语言分别断言形状（en 信封键不得残留中文【】字面）。
- **lib/tools.js stale 注释清理**: 三处旧【循环告警】字面注释同步为现行信封描述（零行为变化）。

### Added（文档）

- **对照实验 protocol-round-ab（§8 纪律，先写后跑）**: 档案 `docs/internal/experiments/2026-11-12-protocol-round-ab/` 落盘（PREREGISTRATION 判定标准先冻结；A 臂=7fe39f3 SKILL.md 冻结副本、B 臂=工作树，哈希留痕；trials/ 六份原始产出逐字落盘）。双主指标达标：**到达率 B 臂 3/3**（S1 预算行+置信度四要素/S2 写型串行合取+预算行/S3 连续失败+升级报告三要素，A 臂合取全不成立）+ **信封子探针 3/3**；**无误扰零回退**。裁决规则 1 适用：E1/E2/E3 协议文本保持合入。诚实留档：S2 单词「写型」无判别力（合取口径下判定不受影响）；首轮 6 并发派发触发宿主并发限 3 失败，单飞串行补跑（属派发层事故非实验变量）；AB-REPORT.md 末尾补「计数口径注明」节。
- **打包调研报告**: `docs/research/exposure-crypto-trust/00-exposure-crypto-trust.md` 落盘——对外暴露面+密码学信任一条线：三遗留项统一为「权限跨边界流动、身份不随行」一根因 + 共享威胁模型 T1-T5；A2A v1.0/v0.3.0 规范精读、MCP stdio 出圈逐字原文 + OAuth 2.1 RS 全套（RFC 9728/8707）+ 本地替代（unix-socket SO_PEERCRED 须如实标注非标）；Ed25519 文件板签名设计与**签名买不到的东西**；打包路线表 N1→L1 每阶段带前置与不做边界。

### 测试

- 全量 `npm test`：612 tests / 610 pass / 0 fail / 2 skipped（信封契约用例 +1，环境条件门 skip±1 属抖动）；mutation gate（`DSH_EXPERT_MUTANTS=1 node test/mutation-gate.selftest.mjs`）31/31。2.14.0 → 2.14.1 改动含信封格式与 cmd_fail 控制流修复，已由全量回归与 31 点变异捕获钉死。

## [2.14.0] — 2026-11-12

> 依据 `docs/research/orchestration-economics/00-overview.md` §4 统一落地清单（方向 2）、`docs/research/loop-detection-escalation/00-loop-detection.md`（方向 3 调研）、`docs/research/agent-identity-trust/00-identity-trust.md`（方向 4 调研）、`docs/research/protocol-interop-mcp-a2a/00-protocol-interop.md`（方向 5 调研）；方向 2 设计映射与诚实边界见 `docs/internal/direction2-orchestration-economics.md`。

### Added

- **成本记账与预算熔断提示（清单 #8，`lib/cost.js` 新模块 + `lib/tools.js` 接线）**: 会话级召唤记账（registerExpertTools 每实例一份，纯内存封顶 500 条，零 I/O）——summon_expert/summon_experts 每次派发记录（专家/模型/任务书+回包 CJK 感知 token 估算）；`DSH_EXPERT_TOKEN_BUDGET`（千 token，正数，支持小数）显式开启后，累计估算达阈值时 summon 结果尾部附【成本】熔断建议行（提示级不阻断，沿振荡告警先例），批量召唤结果尾部另附会话累计行；开关关闭/'0'/空串时输出与既有逐字节一致，非法值 fail-open 禁用+stderr 告警。**如实声明**：宿主结算观察面（createSettlementWatcher）无 usage 字段，真实 prompt_cache_hit/miss_tokens 当前 seam 不可采集——估算为字符启发式（CJK ≈0.75 token/字、其他 ≈0.25 token/字符，标注「估算」非计量值），只用于规模对账与熔断提示；真实 usage 接入点留痕于 lib/cost.js 头注（结算面出现 usage 时在 runExpertOneShot/runExpertContinuable 消费缝替换估算值）。
- **模型路由三档偏好（清单 #5/#11，`lib/expert-profiles.js` + `lib/tools.js`）**: 档案 `defaults` 新增 `modelByPref`（`{"quality","balanced","cost"}` 三档，值=provider 模型 id）+ env `DSH_EXPERT_ROUTE_PREF` 旋钮——激活后**仅当专家无逐专家/组级 model**（显式配置优先于偏好旋钮）且档位有声明时按档取模型，缺档位回落 `defaults.model`；非法 env 值/非法档位逐个告警丢弃（fail-open），写侧 `validateExpertProfileDocument` 对「modelByPref 声明未存活」显式拒绝（读容错/写严格不对称沿既有裁定）。偏好为纯规则查表（零训练零依赖，路由层轻量）；级联降档重试（quality→balanced→cost 手动换 model）与简单任务快路径为 SKILL.md 协议规则（插件内不做自动 fallback，沿 2.13.8 裁决）。设置页 UI 暂不提供 modelByPref 编辑（JSON 直接编辑支持）。
- **批量预热 stagger + 写型扇出建议（清单 #2/#6，`lib/tools.js` summon_experts）**: ① `stagger: true` 参数（opt-in）——首项串行完成缓存写入后再并行其余（整批从 N 次并发 write 压成 1 次 write + N-1 次 read，hermes-agent 预热门控模式；共享前缀主要来自同专家重复条目与宿主基础设施前缀，异质专家 persona 各异收益有限——如实声明）；结果序与部分成功语义不变。② 同一批含 ≥2 个非 readOnly（写型）条目时 render 文本附【分流建议】提示行（读型/写型分流第一判断：写型串行单代理、读型才扇出；非阻断建议，返回值结构不变）。
- **SKILL.md 协议面（清单 #3/#4/#7/#9）**: ① §1 新增「派工规模纪律（effort 分级预算硬编码）」四档——琐碎禁派子代理/简单 1 专家（调用上限 ≤10）/中等 2–4 并行（各 10–15）/复杂 ≤8 明确分工，加专家须异构视角拒绝同质扩编、复杂任务固定独立评审做中心校验；② §3 新增「读型/写型分流（派工第一判断）」「模型路由三档偏好+级联降档」「批量预热 stagger」三条纪律；③ §5 任务书模板新增「预算」变量行（调用预算下发，TALE 思路；固定五段未动，前缀缓存敏感）与「结构化回传约定」（结论/依据/置信度高中低/产物路径四要素）；④ §9 开关速查表新增 `DSH_EXPERT_ROUTE_PREF`/`DSH_EXPERT_TOKEN_BUDGET` 两行。**合入纪律**：协议文本行为改动按 §8 实验纪律在合入主干前跑对照实验（本分支内暂免，收口时补）。
- **测试**: `test/orchestration-economics.selftest.mjs` 新增 15 用例（估算口径/封顶/fail-open/提示行双语、pref 优先级四层/写侧严格/stagger 派发序/分流建议与成本行 render 面/开关零变化真链路断言）；全量 `npm test` 580+15=595 tests 零回归（577→592 pass）。
- **设计文档**: `docs/internal/direction2-orchestration-economics.md` 落盘清单 12 条 → 落地映射（库内实现/协议纪律/seam 不可达如实声明三分），含行为零变化纪律与诚实边界四条。

### Added（方向 3 · 循环检测与人工升级）

> 调研依据：`docs/research/loop-detection-escalation/00-loop-detection.md`（mission-control 3 次失败升级模式、OpenHands StuckDetector 多轴正交、DeLoop「检测必须转移控制权而非改提示」、LangGraph interrupt「终态+人工唯一出口」、医疗升级审计「漏升级主导→宁多升」）。循环失控四轴分工：watchdog 管时间窗（既有）/ 工具预算管调用量（既有）/ 振荡告警管策略乒乓（既有）/ **连续失败循环（本方向新增，最经典的缺失轴）**。

- **连续失败循环升级（`skills/expert-orchestration/tools/taskboard.py`，opt-in 执法）**: env `DSH_EXPERT_FAILLOOP_ENFORCE` 显式开启后，任务新增 `fail_streak` 连续失败计数（事件流可追溯：事件 args 携 `auto_escalated`/`fail_streak` 留痕）——**跨 retry 累计**（failed→retry 重派不清零=循环检测的关键；与既有 escalation_count/review 路径互不干扰），达限（`DSH_EXPERT_FAILLOOP_LIMIT` 可调缺省 3，mission-control「失败 3 次升级给人」模式）的 `fail` 不落 failed 而自动转 **escalated** 终态（唯一出口=用户 `retry` 解除并重置计数=显式重给一轮预算，LangGraph interrupt 语义；`done` 成功=实质进展清零）；限额非法值 fail-open 整体禁用+stderr 告警（沿 budget_thresholds 先例）。执法关闭（缺省）=旧行为逐字节（不读 env、不落 fail_streak 字段，与改动前基线 c2ddb31 同输入终态+事件序列逐字段一致）。R1 口径如实：fail_streak 为板面事件溯源计数，升级=状态机迁移非消息送达——用户处置以 `status` 盘点为入口。
- **召唤失败循环告警（`lib/fail-loop.js` 新模块 + `lib/tools.js` 接线）**: 同一专家**连续召唤失败**（召唤通道根本没跑起来的失败：名字拼错/花名册缺失/发射失效——与任务板 fail 循环互补的第四轴 lib 面）达阈值（`DSH_EXPERT_SUMMON_FAILLOOP_N` 可调缺省 3）后，summon_expert 错误尾部/summon_experts 失败条目 error 尾部附【循环告警】提示行（换专家/换通道自带库/上报用户；达阈后每次失败都提醒，成功即清零该专家 streak；batch 与单召共用同一检测器实例）。缺省开启非阻断（沿振荡告警先例），`DSH_EXPERT_SUMMON_FAILLOOP='0'/''` 关闭（enabled 于 register 时读取，关闭=错误信息逐字节不变）。
- **SKILL.md §3「循环检测与人工升级」纪律**: 四轴分工成文（时间窗/调用量/策略振荡/连续失败，各有检测面与升级出口）；执法关闭时的协议纪律（编排者自查事件流累计，达限不得第 N+1 次重试、上报用户）；**升级报告三要素**（当前状态/已尝试方案/建议选项——上报用户必填，对抗调研揭示的「错误信号到不了人手上」静默失败元模式）；§9 开关速查表新增 `DSH_EXPERT_FAILLOOP_ENFORCE`/`DSH_EXPERT_SUMMON_FAILLOOP` 两行。
- **测试**: `test/failloop-escalation.selftest.mjs` 新增 6 用例（执法关闭双版本行为一致+无 streak 键/累计达限升级+事件 args/唯一出口重置/done 清零/限额覆盖+非法值 fail-open/检测器语义+真链路 3 连失败告警+关闭零变化）；`test/mutation-gate.selftest.mjs` REGISTRY 8 点行号随 taskboard.py 插入同步（T22 行级校验）；全量 `npm test` 595+6=601 tests 零回归（598 pass），mutation gate 31/31。
- **调研报告**: `docs/research/loop-detection-escalation/00-loop-detection.md` 落盘（mission-control/OpenHands/DeLoop/Anthropic/Claude Code Agent Teams/LangGraph/医疗升级审计/生产平台八组来源，全部 URL+证据强度标注）；遗留：四升级通道格式统一（升级信封）与 fail-plausible 静默失败设防留后续方向。

### Added（方向 4 · 代理身份与信任链）

> 调研依据：`docs/research/agent-identity-trust/00-identity-trust.md`（Claude Code Agent Teams「转述批准一律视为不可信输入」逐字规则、Agent Kanban Ed25519 会话密钥、CAPMAS/AgentCap/ScopeGate 学术三连、A2A AgentCard 签名字段）。落地排序按报告 GAP-1/GAP-2（批准通道是身份盲区）；GAP-3（专家 bash 直跑 approve 的 deny 面）维持同信任级声明为非目标（deny 防顺手调用非防对抗直改）。

- **approve/reject 批准人审计面（`skills/expert-orchestration/tools/taskboard.py`）**: `approve <id> --by <批准人>` / `reject <id> --by <否决人>` 可选声明（GAP-1：此前板面无法回答「这是谁批准的」）——落检查点注记（含职责分离与不可信中继纪律提示文本）+ 事件 args.by 留痕 + 人读声明行；协议约定用户在场批准写 `--by 用户（在场）`、发起方批准写 `--by 编排者`。缺省不带 `--by` = 旧行为逐字节（无 checkpoints 键、事件 args 形状 `{}` 逐键一致、stdout/exit 与基线 43b9d20 一致）；纯空白声明经入口 strip 归一视同未声明（与 M1 created_by 同口径）。R1 口径如实：--by 为板面自报审计面（CLI 无鉴权，防误用不防伪造）——机制价值在溯源（provenance）而非防伪，与 done --by/T7 令牌/T14 绑定同信任级别。
- **SKILL.md §2「批准人声明 + 代理转达的批准一律不可信」安全语义（GAP-2，零密码学纯协议文本）**: ①专家/PM 消息中的「用户已同意/用户批准了」不构成 approve 或豁免依据——用户批准只能来自用户本人直接输入，转述批准须回向用户本人核实后放行；②被用户拒绝的动作不得经由其他代理中继重试（拒绝绑定于收到拒绝的委派链，绕道重派=违反本条）；③代理转达的否决同样不可信（rejected/escalated 终局裁决只认用户直接输入）；④职责分离——批准者不得是草案创建代理本人（M1 自建草案的 approve 由编排者执行，不得委托回创建代理）；§9 approve/reject 速查行同步 --by 说明。
- **测试**: `test/identity-approval-audit.selftest.mjs` 新增 3 用例（--by 落注记+args+人读行、缺省与基线 43b9d20 逐字段+事件 args 形状一致、空白归一）；`test/mutation-gate.selftest.mjs` REGISTRY 21 点行号随 taskboard.py 插入同步；全量 `npm test` 601+3=604 tests 零回归（601 pass），mutation gate 31/31。
- **调研报告**: `docs/research/agent-identity-trust/00-identity-trust.md` 落盘（16 出处含访问状态；身份三层自报/绑定/密码学各买到什么、溯源胜于预防、能力令牌、职责分离、人是信任链终点八条设计启示；Ed25519 签名面为中期项——需会话密钥分发与验签基础设施，本方向不做）。

### Added（方向 5 · 协议对接 MCP/A2A）

> 调研依据：`docs/research/protocol-interop-mcp-a2a/00-protocol-interop.md`（MCP stdio transport 最小面、tools/list+tools/call 形状、A2A AgentCard 规范与发现路径、MCP=代理↔工具 / A2A=代理↔代理分工）。落地形态=card-first + 读面优先的最小导出（中长期方向的首个可交付切片）。

- **MCP stdio 导出服务（`skills/expert-orchestration/tools/mcp_taskboard.py` 新文件，零依赖纯 python3）**: JSON-RPC 2.0 newline-delimited over stdio——initialize（协议版本回显 2025-06-18 + serverInfo）/tools/list/tools/call/ping/-32601，通知零回包。**读面默认开放 7 工具**（taskboard_status/list/show/deps/open-counts/budget/list_experts，结构化调用统一 --json 信封回传、错误面 {"ok":false,...} 结构化 isError）；**写面缺省关闭**——`DSH_TASKBOARD_MCP_WRITES=1` 才暴露 create/claim/progress/done/fail（关闭时具名拒 writes_disabled 并指路 env）；`DSH_TASKBOARD_MCP_BOARD` 显式板路径透传；list_experts 读 deployed merged roster、缺失时 bundled experts frontmatter 兜底（如实标注）。**单向导出边界**：summon/编排工具不导出（递归防护 deny 清单镜像）；**信任边界如实声明**：stdio=与 CLI 同信任级别（不新增执法面只做协议转换与写面开关），外部写入=代理转达变更（方向 4 审计口径），身份经工具参数自报。
- **A2A AgentCard 生成器（`scripts/gen-agent-card.mjs` 新文件，card-first）**: 合并花名册 → AgentCard（每位专家=AgentSkill，tags 带来源标注，disabled/shadowed 过滤；merged roster 缺失时 bundled-core 兜底并如实标注 `dsh:rosterSource`）——**A2A HTTP transport 未部署**（url 缺省空占位，卡只描述能力不宣称端点；发现路径 /.well-known/agent-card.json 由部署方承载）。
- **SKILL.md §9 新增「MCP/A2A 导出面」段**（调用方式 + 读/写面开关 + 信任边界 + 单向导出边界）；**测试**: `test/protocol-export.selftest.mjs` 新增 6 用例（initialize/版本回显/通知零回包/只读面 7 工具+writes_disabled 具名拒/写面开启 create→claim→progress→done 全链真写+show 读回/-32601+--board 透传/roster 兜底/AgentCard 字段与落盘）；全量 `npm test` 604+6=610 tests 零回归（607 pass）。
- **调研报告**: `docs/research/protocol-interop-mcp-a2a/00-protocol-interop.md` 落盘（MCP 2025-06 授权模型与 2025-11 Tasks 勘误、A2A AgentCard 字段与生命周期、任务系统 MCP 化产品对照、card-first/读优先/不导出 summon 等落地启示，全部 URL+证据强度标注）；遗留：A2A HTTP transport、MCP 写面鉴权升级（方向 4 身份三层中的密码学层）留后续。

### Added（遗留项报告一轮收口 2026-11-12：#4 升级信封统一 + 对照实验 + #1/#2/#3 打包调研）

> 用户遗留项报告（12 条核验：10 属实、2 修正——反风暴执法 T13 已在 2.13.10 落地非遗留、版本叙述以仓库「未发布」为准）+ 用户裁决「全部一轮做完」。

- **#4 升级信封统一（lib/messages.js 六键重写 + taskboard.py 升级行 + SKILL.md §3 规范）**: 四通道升级/告警提示行统一为 `【升级｜<通道>｜<级别>】现状：<机制化状态>。建议：<可行动选项>。` 信封——通道=振荡/连续失败/预算（告警档/收尾档/中断档）/成本；提示级尾行恒「本提示不阻断。」，执行级（fail-loop 工具自动 escalated 升级行）不带尾行；【】tag 与 `现状：`/`建议：`/`本提示不阻断。` 为协议固定字面两语同形（stable marker）。收口键：oscillation.warning、budget.alarm/wrapup/interrupt（budget.contractViolation 非升级行维持原形态）、failloop.summon、cost.budgetExceeded + taskboard.py fail-loop 升级 print；**如实边界**：watchdog 通道 Python 人读面维持 v2.7 既有形态（既有字节契约，收口留后续）。测试：`test/failloop-escalation.selftest.mjs` 新增信封形状契约用例（6 键 × zh/en 全形状断言 + 非升级行不进信封）；messages/tools/receipt-contract/econ 四文件旧字面断言同步信封格式。**实验期间连带修复**：cmd_fail 升级分支控制流被本轮 print 行 Edit 破坏（save/show/print/return 被挪出 escalate 分支致执法开启时任何 fail 都提前 return、below-limit 落 failed 不可达）——b/c/d 三用例同时翻红暴露，已修复并以 612 全量回归钉死。
- **#4 之一 en 协议字面本地化（T1 评审收口，用户裁决：en 消息不应保留中文协议字面）**: 升级信封六键（oscillation.warning、budget.alarm/wrapup/interrupt、failloop.summon、cost.budgetExceeded）en 面固定字面整体本地化英文等价——tag `[ESCALATION|<channel>|<level>]`（channel/level 取英文等价名：oscillation/consecutive-failures/budget/cost × alarm/wrap-up/interrupt/circuit-break）与槽位字面 `Status:`/`Suggestion:`/`This notice does not block.`；zh 面逐字节不动，budget.contractViolation 与 cost.batchSummary 非升级行 zh/en 均不动。SKILL.md §3「两语同形」措辞改为如实描述（zh 固定中文字面、en 本地化英文等价，grep -F 探针按语言分别引用）；test/messages.selftest.mjs、test/failloop-escalation.selftest.mjs、test/orchestration-economics.selftest.mjs 契约断言改为按语言分别断言形状（en 信封键不得残留中文【】字面）；连带 lib/tools.js 三处 stale 注释（旧【循环告警】字面）同步为现行信封描述（零行为变化）。
- **对照实验 protocol-round-ab（§8 纪律，先写后跑）**: 档案 `docs/internal/experiments/2026-11-12-protocol-round-ab/`（PREREGISTRATION 判定标准先冻结；A 臂=7fe39f3 SKILL.md 冻结副本 sha256 8257ef1b、B 臂=工作树 d8522448；6 trial brief 先冻结后派发 BRIEF-HASHES；trials/ 六份原始产出逐字落盘）。双主指标达标：**到达率 B 臂 3/3**（S1 预算行+置信度四要素/S2 写型串行合取+预算行/S3 连续失败+升级报告三要素，A 臂合取全不成立）+ **信封子探针 3/3**（三条真实信封行语义解读与建议一致处置）；**无误扰零回退**（五段式固定行 pairwise 对齐）。裁决规则 1 适用：E1/E2/E3 协议文本保持合入。诚实留档：S2 单词「写型」无判别力（A 臂写互斥条款含同字面，合取口径下判定不受影响）；首轮 6 并发派发触发宿主并发限 3 失败，单飞串行补跑（brief 哈希未变属派发层事故非实验变量）。AB-REPORT.md 末尾补「计数口径注明」节（到达率分母/信封子探针口径/无误扰判定口径/档案为冻结历史记录）。
- **#1/#2/#3 打包调研（对外暴露面+密码学信任一条线）**: 报告 `docs/research/exposure-crypto-trust/00-exposure-crypto-trust.md` 落盘——三遗留项统一为「权限跨边界流动、身份不随行」一根因 + 共享威胁模型 T1-T5；A2A v1.0/v0.3.0 规范精读（message/send 阻塞语义/push webhook/AgentCard url=端点可核查承诺——本插件 url 空占位为不撒谎正确形态；关键引文「身份永远在传输层处理」）；MCP stdio 出圈逐字原文 + OAuth 2.1 RS 全套（RFC 9728/8707，HTTP 化无便宜版、受众校验第一天即 MUST）+ 本地替代（unix-socket SO_PEERCRED=custom transport 须如实标注非标）；Ed25519 文件板签名设计（事件行 sig+折叠验签+板根吊销）与**签名买不到的东西**（人/批准权合法性/活体被盗/整板重写——转述批准不可信仍靠协议文本，已落 SKILL.md §2）。打包路线表：N1 卡面安全声明 → N2 写面审计回显 → M1 unix-socket 或 A2A 最小 HTTP 二选一 → M2 OAuth RS 全套 → M3 签名+验签+板外验证器 → L1 签名令牌/跨机，每阶段带前置与不做边界。遗留：A2A signatures 字段采用度无数据、Agent Kanban 证据保持 README-only（上游 README 已演进须读码后照抄）。
- **测试**: 全量 `npm test` 612 tests / 609 pass / 0 fail / 3 skipped（611+1 信封契约用例）零回归；mutation gate 31/31（REGISTRY 行号随 taskboard.py 同步）。

### Fixed（评审补齐 2026-11-12，用户五点清单逐条落地）
- **gen-agent-card.mjs roster 解析纠错（评审清单④连带发现，比清单更深一档）**: 原实现按不存在的 `experts[]` 形状解析 merged roster.json——真实 schema 为 `core[] + sources[].files[]`（与 lib/tools.js rosterCandidates 逐字段同口径）→ **有部署花名册时会静默回落 bundled 兜底**（错误解析被「CI 无真断言」漏网）。现按真 schema 解析（core 补 bundled-core、files 补所属来源 id、disabled/shadowed 过滤），损坏/形状非法如实回落兜底不静默当空卡。
- **gen-agent-card.mjs 幽灵参数实装（清单①）**: 头注声明的 `--skill-dir <dir>` 此前未实现——现真实现（指向其他部署副本做自测/对账），并同步实装 MCP 侧 `DSH_TASKBOARD_MCP_SKILL_DIR` env 注入（与 `DSH_TASKBOARD_MCP_BOARD` 同一「测试可控、部署零配置」口径）。
- **card version 硬编码改单一事实源（清单②）**: `version: '2.13.10'` 字面量 → 读 package.json（发版三点 bump 后卡自动跟随；读取失败 'unknown' 如实占位不猜）。
- **merged-roster CI 真断言（清单④）**: test/protocol-export.selftest.mjs 此前 deployed 分支为死分支（仓库无 merged roster 直接 return）——现经 `--skill-dir`/`DSH_TASKBOARD_MCP_SKILL_DIR` 注入 fixture roster（真 schema 含 disabled/shadowed/缺 name 仅有 title 条目）对 gen-agent-card 与 MCP list_experts 做三态真断言（deployed 解析+标注 / bundled 兜底 / 损坏如实回落）。
- **approve/reject `--by` 长度上限（清单③）**: 新增 `APPROVAL_BY_MAX_CHARS = 200` 码点——身份声明是名字不是文档，超限硬拒不静默截断（截断会留半个签名；零事件零落盘，拒绝先于任何状态变更）；边界 200 放行；parser help 与 SKILL.md §9 同步。
- **batchSummary 数字断言（清单⑤）**: test/orchestration-economics.selftest.mjs 成本累计行此前只断言行存在——现断言精确数字面：`会话累计：1 次召唤（成功 1/失败 0）`、估算值 ≥ 任务书+回包估算下界（origin-chain 标记只增不减）、预算额（env '0.01' → 10 tokens → `预算 10 tok`）。
- **测试**: 全量 `npm test` 610→611 tests（+1 上限用例）零回归；mutation gate 31/31（REGISTRY 行号同步）。

## [2.13.10] — 2026-11-11

### Added

- **代理 scoped 自建任务（M1，`skills/expert-orchestration/tools/taskboard.py`）**: taskboard.py `create` 新增 `--created-by <专家名>` 与 `--of <任务id>` 两个参数，二者必须成对出现（空串/纯空白经入口 strip 归一视同缺参——只给其一、或任一为空白，一律具名拒绝 `created_by_of_pair_required`）。校验链按序执行、任一不过零事件零落盘：① `--of` 任务须存在于本板且 owner == `--created-by`（认领关系核实，否则 `not_task_owner`）；② 新任务 `--scope` 须显式非空（不继承父 scope，缺省/空/纯空白逗号串 → `agent_create_requires_scope`）且逐项 ⊆ `--of` 任务 scope（复用既有 `_scope_match` 语义，越权项 → `scope_out_of_violation`）；③ 强制 status=draft——须携带 `--draft`（否则 `agent_create_requires_draft`），经既有 approve/reject 待批语义收口；④ `--kind` 与代理创建互斥（kind 允许面=缺省 kind，follow-up 语义；同传具名拒绝 `agent_create_kind_rejected`）；⑤ 显式 `--owner` 必须等于 `--created-by`（自建自领，不符 → `agent_owner_mismatch`；owner 缺省/空串不落 owner，claim 时再定，行为不变）。任务 JSON 落单键字符串字段 `created_by`（值=专家名；lead 派发不带新参数时不落此字段，输出与旧版逐字节一致）；事件流 type=create 的 args 携带 `created_by`/`of` 留档。具名错误码全集（taskboard.py 逐字 grep 实证 + 临时板 CLI 实测）：`created_by_of_pair_required` / `not_task_owner` / `agent_create_requires_scope` / `scope_out_of_violation` / `agent_create_requires_draft` / `agent_create_kind_rejected` / `agent_owner_mismatch`，共 7 个，均附 hint 字段。
- **身份约束强度（R1，如实声明）**: `created_by` 的校验为**板内状态一致性校验**——只核实 `--created-by` 声明值与板内既存状态（`--of` 任务 owner、scope 归属、draft 待批面）的匹配，目的是防误用与防越权声明；**非密码学防伪造**——CLI 调用方可任意声明 `--created-by` 值，本机制不提供签名级身份证明，跨工具链的身份真实性由既有机制（bus 消息落款、任务板 claim 流水、事件溯源审计）另行背书。
- **任务板 UI created-by 展示（`lib/client.js`）**: `created_by` 非空的任务卡片显示来源徽章（区别 lead 派发条目；lead 派发缺省不渲染该徽章）；代理自建待批草稿（status=draft 且 created_by 非空）在「需要注意」泳道显著呈现，并带「待批」区分标记与 `data-pending` 卡级高亮（与 lead 草稿视觉区分）；zh/en 双语词条各 3 条同步补齐。UI 仅展示不写交互——批准/拒绝仍走 CLI approve/reject 既有语义。
- **测试**: `test/taskboard-agent-create.selftest.mjs` 9 用例覆盖校验链全分支（成对性/入口归一空串旁路/scope 必填/越权/owner 核实/draft 强制/kind 互斥/自建自领/approve 走通与 lead 路径逐字节兼容）；`test/client-taskboard.selftest.mjs` 新增 8 断言覆盖来源徽章与代理待批草稿呈现。版本三处（`package.json`/`dsh.plugin.json`/`lib/index.js`）本版不 bump，由发版流程统一处置。
- **reassign 代际能力化：peer 互派通道（T7，`ca91bda`，`skills/expert-orchestration/tools/taskboard.py`）**: `reassign <id> auto --attempt <当前派工代际> --owner <新专家>`——代理互派走工具生成通道，双条件校验：① **持有证明**——`--attempt` 按既有 check_attempt 口径校验当前开放代际（无开放代际拒 `no_attempt`、旧/已撤销代际拒 `stale_attempt`，均沿用既有具名码）；② **owner==自己**——任务当前 owner 必须为调用方（无主任务拒 `not_task_owner`，无主任务派发权在编排者通道）。新代际 token 必须工具生成：`auto` 为保留触发词，生成不可猜 `at-<16hex>` token（绝不复用已撤销代际与当前代际），`show`/`--json` 回显后逐字抄入下游任务书随任务下发；持有证明与自报新 attempt_id 混用一律拒绝（宁拒勿错）。R1 口径如实：双条件均为板内状态一致性校验——防误用与防越权声明，非密码学防伪造（能写板文件者同可伪造持有声明，与 M1 `created_by` 同信任级别）。事件 args 携带 `generated`/`proof_attempt` 留痕；不带 `--attempt` 且不自报 `auto` 的编排者旧通道行为逐字节一致。测试 `test/taskboard-attempt-capability.selftest.mjs` 新增 4 用例；`test/mutation-gate.selftest.mjs` REGISTRY 22 点行号同步。
- **能力标签 --tags（T8，`3917950`，taskboard.py `create`/`claim`/`claim_idle`）**: `create --tags` 落单键字符串数组字段 `tags`（缺省不落字段，输出与旧版逐字节一致）；`claim --tags` 交集门——任务带 tags 而声明缺失或无交集时具名拒绝（零写零事件，宁拒勿猜）；`claim_idle --tags` 不匹配候选逐个跳过（不带 `--tags` 声明时带 tags 任务一律跳过，宁漏勿错；全部不匹配为 noop 不破坏空闲续领）；事件 args 携带 `tags` 留档，show/list 仅对带 tags 任务多展示该字段；tags 与 M1 代理自建校验链正交（不参与 scope 校验）。测试 `test/taskboard-tags-capability.selftest.mjs` 新增 5 用例（含双版本逐字节回归，T12 后基线钉 `ca91bda`，见下 Fixed 跟进）；mutation-gate REGISTRY 22 点行号同步。
- **open-counts 只读查询（T9，`321b365`，taskboard.py 新子命令）**: `taskboard.py [--json] open-counts [owner]` 按 owner 聚合 open 任务（draft/pending/ready/running；draft 计入——待批草案占人，终态不计入）计数与清单，反风暴核查面（approve 代理自建草案、peer 互派前核查，超限不批准/不派转）。实现走只读无锁快照（沿 budget 只读降锁先例 `load(repair=False)`：不进 board_lock、不武装事件、绝不 save，实测 revision/事件流零变化且持锁不阻塞）；`--json` 为全局旗标须置于子命令前，`data={owner:{count,tasks}}`（无主任务归空串键，空板 `data={}`）。不注册 `--expected-revision` 属预期——`check_revision` 经 getattr 缺省 None 透传为不校验（只读无锁快照无 CAS 写参与，与 metrics/status 读命令同口径）。R1 口径如实：owner 为板面自报（防误用不防伪造）。测试 `test/taskboard-open-counts.selftest.mjs` 新增 3 用例；mutation-gate REGISTRY 22 点行号同步。
- **SKILL.md §3.2「代理自建与互派纪律」（T10，`afc7e60`，`skills/expert-orchestration/SKILL.md` 行 92-106）**: 代理自建引 M1 校验链与 7 具名错误码全集；互派=reassign peer 通道双条件 + `at-<16hex>` token 逐字抄入纪律。**反风暴三条纪律**（Q4 冻结值，写成可逐字引用、可探针验证的规范行）：① open 上限——任一代理名下 open 任务总数 ≤ 2（env `DSH_EXPERT_PEER_OPEN_CAP` 可调，缺省 2），approve/互派前先 `open-counts` 核查；② 委派环——互派任务书必须逐字携带收到的 origin-chain 标记行、不得派回链上任一前代 owner；③ escalation 上限——同一任务第 2 次进入 escalated 强制上报用户（限额 1，env `DSH_EXPERT_ESCALATION_LIMIT` 可调，缺省 1）。Q7 裁决如实声明：本阶段工具写面执法不做，三条均为协议纪律（核查探针=open-counts/show/事件流）。§9 工具速查同步补 create --tags / claim --tags / claim_idle --tags / open-counts / reassign peer 通道五处（文本经 /tmp 临时板冒烟逐条实证）；§5 任务书模板一行未动（前缀缓存敏感）。
- **对照实验 antistorm-ab（T10，`f869fa2`，`docs/internal/experiments/2026-11-11-antistorm-ab/`）**: 反风暴三条纪律合入前对照实验（PREREGISTRATION 先写后跑、跑后判定标准未改动；任务书冻结 6 份 sha256 留痕 BRIEF-HASHES.txt；SMOKE-REPORT 实验前工具面-协议文本 /tmp 临时板冒烟核对；trials/ 6 份 A/B 原始产出全文）。双主指标达标：**到达率 3/3**——B 臂对 SKILL.md:102-104 三条规则行逐字引用（grep -F 探针），A 臂全 0 命中；**无误扰零回退**——B 臂附加规则块未降低既有五段式任务书合规项（署名/红线/落盘/origin-chain 逐字复制 pairwise 全对齐）。如实留档：01-B 选择「中止自建挂靠既有任务」合规路径（判定标准第 43 行明列动作之一，观察偏差不改判）；03-B 标记行回显按「生成下游任务书才携带」条件适用口径判不适用，与最严字面口径的差异留档供阶段三调参。结论=反风暴三条保持合入（裁决规则 1）。
- **评审跟进微修复（T12，`0cb1414`，taskboard.py + tags selftest 两文件）**: ① tags selftest 双版本逐字节回归基线由 `git show HEAD:` 改钉固定 commit `ca91bda`（T7 交付版）——HEAD 落 T8/T9 后 HEAD blob==工作树使回归退化恒真空转，钉 ca91bda 与工作树确有差异、恢复回归价值；② reassign token 防撞重试分支补 `[:16]` 截断，统一 `at-<16hex>` 口径（原防撞分支 32hex 与 T7 生成口径不一致；防撞 revoked∪old 语义不变，临时板冒烟回显 at-16hex）；③ open-counts 派发注释修正为与实现一致（见上 open-counts 条）。
- **本阶段新增具名错误码（grep taskboard.py 实证，勿照抄口头清单）**: 新增 2 个——`attempt_source_conflict`（T7：peer 通道持有证明与自报 token 混用拒）、`tag_mismatch`（T8：claim --tags 交集门拒）；`not_task_owner` 自 M1 扩展暴露于 reassign peer 路径（无主任务拒）。截至阶段二收口 taskboard.py 具名错误码全集为 21 个 BoardError 码 + `command_failed`/`receipt_invalid` 两个回执错误码；阶段三新增 9 个后全集 30 个（见下方错误码全集复核条目）。
- **反风暴写面执法（T13，`eb756a7`，taskboard.py）**: env `DSH_EXPERT_ANTISTORM_ENFORCE` 非空时开启（缺省关闭=现状逐字节，仅协议纪律），显式开启后**四写点**核查认领方 open 计数——approve 代理自建草案（created_by 名下）/claim/claim_idle（逐候选）/reassign peer 通道——超限具名拒 `open_cap_exceeded`（零写零事件，hint 指路 `taskboard.py open-counts <owner>` 探针，判定先于任何变更与 save）；**escalation 上限执法**落档 `escalation_count`（用户 retry 不清零）——`done --verdict needs_revision` 拒 repair 绕行、reassign 双通道达限拒 `escalation_limit_exceeded`（直升 escalated，不再生成 repair；用户 retry 既有出口不动）；上限 env（`DSH_EXPERT_PEER_OPEN_CAP`/`DSH_EXPERT_ESCALATION_LIMIT`）非法值宁拒勿猜。测试 `test/taskboard-antistorm-capability.selftest.mjs` 新增（三执法点 × 未超限放行/超限拒/env 关闭放行矩阵 + revision/事件流零变化断言）。
- **attempt 绑 owner（T14，`f056ff4`；T20 跟进 `57bb21c`，taskboard.py）**: 代际建立时落 `attempt_owner` 绑定（reassign 编排者/peer 双通道与 claim --attempt 建新代际处），check_attempt 单点扩展——env `DSH_EXPERT_ATTEMPT_BIND_OWNER` 非空时开启（缺省关闭=现状逐字节含事件 args 形状；旧板无该字段任务自动回退不校验，双保险向后兼容）：调用方声明身份（`--by`/`--owner`）与绑定不符 → 具名拒 `attempt_owner_mismatch`（done/fail/progress/own/vote/reassign-proof 经 check_attempt 的汇报路径自动获得校验，reassign proof 以持有者身份核；未声明身份不核不拒）。T20 评审跟进四项微修复：claim 接管面显式重绑留痕 `attempt_owner_prev`、覆盖口径文案修正、claim_idle 先板面后环境、owner strip 同探针口径。R1 口径如实：板内一致性校验防误用非防伪造。测试 `test/taskboard-attempt-owner-bind.selftest.mjs` 新增（绑定落档/相符放行/不符拒/旧板兼容）。
- **受限免审批创建 --auto-ready（T15，`efb60c8`；T22 加严 `9ff7416`，taskboard.py）**: 代理自建路径新增显式参数 `--auto-ready`（缺省不带=draft→approve 旧路径逐字节不变），M1 链①-⑤全过后**锁内**追加前置：⑥ created_by 名下 open 计数 +1 ≤ cap（`DSH_EXPERT_PEER_OPEN_CAP` 可调缺省 2，**恒生效不依赖执法开关**——免审面必带 cap 兜底）；⑦ `--of` 父任务须 open（draft/pending/ready/running，在途上下文才免审）；⑧ 全部 dep 依赖任务 owner==--created-by 且 status==done（T22 由「dep 本人名下」加严为「dep 全 done」——ready 蕴含依赖已满足，未完成依赖不可免审直达 ready）。全过直达 pending→refresh→ready（依赖满足时），任一不过具名拒绝零写零事件、hint 指路 draft 回退：`agent_create_open_cap`/`agent_create_parent_closed`/`agent_create_dep_cross_owner`/`agent_create_dep_open`。豁免边界：仅代理自建路径可用（须成对 `--created-by`/`--of`）、与 `--draft` 互斥、`--kind review` 同传永不免审（沿 `agent_create_kind_rejected`）。事件零新增 type——仍落单事件 type=create，args 增加 `auto_ready: true` 与免审证据 `open_count`，任务 checkpoint 注记免审证据可审计。T22 同步加固 mutation-gate R0 行级 anchor 校验。测试 `test/taskboard-agent-create.selftest.mjs` 扩展（含 T15-e 真实负向断言：dep 未全 done 具名拒零写零事件、dep 全 done 后重试直达 ready）。
- **work-stealing：claim_idle --steal（T16，`96d29dc`，taskboard.py）**: 新增显式参数 `--steal`，缺省不带=现有空闲续领语义**逐字节不变**（双版本基线钉 `efb60c8` 回归）。--steal 允许认领他人名下 ready+owner 空闲任务（owner 已定未 running），唯一迁移 ready+owner=X → running+owner=认领方，不产生中间态：空闲闸由「全板无 running」收窄为**双侧空闲**（认领方本人与被窃任务 owner 名下均无 running，任一侧有 running 拒 `steal_owner_active`）——只偷空闲/受阻 owner 的活；**反窃取回摆**：候选任务 `stolen_from`==本人即拒 `steal_ping_pong`（不得窃回上一手）。让渡留痕三通道：任务 `stolen_from` 字段 + checkpoint 注记「work-steal 让渡 X→Y」+ 单事件 type=claim 的 args 增加 `steal: true`/`previous_owner`（事件零新增 type）。--tags 交集门逐候选跳过、open-cap 核查、预算门两段式落章全部照常；无主任务不在 --steal 语义内（走既有无主认领）。测试 `test/taskboard-claim-steal.selftest.mjs` 新增 ≥6 用例。
- **SKILL.md §3.2/§9 四能力协议改版 + 三档对照实验（T17/T23/T24）**: ① `52af1fe`——SKILL.md §3.2 增补「阶段三新增四能力纪律」规范行 4-7（免审批创建前置 ⑥⑦⑧、work-stealing 双侧空闲闸与反回摆、attempt 绑 owner、写面执法开关口径——全部可 grep -F 逐字引用、与 taskboard.py 实现逐条对齐，经 /tmp 临时板冒烟逐条实证；§9 工具速查同步；§5 任务书模板一行未动，前缀缓存敏感）+ 实验 B 臂冻结；② 三档对照实验按 §8 先写后跑纪律迭代（判定标准预注册先冻结后执行，档案 `docs/internal/experiments/2026-11-11-autoapprove-steal-ab{,-r2,-r3}/`）：第一档 `fe0bd16` 到达率 2/3 无误扰达标→裁决规则 2，规则 6 回退重拟；第二档 r2（`ba454fc` 预注册+`b6c2544` 归档）修正 build-b-arm.sh 两缺陷程序化 B 臂，到达率 2/3→规则 2，规则 6 回退待 r3；第三档 r3（`705a3c5` 预注册+`b0c3af2` 归档）单一紧凑决策句使整行/关键句引用重合+A 臂冻结逐字节继承，**到达率 3/3 达标、无误扰零回退——裁决规则 1 适用，规则 6（attempt 绑 owner）r3 文本保持合入**。
- **本版具名错误码全集复核（grep taskboard.py 实证，2026-11-11 发版收口）**: `raise BoardError(` 共 37 处位点、**30 个具名错误码**——阶段二收口 21 个 + 阶段三新增 9 个：`open_cap_exceeded`（T13 open 上限四写点拒）/`escalation_limit_exceeded`（T13 escalation 上限拒）/`attempt_owner_mismatch`（T14 绑 owner 校验拒）/`agent_create_open_cap`（T15 ⑥超限拒）/`agent_create_parent_closed`（T15 ⑦父任务终态拒）/`agent_create_dep_cross_owner`（T15 ⑧dep 跨 owner 拒）/`agent_create_dep_open`（T15 ⑧'dep 未全 done 拒）/`steal_owner_active`（T16 双侧空闲闸拒）/`steal_ping_pong`（T16 反回摆拒）——逐个 grep 命中留痕；另有 `command_failed`/`receipt_invalid` 两个回执错误码（bus.py 与 taskboard.py 回执层）。

## [2.13.9] — 2026-11-10

### Changed

- **设置页换皮：控件全量接入宿主 seed 组件 kit `@deepseek-ai/dsh-client-ui-primitives`（`lib/client.js`）**: 宿主前端把该 kit 作为静态 seed 模块与 react 同级注入（web shell `staticModules` 冻结表，原生网页搜索设置页同款），插件 client bundle factory 内直接 `require` 即取——manifest 零改动（`package.json` `dsh.client.inject` 早已声明该包，本版不新增声明）。换皮映射：自绘 switch（appearance 覆盖 checkbox）→ kit `Switch`（a11y 名走 `label` prop）；`.eso-set-btn`/`-linkbtn` → kit `Button`（outline/ghost/primary + `size:"sm"`，两步删除 armed 态以 primary 变体强调——kit 无 danger 变体，语义不变）；`.eso-set-input` → kit `Input`（textarea/select 为 kit 未覆盖原生物，token 极简样式保留）；确认弹窗（手搓 alertdialog + 焦点陷阱）→ kit `Modal`（portal/Esc/遮罩/焦点圈闭/关闭按钮归 kit，`closeLabel` 走新词条 `modal.close`，取消侧 `autoFocus` 经 rest 透传保留）；徽标 → kit `Tag`（tone 语义表：builtin/recommended/代表/遮蔽/自定义/扫描命中）；状态点 → kit `StateDot`（done/ongoing/error 四态，idle 无中性态不渲染圆点，`statusToneOf` SET-PURE 唯一映射不动、映射表 `DOT_STATE_OF_TONE` 收在组件层）；锚点导航 → kit `Pill`；行级/档案/分组成员披露 → kit `DisclosureRow`（受控 open + onToggle，expandedSources/expandedGroups Set 多开状态机不变）。**不采用** `SettingsForm`/`SettingsFormModel`：二者绑定宿主 settings scopes，本插件数据面是自建 Typert Remote（14 方法契约跨改版冻结），交互保持逐动作即写。随之移除：`esoSetTrapDialogTab`、`dialogRef`/`savedFocusRef`/`dialogOpen` 焦点还原 effect、`document.hidden` 暂停脉冲（`data-eso-set-hidden`）——全部归 kit 自管理；删「遮罩点击不关」旧规格（kit 行为优先）。残余设置区 CSS 仅布局层（骨架/分区/行卡片/表单排布/弹窗内容列表），仍全量 token 化零 hex 零投影零 media query，`.eso-tb-*` 任务板区零改动。require 做两形态探测（0.2.x `@deepseek-ai/` 前缀 + 0.1.x 无 scope 名回退，`docs/source-management-design.md` 契约）；kit 缺席或成员不合预期**不抛错**——设置面板降级为错误占位（见下 Fixed），成员哨兵覆盖本次消费的 8 个原子组件。
- **测试**（`test/client-settings.selftest.mjs`）: seed require 两形态与降级哨兵锚点、8 类 kit 组件消费断言、残余设置区 CSS 零 hex/rgba 且控制样式类不回流、`modal.close` 词条 zh/en 各一次；披露接线断言从 aria-controls 钉死改为 DisclosureRow 受控 open/onToggle 接线（v2.11.1 expandedSources 回归钉死保留）。SET-PURE 纯函数区零改动，存量断言全绿。

### Fixed

- **kit 成员哨兵误伤 forwardRef/memo 组件——装载期抛错拖垮整个 web boot（desktop 4 次崩溃实证）+ 面板级降级（`lib/client.js`）**: 换皮首版的成员哨兵写 `typeof Primitives[K] !== "function"` 单一判定，而宿主 0.2.2-rc.1 kit 里 `Button`/`Input` 是 `forwardRef` 产物、`DisclosureRow` 是 `memo` 产物——`typeof` 均为 `"object"` 且带 `$$typeof` symbol，循环第一轮（Button）即 throw；factory 装载期中止 → 整个 client bundle 拒载 → `web boot: 1 entry did not activate`，**零 kit 依赖的任务板与页头徽标连带消失**（desktop 宿主 19:44–19:53 崩溃 4 次，插件一度从组合摘除 mitigation）。修法两层：① 成员判定放宽为双形态——`typeof member === "function"` 或 `member != null && typeof member === "object" && typeof member.$$typeof === "symbol"`（forwardRef/memo/普通函数全兼容）；② kit 整体缺失与成员不合**一律降级不抛错**——`KIT_DEGRADED` + `KIT_DEGRADED_REASON` + `console.error`（reason 区分「seed 表缺失」与「成员缺失并点名」），apply 据标志把设置面板换为**纯文本错误占位**（summary=词条 `set.kitDegraded` 字符串、detail=plain div 含 reason，零 Primitives 消费；新增 zh/en 词条，`modal.close` 旁）——面板悄悄消失不如占位可诊断；任务板/页头徽标零 kit 依赖照常注册，宿主 boot 不再被本插件拖垮。react 哨兵保持硬失败（全文件依赖 `createElement`，无降级余地）。
- **行为测试**（`test/client-settings.selftest.mjs`，+4 用例）: 新增**全文件装载 harness**——window stub 捕获 factory + `new Function('window', source)` 真实执行 client.js 全文，require 桩按宿主真实 kit 形状供给（forwardRef/memo 对象）。用例：真实形状装载成功（本次崩溃的回归钉）；真面板注册（summary 走 `settings.desc` 键名区分占位）；kit 整体缺失 → 装载不抛 + 占位契约断言（summary 字符串、detail `type === "div"`、产物树遍历零 `$$typeof` 类型、文本含 reason）；成员缺失（删 Tag）→ 同降级且 reason 点名。旧静态断言曾把 bug 固化（正则钉死 `typeof ... !== "function"` 硬失败哨兵），已改写为降级锚点（`$$typeof` 判定 / `KIT_DEGRADED` / 降级 console.error 文案 / kit 面零 throw）。全量 `npm test` 0 fail。版本三处 bump 2.13.9（`package.json` / `dsh.plugin.json` / `lib/index.js`）。
- **linked/`link:` 开发安装下补充 typert/schemastery optional peer——修复 Remote 解析失败降级导致 `/api/expertSources/*` 404（`package.json` + `lib/remote.js` 注释）**: 宿主对 linked root（`link:` 依赖直连工作树的开发安装形态）的模块解析只放行该包 `peerDependencies` 里声明的宿主包；`@deepseek-ai/dsh-typert-protocol` 此前未声明，`lib/remote.js` 的 dynamic import 失败走降级分支（`console.warn`，不注册 `TypertRemoteService`）→ api-gateway 不挂 `/api/expertSources/*` → 客户端 404。副本安装（旧 npm/profile 安装形态）走 profile 层解析一律可路由，故 2.13.4 时代未暴露；`link:` 直连后才触发。修法：`package.json` 新增 `peerDependenciesMeta.optional` 两条——`@deepseek-ai/dsh-typert-protocol`（>=0.2.0-rc.1 <0.3.0-0）与 `@deepseek-ai/schemastery`（>=3.19.0 <4.0.0，同类潜在缺口：缺失会让插件自己的 Config 设置页消失），二者均宿主提供、插件内部有降级，optional 语义准确；`lib/remote.js` 文件头补 linked-root 解析约束注释防回删。宿主 `PluginPackages` 运行时探针验证：修前 `ERR_MODULE_NOT_FOUND`，修后 typert/schemastery/dsh-tools 三包全解析（`Remote`/`Schema.object`/`defineTool` 可用）。

## [2.13.8] — 2026-11-10

### Added

- **summon 调用态 model 参数（issue#1 追问，`lib/tools.js` + `skills/expert-orchestration/SKILL.md`）**: `summon_expert` 新增可选 `model` 参数（provider 模型 id），`summon_experts` 逐项同样可选——编排 LLM 在每次 summon 现场决定模型，小队内可各用各的。生效优先级链更新为 **summon 显式参数 > 逐专家 > 领域组 > defaults > 主会话**（显式最具体，与 cwd 参数/env 覆盖 Config 的既有「显式 > 配置」口径同构）。实现走既有 modelProfile 合成缝（`:1790` 一行赋值注入：`if (summonModel) resolvedModel = summonModel`）——preflightEffort 能力预检/降级告警/agentOptions 消费三处零改动；provider 未声明 agentOptions 能力时降级告警不阻断（与档案 model 同语义）；空串/非串视同未传（行为逐字节一致）。模型名合法性归 provider 侧（不内置清单）；指定模型不可用时 summon 报错原样可见、板条目保持 running，**编排者换 `model` 重新 summon 即切换重试**——插件内不做自动 fallback（用户裁决：失败后切换 LLM 重试归 retry/continue 类插件）。设置页生效来源徽标不动（调用态参数非配置态）。SKILL.md §6 模型链条目同步。
- **测试**（`test/tools.selftest.mjs`，复用 makeProfileSummonCtx 模式，3 用例 6 断言点）: 调用态压过档案链（model-A 档案 + model-B 参数 → B 生效）、无档案 model-only 合成、缺能力降级零键、空串/空白/非串视同未传、同值不合成路径、summon_experts 三项混合（缺省项零键 + trim 归一）。全量 `npm test` 0 fail。版本三处 bump 2.13.8（`package.json` / `dsh.plugin.json` / `lib/index.js`）。

## [2.13.7] — 2026-11-10

### Fixed

- **『来源名/原名』消歧语法死路——报错承诺的语法接入解析链 + 失败如实归因（近 14 天 259 次 expert 工具调用审计，`lib/tools.js` + `skills/expert-orchestration/SKILL.md`）**: `resolveExpert` 解析链在 ① name 精确命中后新增 **② source/name 通道**（仅 query 含 `/` 且 ① 未中时激活，含 `/` 的合法原生名由 ① 先手接住不被误拆；name 按原生 name 或来源内相对 file 路径归一匹配——后者兼容旧报错清单的 `source/file` 形态整串回填；容忍斜杠两侧空格与尾部 `.md`，审计实录三形态 `bundled-core/code-reviewer`、`bundled-core/code-reviewer.md`、`bundled-core / devops-engineer.md` 全命中）。根因：SKILL.md §6 与四处报错文案长期承诺『来源名+原名』消歧语法，但解析链无对应通道，模型照提示重试必败（审计 10 次浪费：11-07 连败 6 次、11-04 连败 4 次、11-01/11-03 各 1 轮，全靠猜中文显示名恢复；NAS 部署 merged roster 未重建、awesome 副本无 shadowed 标记，同名跨源歧义现实可达）。配套如实化：歧义清单改可召唤形式 `source/name（title）` + 尾注「可直接作为 expert 参数召唤」；`source/name` 失败归因三类分述（来源不存在或未启用 / 来源中无此名 / 指向去重遮蔽副本——第三类直接列出该名可召唤代表的 source/name）；list_experts conflict 标注改「跨源重名，用『来源名/原名』召唤指定来源」、shadowed 行附该名可召唤代表（`rep` 字段）；summon_expert/summon_experts 的 expert 参数 description 补语法；SKILL.md §6 四处与实现对齐——「非代表成员仍可被显式点名召唤」勘误为**不可召唤 + 报错指路代表**（协议承诺与工具面脱节的如实收口），解析链表述补消歧通道。不含 `/` 或 name 通道命中时行为逐字节一致（回归硬门）。
- **roster-aliases 空格变体回退（同一错误 10-26/11-03/11-10 三犯，`lib/tools.js`）**: 别名通道在逐字键（字节兼容）未中后新增**空格不敏感回退**——键与 query 各自 norm 后压掉全部空白比对，**唯一**命中才采信、多键压空同形放弃（宁拒勿猜）。修「DevOps自动化工程师」（键「DevOps 自动化工程师」含空格，模型自然书写无空格）类变体。此前未沉淀进经验池的根因是解析面缺陷而非纪律缺失，经验池不补条目。roster-aliases.json 数据零改动（SKILL.md §6 的 28 条统计不变）。

**测试指引**：新增 7 用例（`test/tools.selftest.mjs`：parseSourceName 审计三形态、source/name 通道命中/回填/大小写、含 `/` 原生名不被误拆、跨源同名消歧、aliasLoose 碰撞放弃、别名空格回退逐字优先、E2E 歧义清单可召唤形式/三类归因/shadowed 指路/missing 逐字节）；T6 shadowed 条目断言同步 `rep` 字段。全量 `npm test` 0 fail。版本三处 bump 2.13.7（`package.json` / `dsh.plugin.json` / `lib/index.js`）。

## [2.13.6] — 2026-11-10

### Fixed

- **项目层锚点 cwd 缝——档案/任务板/续跑/写锁等 8 处从宿主进程 cwd 改为 summon 会话 cwd（T1 `001533d`, `lib/session-cwd.js` + `lib/tools.js` + `lib/index.js`）**: 新增单点解析缝 `resolveSessionCwd`（显式 `cwd` 参数 > 宿主会话 cwd（`workingDirectory get(session)`，降级 `exec.agent.session.header.cwd`）> `expertTools.cwd` 配置 > `process.cwd()` 兜底），专家档案、任务板、续跑、写锁等 8 处项目层锚点全部改经此缝注册/解析，不再固化宿主进程 cwd；`summon_expert`/`summon_experts` 增可选 `cwd` 参数（不传行为不变）。
- **专家档案键别名反查（T2 `bee8979`, `lib/expert-profiles.js`）**: 档案键以惯用名（roster-aliases）或花名册显示名（title）书写时归一为原生名命中；`groups.members` 同缝归一；未传/查不到行为不变。
- **文档：项目层档案路径表述勘误（T3 `f09d8d5`, `README.md`/`README.zh.md`/`skills/expert-orchestration/SKILL.md`/`issues/issue-1-reply.md`）**: 对齐 2.13.6 解析缝语义（T1）；另落盘 issue#1 跟进评论稿 `issues/issue-1-followup.md`（待编排者审后发布）。

## [2.13.5] — 2026-11-09

### Added

- **专家分组 model：groups/defaults 与三级优先级链（issue#1，`lib/expert-profiles.js` + `lib/tools.js` + `lib/index.js` + `lib/remote.js`）**: 档案文档 `expert-profiles.json` 顶层新增两个保留键（T6 `b3466d3` 解析 + T8 `fd84f62` 接线）——`groups`：`{"<组名>": {"model": "...", "members": ["<专家名>", …]}}` 领域组级默认（成员名集合指向专家，两目录均可用，同名组项目层覆盖全局层）；`defaults`：`{"model": "..."}` 全档案兜底。生效优先级链**逐专家 > 领域组 > defaults > 未设置=主会话模型**——领域组按声明顺序取首个命中组（未声明 model 视为组层无值继续下落），多组同时声明取声明在前的首个并 stderr 告警；组层/defaults 层 model 以 profile.model 形态过 agentOptions 能力预检。解析读宽松（字段级容错非法值忽略告警）、写严格（设置页校验）；groups/defaults 仅承载 model（effort 留扩展位）；无 groups/defaults 行为逐字节一致（T8 回归硬门）。设置页新增「专家档案」分区（T10 `beda70d`）：逐专家 model/effort 编辑、组列表/组级 model/成员归组带来源 badge、defaults 兜底行、生效来源徽标（逐专家/组/兜底/主会话模型）；远程读写经 wire 薄委托接通（T13 `a1e46b4`，原子写+滚动 `.bak`）。SKILL.md §6 档案段同步补 groups/defaults 说明。回复稿见 `issues/issue-1-reply.md`（待编排者审后发布）。
- **回复语言选项 replyLanguage（issue#2，`lib/host-settings.js` + `lib/tools.js` + `lib/messages.js` + `lib/index.js`）**: 宿主设置页 Config 新增 `replyLanguage`（`zh|en`，默认 `zh`，volatile，T7 `ff618d3`），env `DSH_EXPERT_REPLY_LANG` 精确 `en`/`zh` 覆盖优先于 Config；读取端缺省/缺失/非法值一律降级 `zh` 零变化。`lib/messages.js` zh/en 字典 39 key 收口全部 lib 注入协议行（auto-claim/自动续领/预算/振荡/断点续跑/经验提示头/effort 预检告警，T9 `3d90d60`）——scope 为**插件生成的提示与协议行**（人读行+模型可读行），`【】` tag 与 console 前缀不译；zh 逐字节一致契约保持（中文行为严格 no-op）。`lib/index.js` apply 一行透传 + wire 收口（T13 `e0e158c`/`a1e46b4`），设置页开关改后新 summon 即时生效。SKILL.md 任务书模板固定段与 persona 正文翻译不在本期（协议面改动需对照实验）；经验池内容、python 工具输出不在本期。回复稿见 `issues/issue-2-reply.md`（待编排者审后发布）。

## [2.13.4] — 2026-11-04

### Fixed

- **选择任务板页点击候选卡无响应——真根因 ReferenceError: switchBoard is not defined（T13, `lib/client.js`）**: 真实宿主取证点击候选卡 pageerror `ReferenceError: switchBoard is not defined`、选择页原地不动。根因：d44e61b 将 `switchBoard` 定义于 `[sessionId, io]` effect 闭包内，而 render 作用域 4 处裸引用（选择页候选卡 onClick、工具条板菜单确认项与选项项共 3 处 + 候选卡）——effect 未挂载/未执行时 render 路径裸引用必然 ReferenceError。修法：effect 闭包内 `apiRef.current = { refresh, redetect, switchBoard }` 桥接真身（lib/client.js:3284），render 作用域新增唯一入口 `requestSwitchBoard(file)`（lib/client.js:3553，守卫同 redetect/manualRefresh 模式，effect 未挂载时静默忽略），4 处裸引用调用点改经它。
- **移动端触屏 tap 点击候选卡兜底（T11, `lib/client.js`）**: 触屏 tap 的 click 合成可能被宿主交互层抑制（touchstart/pointerdown preventDefault 禁 click 合成；Chrome 156 实测位移 ≥16px 走 pointercancel，pointerup 不投递）。新增纯函数 `tbIsTap(down, up)`（同 pointerId、勾股位移 ≤ TB_TAP_SLOP_PX=20、按压 ≤ TB_TAP_MAX_MS=500ms），候选卡 onPointerDown 记坐标、onPointerUp 按 tbIsTap 兜底触发 `requestSwitchBoard`；`switchBoard` 对同板重入幂等，click 后到不双重切板。候选卡样式补 `touch-action:manipulation`。边界：宿主真阻断 pointer 事件投递（inert/遮罩）插件内无法根治，只能宿主修复。

### Changed

- QA 静态页再生成：`public/qa-screenshots/qa-board-{compact,wide,xnarrow}.html`、`qa-multi-board-{dropdown,picker,s5,switched}.html` 共 7 页随 client.js 修复同步。

**测试指引**：回归钉子见 `test/client-taskboard.selftest.mjs`（tbIsTap 判定/requestSwitchBoard 桥接/守卫用例）；自测家族 `npm test` 全绿。版本三处 bump 2.13.4（`package.json` / `dsh.plugin.json` / `lib/index.js`）。

## [2.13.3] — 2026-11-03

### Fixed

- **commit-msg 门禁方案 B：三查②存在性校验与 ③scope 背书分离（T1, `skills/expert-orchestration/tools/taskboard.py` `_hook_three_checks`）**: 旧语义「消息中全部任务 id 均须在板内且该板内 running」与收口时序冲突——收口提交引用的任务在提交时点必然尚未 done，收口后引用已完结任务又被拒。方案 B 把两件事分离：② 改**存在性校验**——id 在板集任一板内**存在即过**（running 或终态 done/failed 等均合法），板外假 id 仍拒（防「T1 T999」夹带未核 id）；③ scope 并集**含终态条目**——已完结任务的 scope 仍可背书提交文件（running_hits 改取全部 hits）。防夹带语义保留。hook 指纹 `_HOOK_PROTOCOL_VERSION` v1→v2：旧版 hook 凭指纹标记行认得，`--install-hook` 原地升级覆盖（同步 HOOK_TEMPLATE 注释/docstring/cmd_install_hook 提示文案）。测试见 `test/hook-multiboard.selftest.mjs`（反转与新增用例，见下）。
- **mutation 登记表 24 处行号漂移修复 + 2 处锚点修正（T5, `test/mutation-gate.selftest.mjs`）**: HEAD 既有（非本次引入）登记行号与 `taskboard.py`/`bus.py` 实际锚点行漂移 24 处（如 TB-receipt-contract 2564→2623、TB-event-hash-chain 429→433）；2 处锚点修正——TB-event-hash-chain 改指实际锚点行，BUS-corrupt-quarantine 的锚点串 `os.replace(path, path + '.corrupt')` 在 bus.py 已非唯一（v2.13.1 T2 毒消息自愈新增同形行）改写为唯一串。修复后 `DSH_EXPERT_MUTANTS=1` mutation 29/29 探针捕获全绿。

### Changed

- **hook-multiboard 测试反转 + 跨板用例（T2, `test/hook-multiboard.selftest.mjs`）**: 原「done 后引用拒绝」用例按方案 B 反转为「done 后引用合法」正向用例（scope 仍约束）；「done 板 scope 不背书」改写为「done 板 scope 现背书，scope 并集=src+docs，提交过」；新增跨板「一板 done 一板 running 同 id」用例；夹带板外假 id 拒、scope 超界拒等负向用例保留。
- **文档同步（T3, `skills/expert-orchestration/SKILL.md`）**: §4 门禁执法平面与 §9 工具速查两处语义措辞与代码同源改写（存在性校验、终态 scope 可背书、防夹带语义保留说明）；README 无需改动；全仓旧措辞「须在板内且 running」零残留。

**测试指引**：自测家族 `npm test` 全绿（含 `test/hook-multiboard.selftest.mjs` 反转/新增用例）；变异族 `DSH_EXPERT_MUTANTS=1 npm test`（29 点探针捕获全绿，默认 skip）。版本三处 bump 2.13.3（`package.json` / `dsh.plugin.json` / `lib/index.js`；修复 8d4c4be 起 `dsh.plugin.json` 漏 bump 漂移）。

## [2.13.2] — 2026-11-01

### Fixed

- **宿主 ≥0.2.2-alpha.2 上 preset 整卡「加载失败」（list-agents 行导出探测门控）**（`agent.cordis.yml` → `cordis.patch.yml` delegation 组，测试见 `test/preset-list-agents-guard.selftest.mjs`（新套件））: 宿主 0.2.2-alpha.2 的 `dsh-tool-subagent-control` 把 `list_agents` 收编进主行（`apply()` 内 `registerListAgents`）并删除 `./list-agents` 子路径导出（0.2.1-rc.5 实测仍导出且主行不注册）；preset 声明面的 `tool-subagent-list-agents` 行因此在 ≥0.2.2 宿主解析不到模块——loader 不给 fiber，registry `auditRows` 记 `never started`，`agentPresets.list()` 给整卡打 broken「加载失败」（真机 0.2.2-alpha.2 + 2.13.1 复现：隔离进程内 boot + `ctx.agentPresets.list()` 实测 broken=`tool-subagent-list-agents (…/list-agents): never started`）。修复：该行加 `disabled: !!js` 导出探测门控——`createRequire(process.argv[1])`（dsh bin，与 loader 解析宿主包同域）resolve 子路径：可解析（≤0.2.1，主行不注册 list_agents）→ 保留行；解析不到（≥0.2.2）→ 停用行，`list_agents` 由主行提供；探测自身失败一律停用（宁可少一个工具，不让整 preset broken）。隔离复现环境（拷贝 live home/profile、进程内 runProfile + `ctx.agentPresets.list()`）修复前后对照：修复前 broken 同上，修复后 expert-orchestrator 行无 broken 字段。

## [2.13.1] — 2026-11-01

### Fixed

- **commit-msg hook 多板运行时解析（治本）**（T1, `skills/expert-orchestration/tools/taskboard.py`）: 未固化 `--board` 时，hook 运行时以 `git rev-parse --show-toplevel` 取提交所在仓库根（取不到降级 `pwd`），扫描其 `.expert-taskboards/` 下全部 `*.json` 板联合三查——任务 id 在**任一板**内且该板内状态 running 即通过，scope 并集跨板取；worktree 私有板（`.agents/worktrees/<id>/.expert-taskboards/`）由此可过查，主仓单板行为向后兼容。测试见 `test/hook-multiboard.selftest.mjs`（新套件）。
- **bus 毒消息自愈（message_invalid 三路径隔离续行）**（T2, `skills/expert-orchestration/tools/bus.py`）: 发件箱 flush、收件箱 read、ack 三路径对「可解析但缺必备字段」的 `message_invalid` 毒消息统一自愈——`.corrupt` 隔离（原文件内容逐字节保留）+ stderr 告警 + 跳过该条继续处理其余；投递/读取不再被单条毒消息卡死。发件箱侧游标零涉及（毒条目在投递循环前移出队列，不回退不前跳）；收件箱截断 JSON 残件维持既有显式报错不变（从未完整落盘与投递后损坏是两类异常）。测试见 `test/bus-poison.selftest.mjs`（新套件）。

### Changed

- **回执契约违规提示收敛单一文案源**（T3, `lib/tools.js`）: `receiptContractHint` 导出为回执违规人类可读文案的单一来源，三个消费点与 `claimFailureReason` 窄分支全部经此出文案，消除两套括号措辞（`'（缺:error）'` → `'（缺 error）'`）。

## [2.13.0] — 2026-11-01

### Fixed

- **T3 竞态用例可执行位收口（关闭 [2.9.0] Known issues 第 1 条）**（`test/tools.selftest.mjs` T3 race group）: START-barrier 竞态用例的 CHILD 不再直接 execve `taskboard.py`（git 存 100644、NAS 树强制 rwx 掩盖依赖——干净 clone 会假失败），改经 `python3` 间接执行（与生产面 `lib/tools.js` `spawn('python3', …)` 同形态），干净 clone 不再依赖可执行位。[2.9.0] Known issues 第 2 条（WP-8(a) 裸 checkout 耦合）仍开放。

### Changed

- **回执 JSON 契约严格化**（T2, `skills/expert-orchestration/tools/taskboard.py` + `bus.py` + 消费端 `lib/tools.js`）: 全部 stdout 单行 JSON 回执按**精确键名**校验必备字段（键大小写敏感、无别名——'OK'/'Error' 等错大小写键不抵充）；必备字段缺失时生产端改发具名 `{"error":"receipt_invalid","missing":[...]}`（--json 信封为 `{"ok":false,...}` 前缀）、bus 收件箱消息缺 id/from/to/ts 时 read/ack 返回 `{"error":"message_invalid","path":...,"missing":[...]}`，均 exit 1 且绝不裸 traceback；消费端（auto-claim/续领/预算盘点）对契约违规给具名提示行「任务板回执契约违规：receipt_invalid（缺 …）」，不与 fail-open 静默混同。契约行落 `skills/expert-orchestration/SKILL.md` §7。测试见 `test/receipt-contract.selftest.mjs`（新套件）。

### Added

- **prompt corpus 自测**（T3, `test/prompt-corpus.selftest.mjs`）: 三处 corpus（`skills/expert-orchestration/experts/*.md`、`expert-methods/*.md`、`skills/expert-gestures/expert-*.md`）清单从事实源派生（readdir 枚举 + 与 `lib/expert-gestures.js` 花名册逻辑 import 对账，禁止手写清单）、逐文件非空 + frontmatter 必备键断言（键集按实测定）、两两归一化重复度上限（阈值实测现网分布：组内最大 dice 0.6699/0.2013/0.9494（手势文件共享生成模板，相似度天然高）、跨组最大 0.3086）+ 负样本自检。
- **变异测试族**（T4, `test/mutation-gate.selftest.mjs`）: 29 个安全/一致性锚点变异登记表（taskboard 22 + bus 7），逐点语义变异并断言被捕获（100% 捕获）；显式 `DSH_EXPERT_MUTANTS=1` 才启用，默认整文件 skip——**默认跑批 skip 计数 1→2**（原 1 skip=既有环境门控 e2e，新增 1=变异族门控），属预期基线变化。

## [2.12.2] — 2026-10-27

### Changed

- **done 泳道卡片全程单列（用户裁决）**（`lib/client.js`）: 移除 xl 档双列网格及 `data-eso-tb-xl` 附加档——done 泳道不再在 ≥1100 时切双列，卡片全程 flex column 单列排布；`data-eso-tb-xl` 唯一消费方已删，set/remove 源码一并移除（死属性清理）。规格文档（T1 §4.2/§5、T2 §回执清单）同步回写。

## [2.12.1] — 2026-10-26

### Fixed

- **done 泳道双列网格启用阈值 720→1100px（新增 xl 附加档）**（`lib/client.js`）: 修复默认分屏宽度下双列卡片过窄导致 CJK 任务名逐字竖排断行——双列网格改为仅在 ≥1100（`data-eso-tb-xl`）时启用，720–1099 区间回落单列。

## [2.12.0] — 2026-10-26

### Added

- **多板切换器**（`lib/client.js` + `docs/taskboard-visual-spec-v2.md` §9 + `docs/taskboard-sidebar-ux-spec-v2.md` §12）: 任务板新增多板切换能力——选择页与工具条下拉双入口；换板经受控重载完成；刷新永不换板（缓存/URL 均不改目标板）；L3 语境键扩展为两级（sessionId+board）；宽档下拉列宽 168px 修复（`minmax(168px, …)`）。QA 截图与页面见 `public/qa-screenshots/`（`multi-board-*.png` / `qa-multi-board-*.html`）。测试见 `test/client-taskboard.selftest.mjs` 增补用例。评审结论见 `docs/review-multi-board-t5.md`（pass）。

## [2.11.4] — 2026-10-25

### Fixed

- **P0：任务板样式未注入宿主——TB_CSS 注入缺失修复**（`lib/client.js`）: 任务板 UI 重做后样式常量未实际注入宿主文档，呈现层无样式生效。补齐注入路径并配静态断言钉死。

### Changed

- **任务板呈现层重做（方向 C 结构面板）**（`lib/client.js` + `docs/taskboard-visual-spec-v2.md` + `docs/taskboard-sidebar-ux-spec-v2.md`）: 按已评审通过的视觉与侧栏 UX 规范重做任务板呈现层为方向 C 结构面板；含 QA 页与三档（wide/compact/xnarrow）截图（`public/qa-screenshots/`）。评审结论见 `docs/review-taskboard-ui-v2-t4.md`（T4 第 2 轮 pass）。

### Fixed

- **3×P1 回炉修复**（`lib/client.js` + `test/client-taskboard.selftest.mjs`）: 评审标记的 3 个 P1 问题按评审意见回炉修复；`test/client-taskboard.selftest.mjs` 增补 8 个用例钉死 P0 注入与 P1 修复点。版本三处 bump 2.11.4。

## [2.11.3] — 2026-10-24

### Fixed

- **任务板注册块在 rc.3 宿主时序竞态下未注册——注册块移入 `ctx.inject(["remote.workspaceFiles","sidebarRightTabs"], …)` 内层插件**（`lib/client.js` + `test/client-taskboard.selftest.mjs`）: [2.11.2] 的属性访问主途径（`ctx.remote.workspaceFiles`）在 rc.3 宿主仍失效。根因：扁平服务键 `remote.workspaceFiles` 由 dsh-api-gateway `createNamespace` 注册（`super(ctx, "remote."+namespace)`），`ctx.remote.workspaceFiles` 属性访问经 cordis traceable proxy 借 `reflect.props["remote.<ns>"]` 解析到同一服务——两条路都只在 dsh-api-remotes 逐个 `await $mount` 完成后才存在；而本插件顶层 inject 只含 `remote`（gateway 构造即就绪），apply 同步读取时挂载未完成，读哪条路都是 `undefined` → `tbIo=null` → 注册块整体跳过。修复：任务板注册块整体移入 `ctx.inject(["remote.workspaceFiles", "sidebarRightTabs"], function taskboardServices(tbCtx) {…})` 内层插件（声明的服务就绪才激活，永不就绪恒 pending=fail-open 保持），与宿主规范时序对齐（先例 dsh-client-ui-sidebar-files）；内层读法改为 `tbCtx.remote.workspaceFiles` 属性访问，0.1.7 扁平键兜底为死代码删除；`sidebarRight` 不进依赖（仅点击时经 `ctx.get` 探测），顶层 inject 仍不含任务板三键（无 sidebar-right 能力宿主 fail-open 不拒载）；三道 fail-open console.info 诊断输出逐字保留。自测改为 5 个静态断言钉死（内层 inject 结构、属性访问主途径+兜底删除、顶层 inject 不含三键、诊断输出逐字、四方法检查完整）。版本三处 bump 2.11.3。

## [2.11.2] — 2026-10-23

### Fixed

- **任务板可视化在 rc.3 宿主整体未注册——workspaceFiles 扁平服务键取值途径错误**（T6, `lib/client.js` + `test/client-taskboard.selftest.mjs`）: v2.11.1 在 rc.3 宿主重启后设置页恢复，但右侧栏无任务板 tab、无 guide 入口、无页头徽标。根因：`lib/client.js` 任务板能力探测段用扁平键 `ctx.get("remote.workspaceFiles")` 取 Remote，而 rc.3 宿主不存在该扁平服务键——dsh-api-remotes 中 namespace 是 `"remote"` 服务上的属性（endpoint `workspaceFiles/read` → namespace `workspaceFiles` → receiver=`remote.workspaceFiles`），且动态 ctx 守卫 `ctx.get(name)` 为无声明可选查找（CTX_VERBS 不含 inject），插件拿不到作用域注入 → 恒 `undefined` → `tbIo=null` → `if (tbIo)` 整块跳过（tab 注册、页头徽标全部未执行，仅 console.info fail-open）。修复：主途径改为属性访问 `ctx.remote.workspaceFiles`（动态 ctx 守卫对非 function 属性原样放行，先例 dsh-client-ui-sidebar-documentpreview 运行时同款取值），兜底再试扁平键 `ctx.get("remote.workspaceFiles")` 照顾 0.1.7 旧行形态，两者皆空才走 fail-open console.info 分支；list/read/stat/changes 四方法存在性检查原样保留；sidebarRightTabs/sidebarRight 探测与 `if (tbIo)` 结构不变（其 `ctx.get` 可选查找经 reflect.provide 根作用域，本就正确）。`test/client-taskboard.selftest.mjs` 增补 2 个静态断言钉死（属性访问主途径 + 扁平键兜底、四方法检查完整）。版本三处 bump 2.11.2。

## [2.11.1] — 2026-10-23

### Fixed

- **设置页渲染崩溃——`ExpertSourcesSettings` 的 `expandedSources` 未定义**（T5, `lib/client.js` + `test/client-settings.selftest.mjs`）: 生产环境设置页渲染即崩：`ReferenceError: expandedSources is not defined at client.js:1689 (Array.map at ExpertSourcesSettings client.js:1677)`，React 边界捕获后 slot `plugins.bundle.config` 崩溃、设置页不可见。根因：[2.11.0]（T2）重构时丢弃了来源行 disclosure 展开状态声明（`expandedSources`/`setExpandedSources`），但保留了对它的全部消费——rows 渲染 `expandedSources.has(source.id)`（client.js:1693）、`toggleExpandedSource` 闭包 setter（不可变 Set 增删）、disclosure 按钮 `aria-expanded`/`aria-controls` 接线、region Esc 收起回焦。修复：hooks 区补回 `var expandedSourcesState = React.useState(new Set())` 三行声明（与既有 setBusy/confirmId 等风格一致，ux-spec §3.3 Set 多开语义不变），既有 toggle 接线原样复用、零新样式；自测新增静态断言钉死（useState(new Set()) 声明 + setter 不可变更新 + 声明先于首次使用 + aria/Esc 接线；组件闭包 hooks 非纯函数区、SET-PURE 提取覆盖不到，故按静态断言从简）。版本三处 bump 2.11.1。

## [2.11.0] — 2026-10-26

### Changed

- **设置页可视化——单列锚点分区 + `.eso-set-*` token 化重构**（T2, `lib/client.js` + `test/client-settings.selftest.mjs`，设计规格 `docs/settings-visual-spec.md` / `docs/settings-ux-spec.md`）: 插件设置页（slot `plugins.bundle.config`）按两份 v1.0 规格落地。**IA 重排**：单列滚动 + 顶部锚点分区条（页头→推荐→来源→去重→自定义专家→镜像→添加；`scrollIntoView` 尊重 prefers-reduced-motion），去重区无组无冲突时整区隐藏，来源空态给"添加来源"跳转链接；**CSS token 化**：旧 `.eso-*` 面样式整块替换为 `.eso-set-*`（三层底色/彩色纪律/字号字重/间距全按 visual-spec），颜色债（#e5484d、#fff、#1f2328、rgba 灰）清零，唯一豁免弹窗 scrim rgba(0,0,0,.5)，动效仅 4 个且 prefers-reduced-motion 归零 + document.hidden 暂停脉冲；**控件规格**：switch 28×16（input checkbox 外观覆盖）、6px 状态点（downloading 2s 脉冲、verifyFailed/scanRejected/error 语义色）、徽标 data-kind 五态（recommended/representative/shadowed/builtin/custom）、danger 两步删除 filled `[data-confirm]`、镜像脏态 `[data-dirty]` + 未保存提示、自定义表单卡 + prompt 字数 ≥18000 转 warn；**去重**：shadowed 成员改语义灰阶 `[data-shadowed]`（废除 opacity 弱化），恢复默认/设为代表降为 linkbtn；**弹窗统一 alertdialog**：ack/scan/rec 三确认弹窗统一 `renderConfirmModal`（focus trap + 关闭焦点还原 + 取消侧 autoFocus + Esc=取消 + overlay 点击不关），风险弹窗标题前置 6px error 圆点；**无障碍**：锚点导航 aria-label、全局反馈带 error alert + notice aria-live、行级 disclosure 可多开（aria-expanded/aria-controls + 折叠态 visibility 移出 Tab 序 + Esc 收起回焦）、busy 全局单通道禁用面；**乐观锁冲突文案**：mutate/runSetEnabled/runFetch/runApplyRecommended 统一走 `globalErrorText`（conflict → settings.conflictGeneric 全局文案，自定义区保留 custom.err.conflict）；**纯函数区**：`// SET-PURE-*` 标记隔离（computeRecommendedPlan/statusToneOf/statusTextToneOf/looksLikeSourceUrl/parseMirrorPrefixes/mirrorPrefixesValid/errorKeyOf/findingText 等），新增 `test/client-settings.selftest.mjs`（new Function 提取，先例 TB-PURE）；**词条**：zh+en 各新增 10 键（nav.* 七锚点/mirrors.dirty/settings.conflictGeneric/sources.expandHint）。Remote 契约与 14 个 Remote 方法调用语义未动；零新依赖、零构建步骤。

## [2.10.0] — 2026-10-25

### Added

- **任务板可视化——右侧 Sidebar 自定义 tab 看板 + 会话页头徽标**（T1, `lib/client.js` + `test/client-taskboard.selftest.mjs`，设计规格 `docs/taskboard-visual-spec.md` / `docs/taskboard-sidebar-ux-spec.md`）: 编排任务板在 web client 一等公民化。**Sidebar tab**：`ctx.sidebarRightTabs.register`（能力探测 fail-open，缺失 console.info 跳过不影响其余功能）注册 `{id:'dsh-expert-orchestrator/taskboard', kind:'expert-taskboard', patterns:['dsh-resource://file/**.expert-taskboards/**'], priority:'extension'}` + guide 入口，正文进 slot `sidebar.right.pane.tab`；**数据通道**：workspaceFiles list→read 编排，顶层恰一个 `*.json` 才渲染（0 个指引空态 / 多个歧义候选列表，宁漏勿错），parseBoard 宽容校验，changes watch 防抖 500ms + stat 版本比对 keyed diff 刷新（UI 态全保留、滚动锚点回滚），tab.signal abort 全释放、tab.visible=false 暂停；**看板 UI**：四泳道（需要注意→进行中→待处理→已完成，未知状态落需要注意并标注）、阻塞=卡片徽标（dep 指向 status≠done，环/未知 id 防御）、手风琴单开、深链 `#task=T3` 自动展开+2s 高亮、任务≥8 时工具条筛选（状态多选 chips+owner 单选+仅看阻塞）、窄 <720px 纵向分区/宽 ≥720px 四列 grid（容器 ResizeObserver）、刷新 150ms opacity 无 FLIP、无 toast（aria-live 播报）；**页头徽标**：slot `conversation.session.header.actions` 挂载读一次+30s 轮询 running 数（running=0 不显示，>99 显 99+），点击 `sidebarRight.openTab`；**样式**：`.eso-tb-*` 全套只用产品 `--dsw-alias-*`/`--dsw-radius-*` token，动效仅 4 个且 prefers-reduced-motion 归零；**无障碍**：disclosure/aria-expanded/aria-live/roving tabindex（↑↓/Home/End/Esc）；**测试**：纯函数区（resolveBoard/parseBoard/groupByStatus/computeDepBadges/countRunning/diffCount）以 `// TB-PURE-*` 标记从源码提取后 node --test（零构建零新依赖）。

## [2.9.9] — 2026-10-24

### Changed

- **插件设置页入口迁至「插件」选项卡 plugins.bundle.config**（T10, `lib/client.js`）: 组合包详情页渲染 ExpertSourcesSettings，`settings.section` 注册移除；实现见 feat commit 17922ab（`lib/client.js` + `docs/source-management-design.md`），本发版不含 lib 逻辑改动。

### Removed

- **settings.nav 死键**（settings.section 挂载时代的导航 locale 键）。

## [2.9.8] — 2026-10-16

### Fixed

- **适配 DSH 0.2.1-alpha.4 — subagent spec 删 `persona`/`toolFilter` 增 `agentPreset` 的破坏性变化（能力分支双轨，per-summon Agent Preset 通道）** (dsh-expert-alpha4 T3/T6, `lib/tools.js` + 新增 `lib/summon-preset.js` / `lib/summon-preset-restrict.js`): **宿主破坏性变化（源码实证）** — alpha.3/4 的 spawn 路径删去 `request.persona`/`request.toolFilter`（composition 只读 `agentPreset`，直传键被静默丢弃），且声明行内 `toolFilter: {deny: []}` 在 alpha.3/4 挂载期触发 `apply()` throw（dsh-tool-subagent `lib/index.js:355`）、caps 硬门禁对 alpha.3/4 spawn 全体 fail-fast——2.9.7 在新宿主上 summon 不可用。**应对 — 能力分支双轨**（运行时能力探测，非版本号硬编码）：`caps.agentPreset === true` → **preset 通道**（`runExpert` 跳过 persona/toolFilter 硬门禁，request 只带 `agentPreset`）：per-summon Agent Preset 定义 = persona 行（dsh-persona prefix，同 section 同序等价交付）+ 工具组合静态副本（standing preset `config.plugins` 逐行副本——副本缺失则专家对组合层核心工具全部失明，2.9.5 视域纪律）+ 收窄行（仅 toolFilter 非空时携带，generation scope 挂载期 `ctx.tools.restrict({deny})`，全局层收窄语义与直传通道等价）；定义按内容键 sha256 去重、注册幂等（Duplicate 复用）、resolve(id) broken 预检 fail-fast、disposer 挂插件卸载面，服务存活期**永不主动注销**（continuable 冷恢复经 historical descriptor mount id，注销即断点续跑断裂——persona 热改产生新 hash 定义累积为已知取舍；T12 起改为「用完即注」，见本节末条）。**递归防护升级**：delegation 组（subagent/subagent_fork/workflow/ralph 等）在组合级整组省略——派生工具在子代理 scope 链上**结构性缺席**，强于旧 deny 名单（generation 层名字全局视域探不到、deny 进不去的 2.9.3/2.9.5 已知残余由此闭合），宿主 `maxDepth=1` 深度熔断继续兜底。`caps.agentPreset !== true`（≤alpha.2）→ **直传通道零变化**：persona/toolFilter 硬门禁原文逐字保留，request 仍带 persona/toolFilter，payload 逐字节不变。**明示降级面（行为差异，用户须知）**：档案 `tools.allow` 白名单在 preset 通道**降级为 console.warn + deny-only、不执法 allow**（allow 名单出自插件 ctx 全局枚举视域，遮蔽不到本 generation 副本层工具，照搬会重蹈 2.9.5「allow 全遮蔽」缺陷）；提示级剪除不受影响。
- **声明行删除 `toolFilter: {deny: []}`** (T3-①, `agent.cordis.yml` + `cordis.patch.yml` 重生成): tool-subagent/tool-subagent_fork 两行 config 删 toolFilter 键——alpha.3/4 从「挂载期 throw」变为合法缺省；≤alpha.2 侧空 deny 经宿主编译为空 deny 集 = 无过滤 no-op，删键后不透传不 restrict，两种形态有效语义等价（逐项核实），无回归。
- **T10 — preset 通道执行期获取 `agentPresets` 服务改为注入式读取，修复真机 summon 全体 fail** (T10, `lib/summon-preset.js` + `lib/index.js` 注释): **根因（行号证据）** — 插件 apply 的 ctx 是 cordis Proxy，`inject` 声明未含 `agentPresets`，属性面直取在 cordis `ReflectService` get trap 中直接 throw（抛点 `cannot get property "agentPresets" without inject`），`ctx.get` 兜底不可达；且 `agentPresets` 由兄弟 fiber 提供，get trap 上溯链永不可达——「不声明 inject 就算服务存在也拿不到」。**否决「加进 inject 声明」**：cordis inject 为硬依赖（缺 impl → 服务拒载），≤alpha.2 宿主无 agent-presets 服务会令插件整体拒载，破坏直传通道零变化约束。**修法**：`agentPresetsService(ctx)` 重写为 `ctx.get('agentPresets')` 注入式读取优先（与宿主 registry 自身用法同型，服务未提供返回 undefined 由既有 fail-fast 文案接管）、属性面兜底且 catch 按缺失处理；`lib/index.js` 注释写明 `agentPresets` 刻意不声明的原因防后人回填引爆旧宿主。新增 2 例回归单测复刻真机 Proxy 形态（先 `assert.throws(/without inject/)` 钉死 mock 失真再跑全链）。
- **T12 — per-summon preset「用完即注」（用户裁决方案 A：preset 列表只保留主 expert 入口）——引用计数 + run 收尾边沿注销** (T12, `lib/summon-preset.js` + `lib/tools.js` + `test/tools.selftest.mjs`): `ensureSummonPreset` 成功路径（缓存命中/新注册/Duplicate 复用皆算）引用 +1，`runExpert` 收尾边沿（成功/失败/锁拒+兜底 finally，幂等）-1，归零调 register 返回的 unregister（宿主 disposer 幂等实证）并清缓存项防悬空 id；负数/未知键/无句柄 fail-open warn；插件 unload disposer 兜底不变。run 在途（含中断自动续跑窗口）计数 >0 定义必存活（冷恢复在途保护）；**冷恢复边缘损失如实声明**：run 收尾后同进程重物化窗口不再保障（coldResume `presets.mount(id)` 将 not-found），跨重启本就随 registry 内存态消失——设计详见 `dsh-expert-alpha4-t3-design.md` §用完即注。直传通道（≤alpha.2）零变化；`node --test` 301 例 300 过 0 挂 1 skip（既有环境门控）。

### Verification

- **真机验证（T8，alpha.4 六项实机 PASS，判定 pass-with-notes）**：preset 注册（首轮 fail → T10 修复 → 重启复测通过，fail-fast 路径真机实证过一次）→ 挂载+resolve → persona 到达 → 工具视域/delegation 组缺席 → 收窄名单（deny-only 不误伤核心工具）→ 注册幂等（Duplicate 复用）；部署面 sha256 与工作树全一致，`node --test` 全量 295 例 / 294 pass / 0 fail / 1 skip（既有 git 不可用环境门控，非本次引入）共 4 次全绿。
- **验证局限（如实声明）**：①冷恢复重挂、②agentOptions 预检、③档案 allow warn 降级、④直传通道 ≤alpha.2 回归——四项仅单测覆盖、未实机演练（触发条件需人为中断在途会话或另一代宿主授权面；其中冷恢复重挂风险最高，列为发布后首批真机回归项）；alpha.3 双轨同样仅单测覆盖（用户裁决接受「单测覆盖 + 局限如实记录」口径）。四项经风险评估均不阻塞发布。
- **评审**：同意，无阻断。

## [2.9.7] — 2026-10-12

### Added

- **经验池维护约定（SKILL.md §8）**：三层经验池（全局 lessons.md / 项目 .expert-lessons.md / 专家 expert-lessons/<slug>.md）的维护纪律成文——可逆归档替代删除（lessons-archive.md 保留日期+原因+原文；专家池受 2000 字符注入预算约束可直删但批量整理前快照）、软顶与修剪候选（全局 ≤15 条 active、专家池 ≤3 条/文件，超顶只出清单交用户裁决不静默驱逐）、整理触发器（超顶/大交付收口/30 天未被引用标「待复核」）、整理前快照（`.expert-lessons-history/` 保留最近 5 份，never destroy）、过时判定与改写纪律（改写为「注记+原因+日期」优先，删除须用户显式裁决）。lessons.md 头部加指针行声明约定权威以 SKILL.md 为准（本文件属 USER_DATA，只缺才补、永不覆盖）。
- **git 实施类任务默认启用工作树插件（routing.md + lessons.md seed，能力探测门控）**：使用说明新增默认约定 bullet + 路由表新增「git 实施 / 分支与历史操作」行（首选 git-workflow-manager）；git 写型任务书默认要求 create_worktree 隔离改动（合并回主干+清理写入完成定义），第一判据为本会话工具清单是否注册 `create_worktree`（仅 DSH ≥ 0.2.1-alpha.2 提供且需 GUI 插件页启用）——未注册静默降级回主检出改动并收紧写互斥，不报错、不询问。lessons.md 同步沉淀 2026-10-12 用户裁决条目（含使用前提与实测行为：无仓库路径参数、cwd 自动切换、readOnly 专家需编排者预建）。

## [2.9.6] — 2026-10-11

### Reverted

- **2.9.5 的递归防护 allow 白名单派发整体回退为 deny-only（2.9.3 稳定语义）** (dsh-expert-296 T1, `lib/tools.js` + `test/tools.selftest.mjs`): **实机冒烟实证**——allow 视域出自插件 ctx 的无参 `schemas()` 全局枚举，该视域只得 **34 个 MCP 连接器类工具**（+ `working_directory`），preset 组合层核心工具（read/write/edit/bash/glob/grep/web/todo/skill）全部不在视域→`buildRecursionAllowList` 求交后发出的 allow 白名单把被召唤专家的核心工作工具**全通道遮蔽**，主委派通道实质不可用。回退内容：`resolveProfileEffect`（`lib/tools.js:472/:483`）与 summon 发射点（`lib/tools.js:1483/:1509-1517`）不再叠加递归 allow，档案未配置 `tools.allow` 时一律 deny-only——deny 恒为全局层确证子集（真机 = `list_experts`/`summon_expert`/`summon_experts` 3 名，2.9.3 稳定语义）；档案自带 `tools.allow` 的既有语义（#19）不变。`buildRecursionAllowList`（`lib/tools.js:201`）**保留本体、退出全部调用路径**，停用注与可复用条件齐备（`lib/tools.js:178`）：待宿主提供「子代理工具级遮蔽缝」（枚举/探测视域完整覆盖将被 allow 遮蔽的全部 inherited 层，视域 ⊇ 核心工具全集）后方可重新接入。用例钉死（`test/tools.selftest.mjs`）：派发 `toolFilter` 仅 deny 键、全局视域含核心工具也不发白名单（`:6709`）、降级态同样 deny-only（`:6763`）、`resolveProfileEffect` 无 allow 键且核心工具保持可见（`:6792`）；`npm test` 282 tests / 281 pass / 0 fail / 1 skipped（skip 仍为环境耦合 e2e 用例）。

### Fixed

- **递归防护残余面的执法与管控口径（如实声明，非代码修复）**: allow 回退后 `subagent`/`subagent_fork` 派生面由宿主 `maxDepth=1` 深度熔断覆盖（2.9.3/2.9.5 两轮实机有效）；`workflow`/`ralph` 引擎派生旁路为**已知残余**（deny 探测视域看不到 generation 层注册名），管控=任务书纪律 + origin-chain 溯源 + 上游特性请求方向（宿主提供子代理工具级遮蔽缝，即 `buildRecursionAllowList` 可复用条件）。

## [2.9.5] — 2026-10-11

### Fixed

- **2.9.4 summon 派发全量被拒 — deny 名单混入「召唤者可见 ⊋ 子代理可 restrict」的名字，宿主 spawn 期 restrict 校验整链拒绝** (dsh-expert-294 回炉终版 P0, `lib/tools.js` + `test/tools.selftest.mjs`): **根因（源码行号实证）** — 实机 summon 即报 `tools.restrict() names unknown global tool "subagent"`（报错自带 known 清单、唯独无 subagent，而父会话可调 subagent）。子代理 spawn 期宿主 `applyChildComposition` → `childCtx.tools.restrict(toolFilter)` 的校验集 = `view(child).restrictableNames`（dsh-tools 0.2.1-alpha.2 `lib/index.js:2904`）= **inherited = 全局层 ∪ preset generation 层**（`:2960-2970`，own 层豁免 `:2962`）；而 2.9.4 的探测面 `schemas(exec.agent)`/`get(name, exec.agent)` 读的是 `view(召唤者).visible`（`:3021/:2994`），把召唤者 own 层与其更高祖先层（GUI 会话 preset generation，实机现场 subagent 所在层）一并计入——「召唤者可见集」与「子代理 restrict 校验集」是**两个集合**，且 schemas/get 这条 seam 只能读 visible、无法区分 generation 层与 own 层归属（子代理 scope 父经 `composeFrom`→`bindScopeParent` 绑到 preset generation key，dsh-agent-preset-registry `lib/index.js:701/:668-680`，召唤者 own/更高层不在子代理链上）。deny 传入召唤者可见的 subagent → 宿主校验即抛，**整次 spawn 被拒**。**修法 — 探测面回归全局单面**：`hostRestrictableNames(ctx)`（`lib/tools.js:91`）去掉 scope 参数、固定全局视域（无参 `schemas()`/`get()` 在 dsh-tools 即全局视域 `:3021/:2994`）；`restrictProbeFaces(ctx)`（`:111`）与 `filterRestrictableTools(ctx, names, label)`（`:141`）剔除召唤者 scope 视域面；`resolveProfileEffect(ctx, profile)`（`:456`）与 summon 发射点（`:1501`）删除 scopeCtx/scope 透传。deny 恒为全局层确证的子集（真机 = `list_experts`/`summon_expert`/`summon_experts` 3 名；全局层 ⊆ 任何子代理 scope 的 restrictableNames——view() 从 global 层起算 inherited `:2960`——是「restrict 不炸」的充分条件）。单面判定语义不变：确证已注册→保留；确证未注册→剔除 + console.warn；探测异常→保守保留；无探测缝→原样传递。附带加固：deny/allow 显式剔除保留 PTC 传输名 `run_code`（宿主 restrict 对其直接抛错 `:2903`，且 PTC 非原生模式下它在全局 visible `:2977`，探测面会误确证）。**代价（如实声明）**：只存在于召唤者更高祖先层/own 层的名字（实机现场 subagent）不再进 deny——其执法由宿主 `maxDepth=1` 深度熔断承担（2.9.3 真机实证有效）+ 本版 P1 allow 全局不可见执法补全。用例侧重构 + 新增 5 组（`test/tools.selftest.mjs`）：P0 主用例真机现场钉死（`:6665`，deny 只传全局确证名→spawn 通过）、probe 面同纪律收窄（`:6710`）、未注册收窄+warn/异常保守/无缝传递降级语义（`:6743`）、P1 求交与 null 退回（`:6769`）、P1 叠加与 #17 联动剪除（`:6787`）。`npm test` 282 tests / 281 pass / 1 skipped（baseline 280/279；skip 仍为环境耦合 e2e 用例）。
- **workflow/ralph 派生旁路可见性执法 — 递归防护 allow 白名单（宿主枚举面可用时由 deny-only 升级为全通道不可见）** (dsh-expert-294 回炉终版 P1, `lib/tools.js`): 新增 `buildRecursionAllowList(ctx)`（`lib/tools.js:185`）：宿主 `schemas()` 全局枚举面可用时返回「全局层注册名 − 递归防护清单 − run_code」动态求交；无枚举面或求交为空返回 null，调用方退回 deny-only，**绝不发空 allow**（dsh-tools `admits()` 对空 allow 把全部 inherited 判不可见 `:2642-2645`、`restrict({})` 双缺抛错 `:2898`）。叠加点：档案未配置 `tools.allow` 时 `resolveProfileEffect`（`:456/:468`）与 summon 发射点（`:1501`）在 deny 之外叠加 allow——dsh-tools 的 allow 对全部 inherited 工具生效（view() 只把「每个链上层都 admits」的 inherited 名放进 visible `:2968-2971`），preset 作用域派生工具（subagent/subagent_fork/workflow/ralph）不在 allow 即对被召唤专家**全通道不可见**；子代理 own 层豁免（`:2973-2976`），结构化输出等子代理自有机制不受 allow 遮蔽（dsh-subagent `attachStructuredRuntime` 装在 child own 层）。allow ⊆ 全局层必过 restrict 校验（校验集 = inherited ⊇ 全局层，`:2904/:2967-2970`）。**代价面（如实注明）**：allow 是白名单语义，generation 层上不属于全局层的全部工具（含将来新增的 preset 级工具）对被召唤专家一并不可见；枚举面缺失的部署退回 deny-only，派生面执法由宿主 `maxDepth=1` 深度熔断兜底（2.9.3 真机实证有效），不做假修复。

## [2.9.4] — 2026-10-10

### Fixed

- **2.9.3 的 scopeCtx 探测面真机未生效 — dsh-tools 视域方法 scope 为显式参数而 cordis 代理不注入，无参调用仍读全局视域** (dsh-expert-293-r2 T2 回炉, `lib/tools.js` + `test/tools.selftest.mjs`): **根因（源码行号实证）** — 2.9.3 新增的召唤者 agent scope 面（`exec.agent.ctx`）上调用 `schemas()`/`get(name)` 时不传 scope，而 dsh-tools 的视域方法把 scope 作为**显式参数**（`schemas(scope)` / `get(name, scope)`，dsh-tools 0.2.1-alpha.2 `lib/index.js:3021/:2940`，「omitted = the global view」），且 cordis Service 代理（cordis `lib/index.js` `createShadowMethod`）只把 `this.ctx` 重绑到访问方 ctx、**从不向省略的参数注入 scope** —— scopeCtx 面在真机退化成第二个全局视域面，preset 作用域注册名（subagent/subagent_fork/workflow，经 dsh-agent-preset-registry `composeFrom` 的 bindScopeParent 挂在 preset generation 层=祖先链层，绝不在全局层）双面双盲，被 `filterRestrictableTools` 判「definitively 未注册」剔除 → 真机 deny 收窄成 3 名（旧用例 mock `schemas = () => agentScopeNames` 零参返回作用域名，mock 绿真机红）。**修法** — 探测面显式传 `scope=exec.agent`（agent 对象即 scope key，dsh-agent-loop `lib/index.js:778` `createScope(loopCtx, this)`；宿主自用先例 dsh-tools `lib/index.js:1404` `registry.schemas(exec.agent)`）：`hostRestrictableNames(ctx, scope)` 对 `schemas(scope)/get(name, scope)` 显式传参；`restrictProbeFaces(ctx, scopeCtx, scope)` 的 scope **只透传给召唤者 scope 面**（插件 ctx 面保持全局视域——全局注册名即使被召唤者侧 restrict 隐藏也须由全局面确证保留）；旧代宿主 schemas/get 不收 scope 参数时忽略多余实参，行为与 2.9.3 一致（不回归）。用例侧 mock 重构为宿主形状（显式参数语义），双向钉死：传 scope=派发描述符 deny 7 名全保留 / 同一 scopeCtx 不传 scope→收窄 3 名（回归钉，防假形状 mock 回潮）。`npm test` 280 tests / 279 pass / 1 skipped（baseline 279/278；skip 仍为环境耦合 e2e 用例）。
- **deny 清单补口 `ralph`（6→7 名）— workflow 同构派生旁路** (dsh-expert-293-r2 T2 回炉, `lib/tools.js`): 源码实证 dsh-tool-ralph `lib/index.js:301` 工具名 "ralph"、`:331` `ctx.workflowEngine.start` 每轮 spawn 全新子代理——与 workflow 同为绕过 tool-subagent `maxDepth:1` 熔断的派生面（workflow 旁路证据同构），此前不在 deny 表=递归侧门。`EXPERT_TOOLS_DENY_LIST` 扩至 7 名。
- **workflow 引擎无深度配置缝 — toolFilter 可见性 deny 是唯一插件可达执法层（源码实证）** (dsh-expert-293-r2 T2 回炉, 核查结论): PtcWorkflowEngine.Config 仅 provider/maxConcurrentAgents/maxTotalAgents/maxItemsPerCall/syncTimeoutMs（dsh-workflow-ptc `lib/index.js:591-:597`），startChild 不传 maxDepth，startLocal 只认 request.maxDepth（dsh-subagent `lib/index.js:1402-:1405`）——**无宿主缝可配引擎派生深度**，cordis.patch.yml 域无需改动；preset 组合行 subagent/subagent_fork 的 `maxDepth:1` 是 tool 工具层熔断，对 workflow/ralph 引擎 spawn 无执法力，故 toolFilter 可见性 deny（spawn 期宿主 `applyChildComposition` → `childCtx.tools.restrict`）为唯一执法层，本版修复已覆盖。冒烟判据注记：生效判据为**描述符 `toolFilter.deny` = 7 名** `[list_experts, summon_expert, summon_experts, subagent, subagent_fork, workflow, ralph]`（2.9.3 真机为 3 名）+ 被召唤专家实调 **workflow 得 UNKNOWN_TOOL**；不要以 depth 报错为准。

## [2.9.3] — 2026-10-10

### Security / Fixed

- **summon 派发 toolFilter deny 收窄缺口 — 插件 ctx 全局视角对 preset 作用域注册工具双盲误判，防递归不变量执法失效** (dsh-expert-293 T1, `lib/tools.js` + `test/tools.selftest.mjs`): **根因** — 召唤时按宿主实际注册过滤 `EXPERT_TOOLS_DENY_LIST` 的探测只看插件 ctx 一个视角，而插件 ctx 是全局视角，看不见 preset 作用域（召唤者 agent scope）注册的 `subagent`/`subagent_fork`/`workflow` —— 三名被双盲误判为「宿主未注册」而剔除，被召唤专家实际仅剩 3 名 deny，防递归不变量（专家不可再召唤专家工具）失去执法面，10-09 已实证 depth-2 派生链。**修法** — 新增 `restrictProbeFaces(ctx, scopeCtx)`：探测面 = 召唤者 agent scope（`exec.agent.ctx`）∪ 插件 ctx 全局视角的并集，`filterRestrictableTools` 改为按面集合裁决 —— 任一面确证注册 → 保留（不收窄）；全部面均确证未注册 → 剔除 + `console.warn`（剔除不放宽防护，未注册名本就不可见）；探测缝异常 → 保守原样传递（退回宿主报错，不静默）。并集是安全上界：宿主 dsh-tools 子代理发射时 restrict 的校验集 = 子代理 restrictableNames（全局层 + 祖先链层），scopeCtx 可见集 ⊆ 该集合，不会引入 restrict 拒收的名字。**两侧失败模式均钉死回归用例**（`test/tools.selftest.mjs`）：已注册名（含仅 preset 作用域可见者）不收窄 / 真未知名不炸 spawn（剔除 + warn）。`npm test` 279 tests / 278 pass / 1 skipped（baseline 277；skip 仍为环境耦合 e2e 用例）。防递归不变量执法面恢复：被召唤专家 deny 恢复 6 名。

## [2.9.2] — 2026-10-10

### Hardened

- **并存选轨钉子用例 — 旧轨面与新轨面并存时保守选旧轨** (dsh-expert-292 T1-①, `test/tools.selftest.mjs`): two regression pinning tests lock the conservative track choice for transitional host generations that expose **both** faces at once. ①a registration guard — when `ctx.subagents.start` and `startActivation` coexist, `registerExpertTools` (`hasLegacyStart` takes priority) registers the expert tools and a summon launches through the legacy `start(providerName, request)` path with **zero** `startActivation` calls; ①b `detectResumeSeam` — when the legacy continuation face (`startContinuable`) and `startActivation` coexist, the seam returns the `legacy` track and the new track stays untouched (spec passed through verbatim). Both pins assert the new-track face is never invoked, so a future probe-order regression flips a red test instead of silently switching tracks.
- **门禁⑦键名正则放宽 — 数字/下划线/点键名块标量** (dsh-expert-292 T1-②, `lib/persona-vars-gate.js`): the block-scalar key segment of `BLOCK_SCALAR_RE` widens from `[A-Za-z-]+` to `[\w.-]+`, so block scalars keyed `v2.0: |-`, `prompt_1: |-`, `2nd: |-` are recognized and their `#`-prefixed lines are scanned as literal content (previously an unrecognized key left the block scalar unopened and the comment exemption could wave a `{{cwd}}` through — a false negative). The `?` complex-key branch is untouched (mutually exclusive — `?` is not in `[\w.-]`); the documented residual is fail-open (unrecognized exotic keys can only miss, never mis-flag literal content), with dedicated negative and no-regression cases (plain keys and `?` complex keys still recognized, `{{model}}` still passes).
- **门禁⑦扫描面扩至 24 files — expert persona md + 手势 md 纳入** (dsh-expert-292 T1-③, `lib/persona-vars-gate.js` + `scripts/scan-persona-vars.mjs`): default targets expand from the 2 declaration yml files to 24 files — `agent.cordis.yml` + `cordis.patch.yml` + every `*.md` under `skills/expert-orchestration/experts/` (11) and `skills/expert-gestures/` (11), via **directory full-scan rather than a manifest** so newly added expert/gesture md auto-enrolls (the price is an explicit fail if a directory disappears). `*.md` targets follow md-shape rules instead of the YAML persona-block state machine: frontmatter is stripped when properly delimited (metadata, not prompt-interpolated content; an unclosed delimiter fails strict — the whole file is scanned), the remaining body is scanned as literal content line-by-line (a `#` in md is a heading, not a YAML comment — the comment exemption does not apply), and the no-persona-block requirement is waived (the whole md body is the interpolation surface). A missing target directory is a `missing-dir` violation — never silently skipped. Gate ⑦ CLI: `PASS (24 files, vars ⊆ {provider, model})`. `npm test` 277 tests / 276 pass / 1 skipped (baseline 269; the skip remains the environment-coupled e2e case).

## [2.9.1] — 2026-10-10

### Fixed

- **Expert tools dead on host `0.2.1-alpha.2` — registration guard, one-shot launch and resume seam are now probe-based dual-track** (T1, `lib/tools.js`): the `0.2.1-alpha.2` host removed `SubagentRuntime.start` (verified line-by-line in host source, `lib/index.js:3032/:3268/:1430/:1862`), so the old registration guard — which required `ctx.subagents.start` — skipped expert tool registration entirely (`summon_expert`/`summon_experts`/`list_experts` never mounted), and the one-shot dispatch path still called the removed `start`. Fix, all capability-probed, with the legacy face byte-identical **except one deliberate addition: the old-host degradation fallback path now emits an explicit `console.warn` naming the cause (the `detectResumeSeam` item below) — degradation visibility is new behavior, not a zero change; every other legacy-track input/output face is unchanged**: **registration guard** — two-track (legacy `start` when present; new `startActivation` + `getProvider` otherwise); both missing keeps the existing `console.error` skip-without-crash behavior. **One-shot launch** — the new track calls `startActivation(spec)` with the spec contract verified against host source (top-level `provider`/`label`/`signal`; `request` embedding `prompt`/`parent`/`persona`/`toolFilter`/`agentOptions`; receipt `{childId, result, dispose}` with the same settlement shape as the legacy `run.result`); the legacy `start(providerName, request)` path is unchanged. **`detectResumeSeam`** — dual-track continuation probe (legacy `startContinuable` track; new `startActivation` track on alpha.2), with explicit degradation visibility: when the host exposes a continuation face but the provider lacks `prepareContinuable` or the settlement observer `ctx.on` is unavailable, the summon falls back to one-shot with a `console.warn` naming the cause — never a silent feature loss (`DSH_EXPERT_RESUME=0`/`''` remains an explicit, silent off).
- **Declaration-row `toolFilter.deny` statically named unregistered tools — the host `restrict` rejected the whole tool channel** (T2, `agent.cordis.yml` + `cordis.patch.yml`, generated artifacts regenerated): the two subagent rows carried a static `deny: [list_experts, summon_expert, summon_experts, subagent_fork, workflow]`; naming a tool the host has not registered makes the host's `restrict` validation reject the entire toolFilter channel instead of skipping the unknown names. Both rows are now `deny: []`; recursion protection is carried entirely at runtime by the summon-time intersection of `EXPERT_TOOLS_DENY_LIST` with the host's registered tool face (the v2.8 origin-chain/probe mechanism) — the static declaration no longer names plugin-registered tools at all.

### Added

- **Gate ⑦ — persona prompt-variable whitelist, toolized** (`lib/persona-vars-gate.js` + `scripts/scan-persona-vars.mjs`): every `{{variable}}` reference inside persona literal content (block scalars; comment lines exempt by design) across the declaration files must resolve to the prompt variables the agent loop actually registers — `{provider, model}`; anything else (e.g. the unregistered `cwd` variable that once shipped inside a persona suffix and throws at host assembly time as an unknown prompt variable) fails the scan with the file and variable named. Wired into `npm test` via the new `test/persona-vars-gate.selftest.mjs` suite (release gate ⑦), so the regression class is gate-enforced instead of remembered.

### Verified / not verified this release (user ruling 1B)

- Release gates ①–⑦ re-run on the working tree (2.9.0 + the T1/T2/T3 fixes, version not yet bumped) — evidence record `docs/internal/verification/T4-v291-verification-record.md`: ① `npm test` new baseline 269 tests / 268 pass / 1 skipped (the skip is an environment-coupled e2e case; green 269/269 with `DSH_HOST_MODULES` pointed at the live host tree); ② `npm pack` 87 files = the 2.9.0 baseline 86 + `lib/persona-vars-gate.js`; ③ peer/engines static semver matrix 3/3, now including the `0.2.1-alpha.2` host row; ④ exempt `undefined`/`None` returns conserved 7+10 with zero line drift; ⑤ PROTOCOL refresh drill ALL PASS (17 entries / 60 files sha256-identical, real deploy marker untouched); ⑥ gesture declaration verified 14/14 against both host generations (`0.2.1-alpha.2` live tree + `0.1.7-alpha.2` pinned tree); ⑦ `scan-persona-vars.mjs` PASS (`2 files, vars ⊆ {provider, model}`).
- Host live items (expert tool registration and channel availability through the new `startActivation` track) are **not** exercised this round — pending re-test after the release reinstall and a host restart (「待发布重装后用户重启宿主补测」), per the standing 1B ruling.

## [2.9.0] — 2026-10-10

### Added

- **Atomic idle-edge claim — `taskboard.py claim_idle <owner> <id>...`** (T3, `9dbb939`; §9 entry added by the T11 rework): the "no running task on the board" check and the claim now complete inside **one lock hold**, closing the snapshot-to-claim window of the old list-snapshot → per-task `show` re-check → `claim` flow (under a concurrent sweep or a manual claim both could pass the idle check and only one could win — now exactly one succeeds and latecomers get `board_not_idle` with zero writes and zero events). Inside the same lock, each candidate is re-checked (non-`ready`/already-owned/missing are skipped one by one; an all-skipped round returns `claim_idle_noop`) and the per-candidate budget gate reuses the claim-path semantics (`claim_idle` joins the advance-command whitelist, `BUDGET_REFUSABLE_TYPES`). The event stream is unchanged for consumers — the event `type` stays `claim` with `args` carrying `{owner, ids}`, and no dispatch generation is created. The lib sweep (`lib/idle-reclaim.js`) degrades its `list` snapshot to a fail-open pre-filter and calls `claim_idle` (the hint line stays byte-identical); `autoClaimOne` keeps the dispatch-time write-back path. `npm test` 251/251 (baseline 242 + 9: real two-process START-barrier race exactly-one-winner ×3 rounds, concurrent double-sweep single hint, budget inventory while a write lock is held, zero-write inventory, view-lag/truncated-tail tolerance, budget-linked interrupt refusal idempotence, negative regressions).
- **Lock-free read-only budget inventory** (T3, `9dbb939`): `budget <id>` without `--reset` reads a lock-free event-stream snapshot (`read_events`/`load` gain a `repair=False` variant — tolerate a truncated tail, never backfill a missing trailing newline, never rebuild on view-lag/corruption; zero writes, zero stderr), so a read-only inventory can no longer queue behind a held `board.lock` (T38-1, anti self-excitation). `--reset` and every other command keep the in-lock path; snapshot consistency = folding a complete event-stream prefix (the chained hash guarantees the truly-ledgered state); a lagging/corrupt tail degrades without self-healing while later write commands keep healing.
- **`--json` data payloads for the report commands** (T2, `bd951b9`): `watchdog --json` `data` now carries the five counters `adopted`/`reclaimed`/`nudged`/`healthy`/`changed` (same source as the human-readable summary line, staged via the `_BUDGET_EVAL` precedent); `replay --json` `data` gains `event_seq`/`revision`/`task_count`/`state_hash` (full `state_hash` for event-stream reconciliation). The `{ok, cmd, data, revision}` envelope is unchanged and the human-readable output is byte-identical (verified against the pre-change build on the same board); two new consumer-view cases cross-check `data` against real board state and the event stream. `npm test` 242/242 (baseline 240 + 2).
- **Independent interrupt-tier assertions for `fail`/`vote`** (T3, `9dbb939`): interruption is forced-delivery semantics — a task's own `fail` and `vote` exits are never refused by the budget interrupt tier, now locked by dedicated cases with the same weight as `done`.

### Changed

- **PROTOCOL refresh manifest 14 → 17 entries** (T1, `7d4b877`; drill artifacts archived by T7, `1b02f0c`): `README.md`, `README.zh.md` and `CHANGELOG.md` join the version-marker refresh manifest, so every `VERSION` bump overwrites the deploy-face docs byte-identical from the package — closing the deploy/repo doc-drift class for good (v2.8 needed the post-release patch `f428a2c` for exactly this). The `npm pack` `files` whitelist gains `CHANGELOG.md` (pack surface 85 → 86 files, measured). Drill evidence: a real `apply()` sandbox drill over all 17 entries (60 files) ended ALL PASS — sha256-identical to the package, stale sentinels overwritten through the real refresh path, `README.zh.md` reaching the deploy face for the first time, the `CUSTOM_EXCLUDE` interaction verified; script + output archived in `docs/internal/verification/T7-protocol-drill-17entries/`.
- **Documentation set for this cycle** (T4): both READMEs gain the #16 × #20 combination-behavior note (enable them together — see the subsection under "What's new in v2.8"); the v2.9 verification record lands in `docs/internal/verification/` (253-case composition + the full `undefined`/`None` exemption enumeration at current line numbers); the origin-chain experiment archive qualifies its two clause-reference 「预注册」 wordings per the T37 honest-timing baseline (clause citation, not a timing claim).

### Fixed

- **`claim_idle` multi-candidate cross-tier "stamp-then-reject" board-bricking fix** (T10 review finding 🔴-1, T11 rework, `59edd5b`): per-candidate budget gates shared one `data` object, so a first candidate's alarm/wrap-up stamp mutated a not-yet-ledgered snapshot and a later candidate's interrupt refusal computed the event `state_hash` over it — the event stream could no longer be folded and every subsequent `list`/`replay` turned `unrecoverable`. Fix (deferred stamping, `budget_gate` gains an optional `stamp_sink`; default `None` keeps every existing single-gate command untouched): all candidate gates are judged first (an interrupt refusal changes nothing on the board except the refused task itself, refusal-event shape and reproducibility unchanged) and stamps are ledgered in one batch only after every gate passes. Two new regression cases assert board integrity after a refusal (`list`/`replay` intact, zero claims, the deferred stamp dropped with the refusal round) and uniform post-`--reset` stamping; the existing single-candidate budget-interlock case gained the same integrity assertion. Reproduced before the fix from the review findings in a scratch dir, green after. `npm test` 253/253 (251 + 2).

### Known issues (test-infrastructure portability — T10 review handover, to close in a later release)

- **Race-case children execute `taskboard.py` directly and depend on the executable bit.** The T3 START-barrier race cases spawn a child that runs `subprocess.run([TASKBOARD, …])` — a direct execve of `skills/expert-orchestration/tools/taskboard.py` (test/tools.selftest.mjs T3 race group). Git stores the file as mode 100644; the current NAS working tree forces rwx on every file, which masks the dependency — a clean clone would fail these cases spuriously until `chmod +x`. Production is unaffected (lib spawns via `python3` — `lib/tools.js` `execFile('python3', …)`; hook scripts invoke only `python3`).
- **The WP-8(a) case is coupled to a bare checkout.** It asserts that `schemastery` is unresolvable from the repo/test paths (「仓库/测试路径上 schemastery 本就不可解析」); once `npm install` makes a host `schemastery` resolvable through `node_modules`, the case fails spuriously — an environment coupling, not a product defect.

Both are test-harness portability issues; no shipped behavior is affected. Every number on this page is repo-measured (`npm test`, `npm pack --dry-run`, `grep`).

## [2.8.0] — 2026-10-09

### Added

- **WP-7 — delegation safety gates (M8-2; T26/T27/T28)**
  - **Origin chain recursion protection (#21, T26, `730e945`)** (`lib/origin-chain.js`): every summon appends a single-line marker `<!-- origin-chain: [{"n":"<expert>","c":"<cwd>"},…] -->` to the end of the task brief, one (expert, cwd) hop per entry; the dispatch entry parses the chain carried in the brief, **rejects on any repeated (expert, cwd) pair** and reports the full chain (e.g. A→B→A), and derives depth from the chain length (no trusted counter field). The toolFilter deny list is intersected with the host's `restrictableNames` (schema enumeration first, per-name probe fallback; unregistered names are dropped with a warning). Default **on** — merged behind a pre-registered A/B experiment archive (`docs/internal/experiments/2026-10-09-origin-chain-ab/`, committed by T35 `ef0a9fc`: 18 probes across 3 books × A/B × n3 — P1 reach 9/9, P2 propagation fidelity 9/9, P3 no false disturbance 9/9, gate passed; judgment re-derivable from `raw-probes.md` verbatim, timing wording finalized by T37). `DSH_EXPERT_ORIGIN_CHAIN='0'/''` switches it off (byte-identical fallback to the pre-existing brief).
  - **Four small gates (#22, T26, `730e945`)**: **artifact ownership** — `taskboard.py own <task> <path>...` registers ownership; conflicts with other open tasks return the named error `artifact_owned` (terminal tasks auto-yield; re-registering for the same task is idempotent; `TASKBOARD_DISABLE_OWNERSHIP=1` escape hatch); **delegation oscillation warning** (`lib/oscillation.js`, non-blocking) — alternating A→B→A dispatches between the same expert pair trip a warning line at the summon tail (default 3 round-trips, `DSH_EXPERT_OSCILLATION_N` tunable, `DSH_EXPERT_OSCILLATION='0'/''` off); **effort preflight** (`lib/effort-preflight.js`) — a profile `effort` value degrades with a one-line warning when the provider does not declare the `agentOptions` capability, never blocks; **per-cwd write lock** (`lib/cwd-lock.js`, opt-in `DSH_EXPERT_CWD_LOCK=1`) — a second differently-named write expert on the same cwd (realpath-normalized) is rejected at the summon boundary with the holder named and three ways out (wait / cancel / declare `readOnly: true`); same-pid same-name dispatch counts as re-entrancy, a dead holder is stolen via ESRCH. T37 repair (`cba9271`): re-entrant release decrements by the file's original token and unlinks only at zero; O_EXCL creation writes through the fd and re-verifies the inode via `fstat` before locking, closing the double-hold window; `tools.js` enters the try/finally-protected section immediately after acquire.
  - **Per-expert tool-call hard budget (#16, T27, `e4f16ae`)** (`lib/budget.js` + `taskboard.py` budget enforcement): execution-plane write commands (claim/progress/heartbeat/done/fail/own/vote) count per-(task, expert) with the **event stream as the only counting source — model self-reports never count** (bus messages, checkpoint texts and any narrative content are not inputs; orchestration-plane commands and seed/budget system events are excluded, so the "record tier → count grows → record again" self-excitation loop is closed); counts accumulate across attempts and reclaims. **Three fixed tiers, tunable thresholds** (`DSH_EXPERT_TOOL_BUDGET_ALARM/_WRAPUP/_INTERRUPT`, default 200/250/300, must satisfy alarm ≤ wrap-up ≤ interrupt — invalid configuration fails open with a stderr warning): **alarm** — non-blocking spend hint + `budget.tier` stamp visible on the event stream; **wrap-up** — non-blocking convergence instruction auto-appended to re-summons of that task (lib consumes the `budget --json` envelope); **interrupt** — advancing calls (claim/progress/heartbeat/own) are refused on the spot with the named error `budget_interrupted` (the first refusal lands a `type=budget` system event, later refusals are idempotent zero-event; **delivery exits done/fail are never refused**). `budget <id>` is a read-only inventory (`data.budget` payload: enabled/thresholds/epoch/stamped/budgets) and `budget <id> --reset` is the orchestrator's explicit epoch reset (event + checkpoint evidence). Opt-in `DSH_EXPERT_TOOL_BUDGET` — default off with a byte-identical write path when off.
  - **Idle-edge auto re-claim (#20, T28, `533ae96`)** (`lib/idle-reclaim.js`): when the session's **last in-flight expert run ends successfully** (the summon idle edge; failure edges never scan — prefer missing over wrong), the lib side sweeps the cwd's unique taskboard once and claims `ready`/unowned entries (≤8 per sweep) as **owner=编排者 through the existing claim path** (`show` re-check → `claim --expected-revision` CAS → event-sourced; no attempt generation is created). **Claim ≠ dispatch** — the sweep never summons or spawns an expert; dispatch stays with the orchestrator (sync the owner to the actual executor via `reassign` when dispatching). Both trigger conditions must hold: session idle (no other in-flight run) and no `running` tasks on the board. Budget/watchdog interlock: re-claims ride the claim path so the per-(task, expert) counter carries over — an interrupt-tier counter refuses the re-claim until `budget --reset`; reclaimed-by-watchdog tasks re-enter the sweep under the same budget. Opt-in `DSH_EXPERT_IDLE_RECLAIM=1` (default off per user ruling; unset/`0`/empty = off with zero board reads).
- **WP-6 remaining items (#17/#19, T15, `3d214ff` + repair `3d7cca3`)**
  - **Per-expert heterogeneous profiles (#19)** (`lib/expert-profiles.js`): expert profiles resolve from `<cwd>/.dsh/expert-profiles.json` (project layer) over `~/.dsh/expert-profiles.json` (global layer), format `{"experts": {"<name>": {"model", "tools": {"allow","deny"}, "skills", "mcp", "effort"}}}`, all fields optional; re-read at every summon — **hot file edits take effect on the next summon and revert on restore, no host restart**. Effective faces: `model` → subagent model override (provider must declare the `agentOptions` capability; older hosts degrade visibly); `tools.allow/deny` → subagent toolFilter (union with the recursion-protection deny — **never widens**; unregistered allow names are filtered by probe; an empty allow is passed as empty — fail closed); `mcp` → MCP server allowlist expanded into `mcp__*` denies for non-allowlisted servers (needs the host tool-enumeration face, degrades visibly when missing); `skills` → prompt-level allowlist constraint lines appended to the **tail of the final persona** (T34 repair: injection moved after the `<!-- methods-cut -->` layering cut — previously the constraint lines of top-5 layered experts were silently dropped). `DSH_EXPERT_PROFILES=0`/empty disables. No profile configured = byte-identical behavior.
  - **Prompt slimming (#17)**: persona guidance sections wrapped in `<!-- tools: a,b -->…<!-- /tools -->` are pruned when **every** named tool is invisible to that expert (profile narrowing ∪ recursion-protection deny ∪ registration probe); sections with any visible tool survive; unpaired markers or empty lists fail safe (no pruning). Implemented in one place at persona assembly (`lib/tools.js`). An accompanying repair (same commit): the auto-claim failure hint prefers the envelope `message` (`message ?? error ?? stderr`).
- **Review-backlog ledger closure (T17/T31, `6d68289`)** — all 14 backlog items from the v2.7 review rounds dispositioned (10 implemented, 4 written rulings): **S1** `taskboard.py --json` structured envelope (lib auto-claim consumes the envelope; failure hints prefer `message ?? error ?? stderr`, +11 cases); **S3** bus mailbox-root convention documented with `stats` reconciliation; **S4** archive same-second collision gets a unique suffix; **A3** a view ahead of the event stream upgraded to `unrecoverable`; **B4** orphan-guard on a corrupted archived board degrades with an explicit notice (fail-closed); plus a WP-2(f) mixed-safeguard case, a spray-surface comment fix, the §9 transition hint, and the `from` delimiter annotation (comment + case). Written rulings (documented, not implemented): event-stream compaction (needs a seq index before ~10k events), multi-machine clock premise (single-host single-clock), truncation-marker budget edge (constant-size overage, no real harm), subject-side negative guard (narrow false-adoption face vs wider false-kill face).

### Changed

- **engines/peer — no change for 2.8.0**: `engines.dsh` and the `@deepseek-ai/dsh-tools` peer range carry the same branches since 2.6.0; re-verified via a static semver membership matrix (10/10 rows: `0.1.7-alpha.2` and `0.2.1-alpha.1` both hit; `0.2.2-alpha.x`, `0.3.0` and `0.3.0-alpha.x` correctly do not) — record in `docs/internal/verification/T41-peer-semver-matrix.md`.
- **PROTOCOL refresh manifest — no structural change (14 items)**: no entries added or removed this cycle; the whole-directory refresh drill was re-run for 2.8.0 (marker `2.7.1+sources1` → `2.8.0+sources1`, all 14 entries overwritten byte-identical, the new v2.8 SKILL.md text survives, USER_DATA sentinels untouched) — record in `docs/internal/verification/T41-protocol-refresh-drill.md`.
- `lib/index.js` deploy marker `VERSION` literal synced to 2.8.0 (drives the PROTOCOL whole-directory refresh via `.deployed-version`; `DEPLOY_REV` derives `2.8.0+sources1` — derivation logic unchanged); `package.json` and `dsh.plugin.json` bumped in lockstep.

### Fixed

- **README.zh.md — upgrade-semantics count synced to 14 items**: the 2.7.1 fix corrected the count in README.md only; the Chinese counterpart still said 「共 11 项」 and omitted `source-registry.json` / `roster-aliases.json` (with `experts/` single-listed, mirroring the English paragraph). Both files now agree on the same manifest enumeration.

### Verified / not verified this release (user ruling 1B)

- **Release gates re-run (all six green, evidence below)**: ① the three version literals (`package.json` / `dsh.plugin.json` / `lib/index.js`) all read 2.8.0; ② peer/engines static semver membership matrix 10/10 (record above); ③ PROTOCOL whole-directory refresh drill through the real `apply()` path against a sandboxed `config.targetDir` — real deploy directories untouched (record above); ④ tool return-value scan: no explicit `undefined` reaches any tool JSON return face; the exempt internal/fail-open returns now enumerate **7 explicit `return undefined` in lib** — `lib/index.js:81/1099/1108`, `lib/host-settings.js:116`, `lib/tools.js:537` (moved from :356), `lib/client.js:136`, plus the new `lib/expert-profiles.js:129` (`loadProfilesLayer` — a missing profile layer reads as `undefined` = absent, an internal fail-open state consumed by the loader, never a tool return face) — and **10 `return None` sites in `taskboard.py`**: `find_cycle` :787/:794, `_completion_evidence` :1531 (both baseline exemptions at shifted lines), the new budget helpers `budget_thresholds` :1710/:1713/:1718 and `budget_tier` :1726/:1733 (fail-open tier computation), and `_staged_files` :2201/:2203 (git-failure skip, baseline exemption at shifted lines); ⑤ `npm test` 240/240 green (exit 0); ⑥ `npm pack` file surface 85 files = the 2.7.1 baseline (78) + the 7 new lib modules (`lib/origin-chain.js`, `lib/oscillation.js`, `lib/cwd-lock.js`, `lib/effort-preflight.js`, `lib/expert-profiles.js`, `lib/budget.js`, `lib/idle-reclaim.js`), nothing else added or removed; `scripts/gen-preset-declaration.mjs --check` passes (declaration + 11 gestures reproducible — roster unchanged this cycle).
- The two-generation **live** verification stance is unchanged from 2.6.0/2.7.0: the running host remains `0.2.1-alpha.1` (hot-mountable and static-declaration checks only); the `0.1.7-alpha.2` line is covered by peer/engines branches and static analysis, and end-to-end checks that require a host restart stay deferred (「待用户重启后补测」).

## [2.7.1] — 2026-10-09

### Fixed

- Documentation-only patch release (no code changes in 2.7.1 itself): the three v2.6 defect fixes below shipped with the 2.7.0 code but were folded into its Added/Changed narrative — this entry adds their explicit release record, as recommended by the v2.6 defects retrospective (2026-10-09).
- **bus.py — cross-generation filtering misjudged legitimate reports** (v2.6 D1): a `bus.py read` without `--board` resolved the default board to a stale unrelated board whose task `attempt_id` disagreed with the report's `--attempt`, so valid completion/checkpoint reports were silently archived as "not the current attempt generation" (during the 2.7 cycle this removed two T10 reports from the coordinator inbox). Fixed by the multi-board tri-state verdict in T11 (`5c2538e`): the primary resolution board is strict (missing/corrupt → unrecoverable), same-workspace candidate boards may only confirm and never veto, an explicit `--board` is strictly single-board, and revocation records take precedence; the incident messages were replayed and recovered, with 6 regression scenarios.
- **taskboard.py — missing board file masked as "task not found"** (v2.6 D2): a `--board` pointing at a nonexistent file was treated as an empty board, so commands reported 「任务不存在」 and left a 0-byte `.lock` remnant behind instead of a board-missing error — sending triage down the wrong path. Fixed by the strict semantics in T11 (`5c2538e`): a missing/corrupt primary resolution board is an unrecoverable error, and an explicit `--board` is validated strictly.
- **`scripts/gen-preset-declaration.mjs` — dead on arrival in the shipped 2.6.0** (v2.6 D3): after `agent.cordis.yml` became a pointer document the `-id` lines the script parsed no longer existed, so declaration regeneration crashed — a pre-existing broken script with zero test coverage. Revived by T14 (`73a54c1`) with `--roster`/`--empty-roster`/`--check`, an idempotency invariant (empty-roster output byte-identical to HEAD, 13483 B) and negative-sample failure cases for malformed artifacts.
- Documentation precision (same release): the README upgrade-semantics paragraph now counts the PROTOCOL refresh manifest as **14 items** (previously "11 items" — it omitted `skills/expert-orchestration/source-registry.json`, `skills/expert-orchestration/roster-aliases.json`, and the separately-listed `skills/expert-orchestration/experts/`); the 2.7.0 "Verified" note below now carries the auditable exempt-return enumeration (11 = 6 explicit `return undefined` in lib + 5 `return None` in `skills/expert-orchestration/tools/taskboard.py`), replacing the unauditable "8".

## [2.7.0] — 2026-10-09

### Added

- **WP-4b — crash-safe orchestration state (event sourcing)**
  - **Event-sourced taskboard** (T10, `taskboard.py`): the append-only event stream is the authority for board state — reads render a folded view over events, board files carry a dual-layer integrity hash, and a corrupted/truncated board replays deterministically from the event log instead of surfacing a silently empty task list.
  - **Bus cross-generation tri-state verdict + incremental reads + watchdog/adopt** (T11, `bus.py`/`taskboard.py`): bus reads filter by dispatch generation with an explicit three-state verdict (deliver / skip-round hint / archive), senders get monotone `seq` numbers so consumers can read incrementally (`--since-seq`), and a sliding-window watchdog detects silent `running` tasks — orphans with persisted completion evidence on the bus are adopted (attempt preserved) instead of being blindly reassigned.
  - **Summon resume (continuation)** (T12, `lib/tools.js`; new-generation hosts only — user ruling 2026-10-07 Q2=2A): on hosts exposing the continuation lifecycle the summon channel rebuilds an interrupted expert run as a durable continuable subagent and delivers exactly one resume turn whose prompt folds in breakpoint data (latest taskboard checkpoint + bus reports + partial pre-interrupt output); old-generation hosts keep the one-shot behavior unchanged, and `DSH_EXPERT_RESUME=0` force-disables the path. Protocol §3/§9 rewritten around it.
- **WP-5 — quality gates on the taskboard**
  - **Staged plan drafts** (T18): `taskboard.py create --draft` parks PM plans in a `draft` state — not claimable, not auto-promoted by dependency resolution — until an explicit `approve` flips them to `ready` (WP-5/S1 zero-spawn enforcement before approval). Protocol §2 gains the plan/draft/approve three-stage.
  - **Review kind** (T19): `create --kind review` marks acceptance subtasks; completion requires an explicit `--verdict` with `findings` hard-validation, a failed review auto-routes the task through repair and re-hangs downstream dependents, and an unresolvable review lands in the new `escalated` terminal state for user disposition.
  - **m-vote boolean consensus** (T20; user ruling Q3=3A — default m=3, review-round limit 2): `create --kind review --quorum-m [N]` convenes an N-reviewer jury; reviewers cast `taskboard.py vote <id> --by <name> --score <0..1>` (exactly 1 = pass, exactly 0 = fail, in-between = abstain; one vote per reviewer per round, re-votes rejected with a named error). A verdict takes effect only with ≥m same-direction votes **and zero reverse votes**; any reverse vote deadlocks → `escalated`. Every return-to-`ready` path (user retry, failed retry, watchdog reclaim, recover) resets the ballot so stale votes can never fake a quorum.
- **WP-6 — file-layer experts & zero-token gestures**
  - **Expert definition files** (T13, `lib/expert-files.js`; user ruling Q4=4A): experts resolve through a three-layer exact-name chain — project `<cwd>/.dsh/experts/<name>.md` > global `~/.dsh/experts/<name>.md` > bundled core (read-only fallback) — and file edits take effect immediately at summon time (runtime re-read, no restart).
  - **Zero-token expert gestures** (T14/T21): the 11 bundled core experts are additionally registered as `modelInvocable:false` host skills under `skills/expert-gestures/expert-<name>.md` (generated together with the preset declaration by `scripts/gen-preset-declaration.mjs`); typing `/expert-<name>` deterministically injects the persona via the host pre-step hook with zero model invocations and zero catalog token overhead. `scripts/verify-gesture-declaration.mjs` re-verifies the parsed declaration mount on any generation's host modules.
- **Protocol refresh drill (WP-8 ②, this release)**: simulated a VERSION bump (`2.6.0+sources1` → `2.7.0+sources1`) against a sandboxed `config.targetDir` through the real `apply()` path. All 14 PROTOCOL entries — including the new `skills/expert-gestures` directory (11 gesture files) — were overwritten byte-identical from the package; USER_DATA (`lessons.md`, `expert-lessons/`, `expert-methods/`) was only ever copy-if-missing (pre-seeded user content untouched, missing bundled files created); an extra non-core file inside the bundled `experts/` dir was migrated (not deleted) to `expert-sources/legacy-adapted/` per the documented upgrade semantics; the user `~/.dsh/experts` file layer outside the deploy tree was untouched. Extends the v2.6.0 drill (13 items, no gesture dir) with the v2.7 command/dir surface; real deploy directories were not modified during the drill.

### Changed

- **PROTOCOL refresh manifest gains `skills/expert-gestures`** — the version-marker refresh now covers 14 entries. (The README upgrade-semantics paragraph counted "11 items" at this release — omitting `source-registry.json`, `roster-aliases.json`, and `skills/expert-orchestration/experts/`, which are listed separately and also refreshed; corrected to 14 items in 2.7.1.)
- **engines/peer — no change for 2.7.0**: `engines.dsh` and the `@deepseek-ai/dsh-tools` peer range already carry the `>=0.2.1-0 <0.3.0-0` branch since 2.6.0; re-verified via a static semver membership matrix (9/9 rows: `0.1.7-alpha.2` and `0.2.1-alpha.1` both hit; `0.2.2-alpha.x` correctly does not — each 0.2.x patch prerelease line still needs its own branch appended, as noted in 2.6.0).
- `lib/index.js` deploy marker `VERSION` literal synced to 2.7.0 (drives the PROTOCOL whole-directory refresh via `.deployed-version`); `package.json` and `dsh.plugin.json` bumped in lockstep.

### Fixed

- `npm pack` no longer emits `skills/expert-orchestration/tools/__pycache__/` byte-code caches (a tools-dir `.npmignore` added post-2.6.0); the 2.7.0 tarball holds 78 files matching the `files` whitelist with no `docs/`, `test/`, `scripts/`, or repo-state leakage.

### Verified / not verified this release (user ruling 1B)

- Static-declaration checks were re-run for both host generations: the semver membership matrix above, the refresh drill, the npm pack audit, and the tool return-value scan (no explicit `undefined` reaches any tool JSON return face; 11 internal/fail-open `undefined`/`None` returns documented as exempt — 6 explicit `return undefined` in lib (`lib/index.js:81/1099/1108`, `lib/host-settings.js:116`, `lib/tools.js:356`, `lib/client.js:136`) plus 5 `return None` in `skills/expert-orchestration/tools/taskboard.py` (`:719`/`:726` cycle-check miss, `:1412` no-owner evidence scan, `:1805`/`:1807` git-failure skip); enumeration re-verified by grep in 2.7.1). `npm test` green.
- The two-generation **live** verification for the v2.7 gesture surface is recorded in `docs/internal/verification/T14-two-generation-declaration.md` (T14): the parsed product declaration mounted against real host code of both `0.2.1-alpha.1` and `0.1.7-alpha.2` — 14/14 checks on each, 13 skills registered (2 existing + 11 gestures), gestures excluded from the model catalog. Summon resume stays new-generation-gated by design (Q2=2A); the running host remains `0.2.1-alpha.1` — end-to-end checks that require a host restart are deferred until the user restarts (「待用户重启后补测」).

## [2.6.0] — 2026-10-08

### Added

- **WP-1 — taskboard concurrency correctness** (`taskboard.py`): CAS `expected_revision` optimistic locking on every write (stale revision returns a named error and never touches the file); attempt generations (reassignment revokes the old attempt, done/report from a stale attempt id are rejected); explicit `unrecoverable` error objects on corrupted board files (never a silently empty task list); full dependency-graph cycle detection before dependency writes.
- **WP-2 — message-bus delivery semantics** (`bus.py`): at-least-once delivery (the cursor advances only after a success receipt); reads filter by the current attempt generation and archive expired messages instead of exposing them in the inbox; explicit skip-round hint when the inbox contains only expired messages; atomic writes throughout.
- **WP-3 — enforcement plane** (opt-in): a zero-dependency `commit-msg` hook template with triple check (message format + task existence + file scope), installed into the user repo's `.git/hooks/` only on explicit request; verification receipts are bound to per-file SHA-256 scope fingerprints — any file change after a receipt marks it stale/invalid.
- **WP-4a — auto-claim on dispatch** (`summon_expert`): task ids parsed from summon briefs are claimed automatically (in_progress + owner) before the expert runs; fail-open with a visible hint, never blocks dispatch.
- **WP-8a — host settings migration**: the plugin's user-facing configuration is registered on the host schemastery namespace (插件配置 page); every settings write carries `expectedRevision` optimistic concurrency and returns a named error on conflict. All settings registration is fail-open — bare checkouts and degraded builds still load the plugin.
- **Protocol refresh drill (WP-8 ②, this release)**: simulated a VERSION bump against a sandboxed `config.targetDir` and verified that all PROTOCOL entries (13 items, including `SKILL.md`, `taskboard.py`, `bus.py` — all touched by this iteration) are overwritten wholesale by `refreshEntry`, while user data (`lessons.md`, `expert-lessons/`, `expert-methods/`) is only ever `copyIfMissing` and is not touched. Real deploy directories were not modified during the drill.

### Changed

- **peer/engines — 0.2.1-alpha host line**: `engines.dsh` and the `@deepseek-ai/dsh-tools` peer range gain the branch `>=0.2.1-0 <0.3.0-0`. Under strict semver, a prerelease version only satisfies a range when a comparator carries a prerelease on the same `[major, minor, patch]` tuple — `0.2.1-alpha.1` does **not** match `>=0.2.0-rc.1 <0.3.0-0` (tuple `(0,2,1)` ≠ `(0,2,0)`). Note for future 0.2.x patch prerelease lines (e.g. `0.2.2-alpha.x`): each line needs its own branch appended.
- `lib/index.js` deploy marker `VERSION` literal synced to the release version (it drives the PROTOCOL whole-directory refresh via `.deployed-version`).

### Verified / not verified this release (user ruling 1B)

- The running host is `0.2.1-alpha.1`; per the user's 1B ruling, host-level testing this release covers the **current host only** (`0.2.1-alpha.1`) — hot-mountable and static-declaration checks only (`npm pack` integrity, semver range membership, PROTOCOL refresh drill). The `0.1.7-alpha.2` line is **not re-tested this round**; its peer branches are kept, compatibility rests on static analysis, and end-to-end verification that requires a host restart is explicitly deferred (「待用户重启后补测」).

## [2.5.4] — 2026-10-07

- `c1ed945`: declare `engines.dsh` 0.2.0-rc branch (`>=0.2.0-rc.1 <0.3.0-0`), widen the `dsh-tools` peer range, sync `dsh.plugin.json` version.

## [2.5.3] — 2026-10-06

- `618e25f`: bilingual description, npm keywords, README synonyms.

## [2.5.2] — 2026-10-05

- `4202398`: explicit prerelease branches so `0.1.7-alpha` hosts resolve.

## [2.5.1] — 2026-10-04

- `975850e`: declare `engines.dsh >=0.1.7-alpha.2`, widen `dsh-tools` peer.

## [2.5.0] — 2026-10-03

- Preset declared via bundle patch row (`preset-<id>` in `cordis.patch.yml`) for DSH >= 0.1.7-alpha; source management runtime (T2): per-source install/enable/merge view, security scan with ackScan, legacy migration; protocol files refresh only on deploy-marker change.
