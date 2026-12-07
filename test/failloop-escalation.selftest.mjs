// 方向 3 连续失败循环升级自测（dev/orchestration-economics-345，node:test，零依赖）。
// 覆盖面（T3 板面退役后收窄：原板面 fail-loop 执法 a/b/c/d 四组用例随板删除，
// 检测器、信封契约与 summon 真链路三组保留）：
// - lib/fail-loop.js 召唤失败循环告警：检测器语义（累计/达阈告警/成功清零/阈值 env）+
//   summon_expert 真链路（连续 3 次召唤失败第 3 次错误尾部附【升级｜连续失败｜告警】信封行、成功重置、
//   DSH_EXPERT_SUMMON_FAILLOOP='0' 关闭零变化）；
// - 升级信封形状契约（振荡/连续失败/成本通道：zh 现状：…建议：…+不阻断尾行；
//   en [ESCALATION|channel|level] Status:…Suggestion:…+不阻断尾行；非升级行不进信封）。
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createSummonFailLoopDetector, summonFailLoopEnabled, summonFailLoopThreshold } from '../lib/fail-loop.js'
import { registerExpertTools } from '../lib/tools.js'
import { msg } from '../lib/messages.js'

test('方向3-lib 检测器：累计达阈告警、每次达阈失败都告警、成功清零、阈值 env 解析', () => {
  assert.equal(summonFailLoopThreshold({}), 3, '缺省 3')
  assert.equal(summonFailLoopThreshold({ DSH_EXPERT_SUMMON_FAILLOOP_N: '5' }), 5)
  assert.equal(summonFailLoopThreshold({ DSH_EXPERT_SUMMON_FAILLOOP_N: '1' }), 3, '<2 回默认')
  assert.equal(summonFailLoopThreshold({ DSH_EXPERT_SUMMON_FAILLOOP_N: 'x' }), 3, '非法回默认')
  assert.equal(summonFailLoopEnabled({}), true)
  assert.equal(summonFailLoopEnabled({ DSH_EXPERT_SUMMON_FAILLOOP: '0' }), false)
  assert.equal(summonFailLoopEnabled({ DSH_EXPERT_SUMMON_FAILLOOP: '' }), false)

  const d = createSummonFailLoopDetector({ threshold: 3 })
  assert.equal(d.recordFailure('甲'), null, '第 1 次：静默累计')
  assert.equal(d.recordFailure('甲'), null, '第 2 次：静默累计')
  const w3 = d.recordFailure('甲')
  assert.ok(w3 && w3.includes('【升级｜连续失败｜告警】') && w3.includes('甲') && w3.includes('不阻断'), w3)
  assert.ok(d.recordFailure('甲'), '第 4 次仍告警（每次失败都是新事件）')
  d.recordSuccess('甲')
  assert.equal(d.recordFailure('甲'), null, '成功清零后重新累计')
  const d2 = createSummonFailLoopDetector({ threshold: 2 })
  assert.equal(d2.recordFailure('乙'), null)
  assert.ok(d2.recordFailure('乙').includes('2 次'), '阈值 2 生效')
})

// ── 升级信封形状契约（方向 3 收口 #4）────────────────────────────────────────

test('方向3-信封形状契约：通道提示级键按语言分别断言（zh【升级｜通道｜级别】现状：…建议：…+不阻断尾行；en [ESCALATION|channel|level] Status:…Suggestion:…+不阻断尾行）', () => {
  // 提示级通道（尾行恒不阻断：zh「本提示不阻断。」/en「This notice does not block.」）。
  const ENVELOPE_KEYS = [
    // [key, params, zhTag, enTag]
    ['oscillation.warning', { a: 'A', b: 'B', roundTrips: 3, threshold: 3, run: 7 }, '【升级｜振荡｜告警】', '[ESCALATION|oscillation|alarm]'],
    ['failloop.summon', { name: '甲', count: 3, threshold: 3 }, '【升级｜连续失败｜告警】', '[ESCALATION|consecutive-failures|alarm]'],
    ['cost.budgetExceeded', { used: '5K', budget: '3K' }, '【升级｜成本｜熔断】', '[ESCALATION|cost|circuit-break]'],
  ]
  for (const [key, params, zhTag, enTag] of ENVELOPE_KEYS) {
    const zhLine = msg(key, 'zh', params)
    assert.ok(zhLine.startsWith(zhTag), `${key}/zh tag 形状：${zhLine}`)
    assert.ok(zhLine.includes('现状：'), `${key}/zh 现状槽位在列：${zhLine}`)
    assert.ok(zhLine.includes('建议：'), `${key}/zh 建议槽位在列：${zhLine}`)
    assert.ok(zhLine.endsWith('本提示不阻断。'), `${key}/zh 提示级尾行：${zhLine}`)
    const enLine = msg(key, 'en', params)
    assert.ok(enLine.startsWith(enTag), `${key}/en tag 形状（本地化英文等价）：${enLine}`)
    assert.ok(enLine.includes('Status:'), `${key}/en 现状槽位在列：${enLine}`)
    assert.ok(enLine.includes('Suggestion:'), `${key}/en 建议槽位在列：${enLine}`)
    assert.ok(enLine.endsWith('This notice does not block.'), `${key}/en 提示级尾行：${enLine}`)
  }
  // 非升级行不进信封（遥测行维持既有形态，zh/en 两语均不动）
  assert.ok(msg('cost.batchSummary', 'zh', { summons: 1, ok: 1, fail: 0, sum: '5K', budget: '10 tok' }).startsWith('【成本】'))
  assert.ok(msg('cost.batchSummary', 'en', { summons: 1, ok: 1, fail: 0, sum: '5K', budget: '10 tok' }).startsWith('【成本】'))
})

test('方向3-lib summon 真链路：同一专家连续 3 次召唤失败第 3 次附【升级｜连续失败｜告警】信封行，成功重置，开关关闭零变化', async (t) => {
  const saved = process.env.DSH_EXPERT_SUMMON_FAILLOOP
  delete process.env.DSH_EXPERT_SUMMON_FAILLOOP
  t.after(() => {
    if (saved === undefined) delete process.env.DSH_EXPERT_SUMMON_FAILLOOP
    else process.env.DSH_EXPERT_SUMMON_FAILLOOP = saved
  })
  const root = mkdtempSync(join(tmpdir(), 'd3-summon-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dst = join(root, 'dst')
  mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({
    core: [{ source: 'bundled-core', file: 'a.md', name: '甲' }, { source: 'bundled-core', file: 'b.md', name: '乙' }],
  }))
  const descriptors = []
  const ctx = {
    tools: { register: (d) => descriptors.push(d) },
    subagents: {
      getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
      start: async () => ({ result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }),
    },
  }
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: root })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // 「不存在」触发解析失败（召唤失败，不消耗 run）；前两次静默，第三次附告警
  const failOnce = async (expert = '不存在专家') => {
    try {
      await summon.execute({ expert, task: '任务' }, { agent: {} })
      return null
    } catch (error) {
      return String(error.message)
    }
  }
  const e1 = await failOnce()
  const e2 = await failOnce()
  const e3 = await failOnce()
  assert.ok(!e1.includes('【升级｜连续失败｜告警】') && !e2.includes('【升级｜连续失败｜告警】'), '前两次静默')
  assert.ok(e3.includes('【升级｜连续失败｜告警】') && e3.includes('不存在专家'), `第三次达阈附告警：${e3}`)
  const e4 = await failOnce()
  assert.ok(e4.includes('【升级｜连续失败｜告警】'), '达阈后每次失败都告警（每次都是新事件）')
  // 成功召唤甲 → 清零的是甲的 streak；不存在专家无成功，streak 保持达阈（继续告警）
  await summon.execute({ expert: '甲', task: '正常任务' }, { agent: {} })
  const f1 = await failOnce()
  assert.ok(f1.includes('【升级｜连续失败｜告警】'), '未成功过的专家 streak 不被他人成功清零')
  // 甲自身循环：空任务=召唤失败（task 必填，解析后失败）×3 → 告警；成功一次 → 清零；再失败从 0 起算
  const failA = async () => {
    try {
      await summon.execute({ expert: '甲', task: '' }, { agent: {} })
      return null
    } catch (error) {
      return String(error.message)
    }
  }
  const a1 = await failA()
  const a2 = await failA()
  const a3 = await failA()
  assert.ok(!a1.includes('【升级｜连续失败｜告警】') && !a2.includes('【升级｜连续失败｜告警】'), '甲：前两次静默')
  assert.ok(a3.includes('【升级｜连续失败｜告警】') && a3.includes('甲'), '甲：第三次达阈告警')
  await summon.execute({ expert: '甲', task: '正常任务' }, { agent: {} })
  const a4 = await failA()
  assert.ok(!a4.includes('【升级｜连续失败｜告警】'), '甲成功重置后再失败从 0 起算（首次静默）')
  // 开关关闭（沿振荡告警先例：enabled 在 register 时读取——须全新注册实例验证零变化）
  process.env.DSH_EXPERT_SUMMON_FAILLOOP = '0'
  const descriptors2 = []
  const ctx2 = {
    tools: { register: (d) => descriptors2.push(d) },
    subagents: ctx.subagents,
  }
  registerExpertTools(ctx2, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: root })
  const summon2 = descriptors2.find((d) => d.name === 'summon_expert')
  for (let i = 0; i < 4; i++) {
    try {
      await summon2.execute({ expert: '不存在专家', task: '任务' }, { agent: {} })
      assert.fail('应当失败')
    } catch (error) {
      assert.ok(!String(error.message).includes('【升级｜连续失败｜告警】'), `关闭态第 ${i + 1} 次失败零告警`)
    }
  }
})
