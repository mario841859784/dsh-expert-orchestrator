// test/summon-envelope.selftest.mjs — 3.0.1 summon_expert 信封契约回归（node:test，零依赖）。
//
// 背景：runExpert 返回值自路由遥测（⑤埋点）起 additive 带 stopReason（lib/tools.js
// 一次性路径与续跑两路径），而 summon_expert 的 output.schema 声明契约=
// {expert,answer}（additionalProperties:false）——宿主按声明契约对返回值严格校验，
// 多余键整包拒收（INVALID_TOOL_OUTPUT "value.stopReason is not a declared property"）。
// 修复=execute 边界挑拣（runExpert 内部返回值不动，stopReason 仍是遥测数据源）。
//
// 三用例：①一次性完成路径 execute 返回值键集恰为 {expert,answer}（且钉死 output.schema
// 契约不扩）；②断点续跑后完成路径同断言；③防御性：stopReason 不得出现在返回值（两路径）。
// mock 形态对齐 test/tools.selftest.mjs 既有 mock（one-shot start receipt / newGenHost
// emitEnd 结算事件）。
process.env.DSH_EXPERT_REPLY_LANG = 'zh'
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerExpertTools } from '../lib/tools.js'

const tick = () => new Promise((r) => setTimeout(r, 15))

/** 进程级环境守卫：遥测/成本/续跑开关残留会污染用例，进入前清空、结束按原值归还。 */
const guardEnv = (t) => {
  const keys = ['DSH_EXPERT_RESUME', 'DSH_EXPERT_TOKEN_BUDGET', 'DSH_EXPERT_ROUTE_PREF', 'DSH_EXPERT_CWD_LOCK']
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  for (const k of keys) delete process.env[k]
  t.after(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  })
}

const rosterFixture = (dir, names) => {
  mkdirSync(join(dir, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dir, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: names.map((n) => ({ source: 'bundled-core', file: `${n}.md`, name: n })) }))
}

/** 一次性宿主 mock：旧宿主形态（仅 start+getProvider，无 continuation 面 → seam 探测
 *  静默 null）→ runExpert 走 one-shot 现状路径；start 返回
 *  { result: Promise.resolve({ stopReason:'completed', output:[…] }), dispose }
 *  （与宿主 receipt { output, stopReason } 契约同形）。 */
const oneShotHost = ({ answer = '一次性完成输出' } = {}) => {
  const state = { startSpecs: [], disposeCalls: 0 }
  const provider = { capabilities: { persona: true, toolFilter: true } }
  const ctx = {
    tools: { register: () => {}, get: () => ({}) },
    on: () => () => {},
    subagents: {
      getProvider: () => provider,
      start: async (providerName, request) => {
        state.startSpecs.push({ providerName, request })
        return {
          result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: answer }] }),
          dispose: async () => { state.disposeCalls += 1 },
        }
      },
    },
  }
  return { ctx, state, provider }
}

/** 新一代宿主 mock（对齐 test/tools.selftest.mjs newGenHost）：startContinuable/
 *  sendMessage/interrupt/drainContinuableChildren + ctx.on('subagent/end') 订阅；
 *  emitEnd(info) 手工投递结算事件驱动断点续跑。provider 能力标志用 0.3.0 形态
 *  （continuable: true 字段，无 prepareContinuable 方法——双代标志 seam 均接受）。 */
const newGenHost = () => {
  const state = { startCalls: 0, startSpecs: [], sendMessageCalls: [], listeners: new Set() }
  const provider = { capabilities: { persona: true, toolFilter: true }, continuable: true }
  const ctx = {
    tools: { register: () => {}, get: () => ({}) },
    on: (ev, fn) => {
      if (ev === 'subagent/end') {
        state.listeners.add(fn)
        return () => state.listeners.delete(fn)
      }
      return () => {}
    },
    subagents: {
      getProvider: () => provider,
      start: async () => ({ result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'one-shot' }] }), dispose: async () => {} }),
      startContinuable: async (spec) => {
        state.startCalls += 1
        state.startSpecs.push(spec)
        return { childId: `child-${state.startCalls}`, messageId: `m${state.startCalls}` }
      },
      sendMessage: async (sender, childId, content, options) => {
        state.sendMessageCalls.push({ sender, childId, content, options })
        return `msg-${state.sendMessageCalls.length}`
      },
      interrupt: () => {},
      drainContinuableChildren: async () => {},
    },
  }
  const emitEnd = (info) => { for (const fn of [...state.listeners]) fn(info) }
  return { ctx, state, emitEnd }
}

const makeSummon = (ctx, dir) => {
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: dir })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  assert.ok(summon)
  return summon
}

test('3.0.1 ① 一次性完成路径：execute 返回值键集恰为 {expert,answer}，output.schema 契约不扩', async (t) => {
  guardEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 'summon-envelope-1-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state } = oneShotHost()
  const summon = makeSummon(ctx, dir)
  // 契约钉死（红线：不扩 output schema——挑拣在 execute 边界，schema 保持 {expert,answer}）
  assert.deepEqual(summon.output.schema, {
    type: 'object',
    additionalProperties: false,
    properties: { expert: { type: 'string', required: true }, answer: { type: 'string', required: true } },
  })
  const v = await summon.execute({ expert: '后端工程师', task: '实现接口层' }, { agent: {} })
  assert.deepEqual(Object.keys(v).sort(), ['answer', 'expert'])
  assert.equal(v.expert, '后端工程师')
  assert.equal(v.answer, '一次性完成输出')
  assert.equal(state.startSpecs.length, 1) // 确证走的是 one-shot 一次性路径
  assert.equal(state.disposeCalls, 1)
})

test('3.0.1 ② 断点续跑后完成路径：execute 返回值键集恰为 {expert,answer}', async (t) => {
  guardEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 'summon-envelope-2-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state, emitEnd } = newGenHost()
  const summon = makeSummon(ctx, dir)
  const p = summon.execute({ expert: '后端工程师', task: '实现接口层' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.equal(state.startCalls, 1)
  await tick()
  // 首轮中断（error 可续跑）→ 恰好一个续跑 turn → 续跑完成
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '已导出 model.js……（中断）' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.sendMessageCalls[0].childId, 'child-1')
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
  const v = await p
  assert.deepEqual(Object.keys(v).sort(), ['answer', 'expert'])
  assert.equal(v.expert, '后端工程师')
  assert.ok(v.answer.includes('接口层完成'))
  assert.ok(v.answer.includes('断点续跑')) // 续跑 answer 附 answerSuffix 提示行
  assert.equal(state.sendMessageCalls.length, 1) // 恰好一个续跑 turn
})

test('3.0.1 ③ 防御性：stopReason 不得出现在 summon_expert 返回值（一次性与续跑两路径）', async (t) => {
  guardEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 'summon-envelope-3-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  // 一次性完成路径
  {
    const { ctx } = oneShotHost()
    const summon = makeSummon(ctx, dir)
    const v = await summon.execute({ expert: '后端工程师', task: '任务A' }, { agent: {} })
    assert.ok(!('stopReason' in v), '一次性路径返回值不得携带 stopReason')
    assert.deepEqual(Object.keys(v).sort(), ['answer', 'expert'])
  }
  // 续跑后完成路径
  {
    const { ctx, state, emitEnd } = newGenHost()
    const summon = makeSummon(ctx, dir)
    const p = summon.execute({ expert: '后端工程师', task: '任务B' }, { agent: {} })
    for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
    await tick()
    emitEnd({ id: 'child-1', stopReason: 'max-tokens', lastAssistantMessage: [{ type: 'text', text: '写到一半…' }] })
    for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
    emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
    const v = await p
    assert.ok(!('stopReason' in v), '续跑路径返回值不得携带 stopReason')
    assert.deepEqual(Object.keys(v).sort(), ['answer', 'expert'])
  }
})
