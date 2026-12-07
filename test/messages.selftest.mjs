// test/messages.selftest.mjs — T4v2（gh-issues T9）lib 注入文案目录化自测
// （node:test，零依赖）。覆盖任务书验收（T3 板面退役后收窄：claim/autoclaim/
// budget/reclaim 四族词条随板退役删除，保留面照旧）：
//   ① zh 逐字节一致：lib/messages.js 字典 zh 值对照收口前各模块模板字面量
//      （HEAD=a1e46b4 原文逐字复制）断言——硬契约，含 effort model 降级告警；
//   ② lang 归一：仅精确 'en' 生效英文，非法/缺失（'EN'/'zh-Hans'/undefined/''）
//      一律降级 zh（与 resolveReplyLanguage 降级口径一致），绝不 throw；
//   ③ en 语料：全量 key 双语完整性 + 非信封键 en 输出英文且【】tag 保持中文原字面；
//      升级信封键 en 面整体本地化（tag+槽位字面均为英文等价，T1 评审裁决）；
//   ④ producer 级 lang 参数：withLessonHint / buildResumePrompt（T3 退役后折叠源=
//      中断前部分产出 + 任务书原文）/ preflightEffort / createOscillationDetector
//      en 生效、缺省 zh；
//   ⑤ 未知 key throw（编程错误拦截）。
// en 语料覆盖放本文件（prompt-corpus.selftest 覆盖的是 experts/*.md 语料文件，
// 与 lib 消息文案无关——已在交付摘要声明）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { msg, messageKeys, normalizeReplyLang } from '../lib/messages.js'
import { withLessonHint, buildResumePrompt } from '../lib/tools.js'
import { preflightEffort } from '../lib/effort-preflight.js'
import { createOscillationDetector } from '../lib/oscillation.js'

// ---------- ① zh 逐字节一致（对照 HEAD=a1e46b4 收口前模板字面量）----------

test('T9 ① zh 逐字节：经验提示头行（含 expertName 缺省兜底「专家」）', () => {
  assert.equal(msg('lesson.header', 'zh', { name: '后端工程师' }), '【经验提示｜来自 后端工程师 历次任务沉淀】')
  assert.equal(msg('lesson.header', 'zh', {}), '【经验提示｜来自 专家 历次任务沉淀】')
  // withLessonHint 整行（原实现：`${taskText}\n\n头行\n${lesson}`）
  assert.equal(
    withLessonHint('做 T9', '后端工程师', '- 第一课', 'zh'),
    '做 T9\n\n【经验提示｜来自 后端工程师 历次任务沉淀】\n- 第一课',
  )
  assert.equal(withLessonHint('做 T9', undefined, '- 第一课'), '做 T9\n\n【经验提示｜来自 专家 历次任务沉淀】\n- 第一课')
  assert.equal(withLessonHint('原样', 'x', ''), '原样') // 无命中=原样返回（行为零变化）
})

test('T9 ① zh 逐字节：振荡告警信封（T3 退役后保留面）', () => {
  const det = createOscillationDetector({ threshold: 3 })
  let out = ''
  for (let i = 0; i < 7; i++) out = det.record(i % 2 === 0 ? 'A' : 'B') ?? out
  assert.equal(out,
    '【升级｜振荡｜告警】现状：「A」与「B」之间已交替派工 3 次来回（阈值 3；近 7 次委派呈 A↔B 交替，典型成因是方案分歧未收敛就反复返工）。建议：方案分歧先收敛裁决（评审/PM 检查点/用户裁决），勿在两位专家间反复横跳；同段同对只告警一次，第三个名字打断后重臂。本提示不阻断。')
})

test('T9 ① zh 逐字节：断点续跑（buildResumePrompt 整帧 + answer 尾行）', () => {
  // 有断点数据（T3 退役后折叠源=中断前部分产出 + 任务书原文）+ 专家尾行
  assert.equal(
    buildResumePrompt({ taskText: '做 T9 任务', partialOutput: '半成品产出', expertName: '后端工程师' }),
    [
      '【断点续跑】上一次执行中断，宿主已按持久会话恢复本会话——这是恰好一次的续跑 turn：从中断点继续完成剩余工作，不要重做已完成阶段，完成后正常汇报。',
      '断点数据（勿重做）：',
      '- [中断前部分产出] 半成品产出',
      '- [任务书原文] 做 T9 任务',
      '（续跑专家：后端工程师）',
    ].join('\n'),
  )
  // 无断点数据（partial 与 taskText 皆空；T3 B7 改措辞：板面检查点命令已退役）
  assert.equal(
    buildResumePrompt({}),
    [
      '【断点续跑】上一次执行中断，宿主已按持久会话恢复本会话——这是恰好一次的续跑 turn：从中断点继续完成剩余工作，不要重做已完成阶段，完成后正常汇报。',
      '断点数据：无（中断前无可折入的部分产出）——先复述任务书目标与当前状态、自证理解一致后再继续，禁止无依据盲续。',
    ].join('\n'),
  )
  assert.equal(msg('resume.truncated', 'zh'), '- （更多断点数据超出预算已截断）')
  assert.equal(msg('resume.answerSuffix', 'zh', { reason: 'max_turns' }),
    '【断点续跑】首轮中断（stopReason=max_turns），已按持久会话恢复并完成恰好 1 个续跑 turn')
})

test('T9 ① zh 逐字节：effort 预检双行（model 行有 T15 契约测试钉死）+ 写锁降级', () => {
  const r = preflightEffort({ profile: { model: 'model-A', effort: 'high' }, providerName: 'spawn' })
  assert.deepEqual(r.warnings, [
    '专家档案 model=model-A 未生效：provider "spawn" 未声明 agentOptions 能力（旧代宿主，降级可见）',
    '专家档案 effort=high 未生效（effort 预检）：provider "spawn" 未声明 agentOptions 能力（旧代宿主，降级可见）',
  ])
  assert.deepEqual(r.answerHints, [r.warnings[1]]) // 仅 effort 行进 answer（model 行 console-only）
  assert.equal(msg('lock.degraded', 'zh'), '【per-cwd 写锁降级】本次召唤未加锁（锁面内部错误，fail-open 可见）')
})

// ---------- ② lang 归一（非法/缺失一律 zh）----------

test('T9 ② lang 归一：仅精确 en 生效英文，其余降级 zh；normalizeReplyLang 纯函数', () => {
  assert.equal(normalizeReplyLang('en'), 'en')
  for (const bad of ['EN', 'En', 'zh', 'zh-Hans', 'fr', '', undefined, null, 0, {}, ['en']]) {
    assert.equal(normalizeReplyLang(bad), 'zh', `lang=${String(bad)} 应降级 zh`)
  }
  const enText = msg('resume.truncated', 'en')
  for (const bad of ['EN', 'zh-Hans', '', undefined, null]) {
    assert.equal(msg('resume.truncated', bad),
      msg('resume.truncated', 'zh'), `lang=${String(bad)} 应输出 zh 文本`)
    assert.notEqual(msg('resume.truncated', bad), enText)
  }
})

// ---------- ③ en 语料完整性（全量 key 双语 + tag 原字面）----------

test('T9 ③ en 完整性：全量 key 双语齐备；非信封键 en【】tag 保持中文原字面；升级信封键 en 面整体本地化英文等价', () => {
  const keys = messageKeys()
  assert.ok(keys.length >= 15, `字典应覆盖保留面全部收口行（实测 ${keys.length}）`)
  for (const key of keys) {
    // 双语条目存在且可调用（参数给空对象即可判形态；插值缺失不 throw 即可）
    const zh = msg(key, 'zh')
    const en = msg(key, 'en')
    assert.ok(typeof zh === 'string' && zh.length > 0, `${key} zh 应为非空串`)
    assert.ok(typeof en === 'string' && en.length > 0, `${key} en 应为非空串`)
    assert.notEqual(zh, en, `${key} en 不应照抄 zh`)
  }
  // 抽样：非信封键【】tag 保持中文原字面（协议标记稳定性）；升级信封键 en 面为
  // 本地化英文等价 tag（[ESCALATION|<channel>|<level>]，T1 评审裁决 en 不留中文字面）
  const tagSamples = [
    ['lesson.header', {}, '【经验提示'],
    ['resume.header', {}, '【断点续跑】'],
    ['lock.degraded', {}, '【per-cwd 写锁降级】'],
  ]
  for (const [key, params, tag] of tagSamples) {
    assert.ok(msg(key, 'en', params).startsWith(tag), `${key} en 应以中文 tag「${tag}」开头`)
  }
  const envelopeTagSamples = [
    ['oscillation.warning', { a: 'A', b: 'B', roundTrips: 3, threshold: 3, run: 7 }, '[ESCALATION|oscillation|alarm]'],
    ['cost.budgetExceeded', { used: '5K', budget: '3K' }, '[ESCALATION|cost|circuit-break]'],
    ['failloop.summon', { name: 'x', count: 3, threshold: 3 }, '[ESCALATION|consecutive-failures|alarm]'],
  ]
  for (const [key, params, tag] of envelopeTagSamples) {
    assert.ok(msg(key, 'en', params).startsWith(tag), `${key} en 应以英文等价 tag「${tag}」开头`)
    assert.ok(!msg(key, 'en', params).includes('【'), `${key} en 面不应保留中文【】字面`)
  }
  // 抽样 en 语料语义对照 zh（行动指令保留）：断点数据为空的现役行动指令
  assert.ok(msg('resume.progressEmpty', 'en').includes('Breakpoint data: none'),
    'en 无断点数据行保留「先复述任务书目标与当前状态」行动指令')
})

// ---------- ④ producer 级 lang 参数（en 生效 / 缺省 zh / 显式 en 透传）----------

test('T9 ④ producer en：withLessonHint / buildResumePrompt / preflightEffort / 振荡', () => {
  assert.equal(withLessonHint('做 T9', '后端工程师', '- 第一课', 'en'),
    '做 T9\n\n【经验提示｜from 后端工程师\'s past-task lessons】\n- 第一课')
  const resume = buildResumePrompt({ taskText: 'x', expertName: '后端工程师', lang: 'en' })
  assert.ok(resume.includes('The previous execution was interrupted'))
  assert.ok(resume.startsWith('【断点续跑】'))
  assert.ok(resume.endsWith('(resumed expert: 后端工程师)'))
  const eff = preflightEffort({ profile: { model: 'model-A' }, providerName: 'spawn', lang: 'en' })
  assert.deepEqual(eff.warnings, [
    'Expert profile model=model-A not applied: provider "spawn" does not declare the agentOptions capability (legacy host; degraded but visible)',
  ])
  const det = createOscillationDetector({ threshold: 3 })
  let out = ''
  for (let i = 0; i < 7; i++) out = det.record(i % 2 === 0 ? 'A' : 'B', 'en') ?? out
  assert.ok(out.startsWith('[ESCALATION|oscillation|alarm]'), 'en 信封 tag 本地化英文等价')
  assert.ok(out.includes('round-trips of dispatch (threshold 3'))
  // 非法 lang 降级 zh：producer 级同样只认精确 'en'
  assert.equal(preflightEffort({ profile: { model: 'm' }, providerName: 'p', lang: 'EN' }).warnings[0],
    '专家档案 model=m 未生效：provider "p" 未声明 agentOptions 能力（旧代宿主，降级可见）')
})

// ---------- ⑤ 未知 key throw（编程错误拦截）----------

test('T9 ⑤ msg 未知 key throw；messageKeys 全量覆盖断言', () => {
  assert.throws(() => msg('no.suchKey', 'zh'), /unknown key "no\.suchKey"/)
  // 全量 key 清单与字典收口范围对齐（新增 key 必须双语齐备，见 ③）
  assert.ok(messageKeys().includes('effort.modelDegraded'))
  assert.ok(messageKeys().includes('resume.answerSuffix'))
})
