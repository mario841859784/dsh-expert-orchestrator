// T4v2（gh-issues T9）：lib 注入文案目录化——人读 + 模型可读协议行 zh/en 字典。
//
// 定位与边界：
// - 语言生效面 = lib 注入的全部协议行 + 人读提示行（用户裁决 2026-10-08）。zh 路径
//   输出与收口前文本逐字节一致（硬契约：effort-preflight model 降级告警等既有
//   行为面测试按 zh 字面断言，不得漂移）。
// - 【】tag 与既有 console 前缀（[dsh-expert-orchestrator]）保持原字面不进字典
//   （协议标记稳定性：模型按行文行动、watchdog adopt 等机制依赖稳定形态）；
//   tag 之后的正文切换语言。
// - lang 口径与 resolveReplyLanguage 降级一致（lib/tools.js）：仅精确 'en' 生效
//   英文，非法/缺失/其余值一律按 zh，绝不 throw（未知 key 属编程错误，throw 交
//   由测试拦截——所有调用点 key 均为字面量）。
// - en 语料撰写原则：模型可读协议行的 en 版与 zh 语义精确对齐（模型按行文行动：
//   跳过/不覆盖/不阻断/手工 claim 等行动指令逐一保留），人读行 en 亦可读。

/** 语言归一：仅精确 'en' 生效英文；非法/缺失一律 zh（与 resolveReplyLanguage
 *  的降级口径一致）。导出供自测与调用方复用。 */
export function normalizeReplyLang(lang) {
  return lang === 'en' ? 'en' : 'zh'
}

// 字典条目值两种形态：字符串（无参数）或 (params) => string（有插值）。zh 值
// 一律逐字节复制自收口前各模块的模板字面量（含全角标点与空格），是逐字节一致
// 契约的唯一事实源；调用点不得再手写同文案。
const DICT = {
  // ── 经验提示（lib/tools.js withLessonHint：任务书尾部头行）────────────────
  'lesson.header': {
    zh: (p) => `【经验提示｜来自 ${p.name ?? '专家'} 历次任务沉淀】`,
    en: (p) => `【经验提示｜from ${p.name ?? 'expert'}'s past-task lessons】`,
  },

  // ── 升级信封（方向 3 收口 #4：四通道统一格式）────────────────────────────────
  // 规范行 zh 面 = 【升级｜<通道>｜<级别>】现状：<机制化状态>。建议：<可行动选项>。+
  // 提示级通道尾行「本提示不阻断。」（执行级——工具已完成状态迁移——不带尾行）。通道=
  // 振荡/连续失败/预算/成本。固定字面按语言分别定义（T1 评审裁决：en 不保留中文协议
  // 字面）：zh 固定中文字面（【】tag 与 `现状：`/`建议：`/`本提示不阻断。`），en 本地化
  // 英文等价（[ESCALATION|<channel>|<level>] 与 `Status:`/`Suggestion:`/
  // `This notice does not block.`，channel/level 取英文等价名）——grep -F 探针按语言
  // 分别引用字面。既有键值收口进信封（振荡/预算三档为 2.13.x 既有键，本分支协议改动
  // 重写，对照实验档案见 docs/internal/experiments/2026-11-12-protocol-round-ab/）。
  'oscillation.warning': {
    zh: (p) => `【升级｜振荡｜告警】现状：「${p.a}」与「${p.b}」之间已交替派工 ${p.roundTrips} 次来回（阈值 ${p.threshold}；近 ${p.run} 次委派呈 A↔B 交替，典型成因是方案分歧未收敛就反复返工）。建议：方案分歧先收敛裁决（评审/PM 检查点/用户裁决），勿在两位专家间反复横跳；同段同对只告警一次，第三个名字打断后重臂。本提示不阻断。`,
    en: (p) => `[ESCALATION|oscillation|alarm] Status: "${p.a}" and "${p.b}" have alternated for ${p.roundTrips} round-trips of dispatch (threshold ${p.threshold}; the last ${p.run} delegations alternate A↔B, typically from unconverged plan disagreements). Suggestion: converge and adjudicate the disagreement first (review / PM checkpoint / user ruling) instead of bouncing between two experts; one warning per pair per alternation segment, re-armed when a third name interrupts. This notice does not block.`,
  },

  // ── 断点续跑（lib/tools.js buildResumePrompt + 续跑 answer 尾行）────────────
  'resume.header': {
    zh: () => '【断点续跑】上一次执行中断，宿主已按持久会话恢复本会话——这是恰好一次的续跑 turn：从中断点继续完成剩余工作，不要重做已完成阶段，完成后正常汇报。',
    en: () => '【断点续跑】The previous execution was interrupted and the host has restored this session from the persistent session — this is the exactly-one resume turn: continue the remaining work from the interruption point, do not redo completed phases, and report normally when done.',
  },
  'resume.progressHeader': {
    zh: () => '断点数据（勿重做）：',
    en: () => 'Breakpoint data (do not redo):',
  },
  'resume.progressEmpty': {
    zh: () => '断点数据：无（中断前无可折入的部分产出）——先复述任务书目标与当前状态、自证理解一致后再继续，禁止无依据盲续。',
    en: () => 'Breakpoint data: none (no partial output captured before the interruption) — first restate the task-brief goal and the current state and verify your understanding before continuing; blindly resuming without grounding is forbidden.',
  },
  'resume.truncated': {
    zh: () => '- （更多断点数据超出预算已截断）',
    en: () => '- (more breakpoint data truncated beyond budget)',
  },
  'resume.expertTail': {
    zh: (p) => `（续跑专家：${p.name}）`,
    en: (p) => `(resumed expert: ${p.name})`,
  },
  'resume.answerSuffix': {
    zh: (p) => `【断点续跑】首轮中断（stopReason=${p.reason}），已按持久会话恢复并完成恰好 1 个续跑 turn`,
    en: (p) => `【断点续跑】First turn interrupted (stopReason=${p.reason}); restored from the persistent session and completed exactly 1 resume turn`,
  },

  // ── effort 预检降级告警（lib/effort-preflight.js：warnings + answerHints 双通道）──
  // zh 行为 model 降级告警文本有逐字节契约测试（T15 基线），一字不得差。
  'effort.modelDegraded': {
    zh: (p) => `专家档案 model=${p.model} 未生效：provider "${p.provider}" 未声明 agentOptions 能力（旧代宿主，降级可见）`,
    en: (p) => `Expert profile model=${p.model} not applied: provider "${p.provider}" does not declare the agentOptions capability (legacy host; degraded but visible)`,
  },
  'effort.effortDegraded': {
    zh: (p) => `专家档案 effort=${p.effort} 未生效（effort 预检）：provider "${p.provider}" 未声明 agentOptions 能力（旧代宿主，降级可见）`,
    en: (p) => `Expert profile effort=${p.effort} not applied (effort preflight): provider "${p.provider}" does not declare the agentOptions capability (legacy host; degraded but visible)`,
  },

  // ── per-cwd 写锁降级（lib/tools.js runExpert 提示行拼装）──────────────────
  'lock.degraded': {
    zh: () => '【per-cwd 写锁降级】本次召唤未加锁（锁面内部错误，fail-open 可见）',
    en: () => '【per-cwd 写锁降级】This summon ran without a lock (internal lock-layer error; fail-open and visible)',
  },

  // ── 升级信封（方向 3 收口 #4，续：成本熔断通道）──────────────────────────────
  // {used}/{budget}/{sum} 均为调用方预格式化字符串（含单位，formatTokenScale 口径）。
  'cost.budgetExceeded': {
    zh: (p) => `【升级｜成本｜熔断】现状：本会话召唤累计估算已达 ${p.used} / 预算 ${p.budget}（估算口径：字符启发式，非计量值）。建议：按协议收敛——未完成的委派改收尾交付或降档重试（DSH_EXPERT_ROUTE_PREF=cost / 简化任务书），必要时上调阈值或显式豁免后继续。本提示不阻断。`,
    en: (p) => `[ESCALATION|cost|circuit-break] Status: this session's cumulative summon estimate has reached ${p.used} against a budget of ${p.budget} (heuristic estimate, not a metered value). Suggestion: converge per protocol — deliver or downgrade in-flight delegations (DSH_EXPERT_ROUTE_PREF=cost / simplify task briefs), or raise the threshold and continue after explicit exemption. This notice does not block.`,
  },
  'cost.batchSummary': {
    zh: (p) => `【成本】会话累计：${p.summons} 次召唤（成功 ${p.ok}/失败 ${p.fail}），估算输入 ~${p.sum}（预算 ${p.budget}；估算口径非计量值，阈值经 DSH_EXPERT_TOKEN_BUDGET 配置）`,
    en: (p) => `【成本】Session totals: ${p.summons} summons (${p.ok} ok / ${p.fail} failed), estimated input ~${p.sum} against budget ${p.budget} (heuristic estimate, not metered; threshold set via DSH_EXPERT_TOKEN_BUDGET)`,
  },
  'econ.writeFanoutAdvisory': {
    zh: (p) => `【分流建议】本批含 ${p.count} 个写型条目——写型任务需共享决策上下文（并行会产生互相冲突的隐含决策与写冲突），按协议应串行单代理推进；只有读型任务（检索/调研/评审准备，readOnly 声明）才扇出并行。本建议不阻断派工。`,
    en: (p) => `【分流建议】This batch contains ${p.count} write-type items — write-type tasks need shared decision context (parallel fan-out produces conflicting implicit decisions and write contention); per protocol they should run serially as a single agent. Only read-type tasks (research/investigation/review prep, declared readOnly) should fan out. This advisory does not block dispatch.`,
  },

  // ── 升级信封（方向 3 收口 #4，续）────────────────────────────────────────────
  'failloop.summon': {
    zh: (p) => `【升级｜连续失败｜告警】现状：专家「${p.name}」已连续 ${p.count} 次召唤失败（阈值 ${p.threshold}），召唤通道根本没跑起来的失败（与共享任务的失败注记互补）。建议：停止重试同一调用——换专家 / 换通道自带库 subagent / 上报用户，并通过 team_task_update 在共享任务注记留痕。本提示不阻断。`,
    en: (p) => `[ESCALATION|consecutive-failures|alarm] Status: expert "${p.name}" has failed ${p.count} consecutive summons (threshold ${p.threshold}; summon-channel failures — complementary to failure annotations on shared tasks). Suggestion: stop retrying the same call — switch expert / fall back to the bundled library via subagent / escalate to the user, and record the failure via a team_task_update annotation on the shared task. This notice does not block.`,
  },
}

/** 字典取文（纯函数）：msg(key, lang, params)。lang 经 normalizeReplyLang 归一
 *  （非法/缺失一律 zh）；未知 key 视为编程错误 throw（所有调用点 key 均为字面
 *  量，由测试全量覆盖拦截）。导出供各 lib 模块与自测。 */
export function msg(key, lang, params = {}) {
  const entry = DICT[key]
  if (!entry) throw new Error(`[dsh-expert-orchestrator] messages: unknown key "${key}"`)
  const text = entry[normalizeReplyLang(lang)]
  if (typeof text !== 'function' && typeof text !== 'string') {
    throw new Error(`[dsh-expert-orchestrator] messages: key "${key}" missing ${normalizeReplyLang(lang)} entry`)
  }
  return typeof text === 'function' ? text(params ?? {}) : text
}

/** 内部自检面（导出供自测）：全量 key 清单与 zh/en 双语完整性断言所需。 */
export function messageKeys() {
  return Object.keys(DICT).sort()
}
