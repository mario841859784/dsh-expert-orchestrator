// test/tools.selftest.mjs — lib/tools.js 纯函数自测（node:test，零依赖）。
// 覆盖：sanitizePersona / loadRoster / loadAliases / resolveExpert（解析链全
// 分支）/ rosterCandidates（花名册归一）/ P1 经验池（expertLessonSlug /
// loadExpertLessons / withLessonHint）/ P2 方法论分层（extractPersonaMethod /
// splitPersona）。文件系统用例使用 os.tmpdir() 临时目录，结束后清理，不触碰
// 仓库内任何数据。
// T9（gh-issues-1-2）：本文件大量断言按 zh 提示行字面（含 summon E2E 与 model
// 降级告警逐字节契约）——钉 zh 语言，保证 DSH_EXPERT_REPLY_LANG=en 全量验收
// 运行时本文件仍按 zh 断言（en 行为面由 test/messages.selftest.mjs 覆盖）。
process.env.DSH_EXPERT_REPLY_LANG = 'zh'
import test from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, renameSync, symlinkSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  aliasLoose,
  buildRecursionAllowList,
  buildResumePrompt,
  createSettlementWatcher,
  detectResumeSeam,
  expandMcpWhitelistDeny,
  EXPERT_TOOLS_DENY_LIST,
  expertLessonSlug,
  extractPersonaMethod,
  filterRestrictableTools,
  loadAliases,
  loadExpertLessons,
  loadRoster,
  neutralizePromptTemplates,
  parseSourceName,
  parseToolGuidanceSections,
  pruneUnavailableToolSections,
  profileKeyAliasResolver,
  registerExpertTools,
  RESUMABLE_STOP_REASONS,
  RESUME_PROMPT_MAX_CHARS,
  resolveExpert,
  resolveProfileEffect,
  restrictProbeFaces,
  rosterCandidates,
  sanitizePersona,
  splitPersona,
  withLessonHint,
  withProfileConstraints,
} from '../lib/tools.js'
import {
  EXPERT_PROFILE_FIELDS,
  EXPERT_PROFILES_FILENAME,
  globalProfilesPath,
  loadExpertProfiles,
  parseExpertProfile,
  profileForExpert,
  projectProfilesPath,
  profilesEnabled,
} from '../lib/expert-profiles.js'
import { remoteCleanupCustomDeleted, remoteDeleteCustom, remoteSaveCustom, SOURCE_ID_RE } from '../lib/index.js'
import {
  FILE_LAYER_SOURCE_ID,
  globalExpertsDir,
  projectExpertsDir,
  parseExpertFile,
  parseExpertFrontmatter,
  loadFileExperts,
  readFileLayerPersona,
  resolveFileExpert,
  scanExpertDir,
} from '../lib/expert-files.js'
import { copyFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { readFileSync } from 'node:fs'
import { realpathSync } from 'node:fs' // T26 链路 cwd 归一断言用（existsSync 已于本文件 1811 行导入）
// T3 适配（dsh-expert-alpha4）：agentPreset（preset 组合）通道——per-summon
// Agent Preset 挂载/选择（lib/summon-preset.js；设计文档
// dsh-expert-alpha4-t3-design.md）。
import {
  SUMMON_PRESET_ID_PREFIX,
  SUMMON_RESTRICT_ROW_URL,
  agentPresetsService,
  buildPresetChannelToolFilter,
  buildSummonPresetDefinition,
  createSummonPresetCache,
  createSummonPresetRefs,
  ensureSummonPreset,
  releaseSummonPreset,
  summonCustomSkillDirs,
  summonPresetBasePlugins,
  summonPresetKey,
} from '../lib/summon-preset.js'

const PERSONA_LIMIT = 100000 // 与 tools.js MAX_PERSONA_CHARS 一致

test('sanitizePersona: 非字符串与空输入归零', () => {
  assert.equal(sanitizePersona(undefined), '')
  assert.equal(sanitizePersona(null), '')
  assert.equal(sanitizePersona(42), '')
  assert.equal(sanitizePersona(''), '')
  assert.equal(sanitizePersona('   '), '')
})

test('sanitizePersona: 剥离首部 frontmatter（含 CRLF 变体）', () => {
  assert.equal(sanitizePersona('---\nname: x\n---\nBODY'), 'BODY')
  assert.equal(sanitizePersona('---\r\nname: x\r\n---\r\nBODY'), 'BODY')
  // frontmatter 之外的正文内 --- 不受影响
  assert.equal(sanitizePersona('---\na: b\n---\nA\n---\nB'), 'A\n---\nB')
  // 非 frontmatter 开头不剥
  assert.equal(sanitizePersona('# 标题\n---\nx'), '# 标题\n---\nx')
})

test('sanitizePersona: 清理控制字符但保留 \\n \\t', () => {
  const dirty = 'a\u0000b\u0007c\u001bd\u007fe\u000bf\u000cf\tg\nh'
  assert.equal(sanitizePersona(dirty), 'abcdeff\tg\nh')
})

test('sanitizePersona: 超过 100K 码点截断到上限', () => {
  const body = 'x'.repeat(PERSONA_LIMIT + 10)
  const out = sanitizePersona(`---\nk: v\n---\n${body}`)
  assert.equal(out.length, PERSONA_LIMIT)
  // 恰好不超不截
  const exact = 'y'.repeat(PERSONA_LIMIT)
  assert.equal(sanitizePersona(exact), exact)
})

// ── 模板括号中和（P3）：防宿主 interpolate 把 persona 内 {{name}} 当变量 ──
test('neutralizePromptTemplates: CI 模板片段双花括号全部中和', () => {
  // 典型现场形态：${{ github.sha }}（名字含点，宿主 VARIABLE_NAME 必拒）；
  // 括号内空格保留，仅双花括号本身被替换
  assert.equal(neutralizePromptTemplates('echo ${{ github.sha }}'), 'echo $« github.sha »')
  assert.equal(neutralizePromptTemplates('echo ${{github.sha}}'), 'echo $«github.sha»')
  assert.equal(neutralizePromptTemplates('{{a}} {{ b.c }} {{{d}}}'), '«a» « b.c » «{d»}') // 单花括号不动
  // 孤立 {{（无闭合）同样被中和——宿主对含 }} 者直接 throw
  assert.equal(neutralizePromptTemplates('孤立 {{ 开头'), '孤立 « 开头')
  assert.equal(neutralizePromptTemplates('只有 }}'), '只有 »')
  // 普通单花括号原样；无花括号原样；确定性
  assert.equal(neutralizePromptTemplates('普通 {a} 与 JSON { "k": 1 }'), '普通 {a} 与 JSON { "k": 1 }')
  assert.equal(neutralizePromptTemplates('无括号文本'), '无括号文本')
  assert.equal(neutralizePromptTemplates('{{x}}'), neutralizePromptTemplates('{{' + 'x}}'))
  // 非字符串透传（不参与 sanitize 归零语义，由 sanitizePersona 统一处理）
  assert.equal(neutralizePromptTemplates(undefined), undefined)
})

test('sanitizePersona: 模板括号中和接入全管线（零 {{ }} 残留）', () => {
  const persona = '---\ntitle: x\n---\nCI 步骤：echo ${{ github.sha }} 与 {{ a.b }}\n单括号 {a} 保留'
  const out = sanitizePersona(persona)
  assert.ok(!out.includes('{{'))
  assert.ok(!out.includes('}}'))
  assert.ok(out.includes('$« github.sha »'))
  assert.ok(out.includes('« a.b »'))
  assert.ok(out.includes('{a}')) // 单花括号不受影响
  // 孤立 {{（无闭合）也被中和；frontmatter 之外的正文处理正常
  assert.equal(sanitizePersona('孤立 {{ 片段'), '孤立 « 片段')
  // 畸形 {{ a.b }}（名字含点）中和后宿主解析器不可能命中
  const malformed = sanitizePersona('模板 {{ a.b }} 示例')
  assert.ok(!malformed.includes('{{') && !malformed.includes('}}'))
})

// ── loadRoster / loadAliases：文件系统语义 ──────────────────────────────
let dir // 正常 fixture（两文件均为合法 JSON）
let brokenDir // 损坏 fixture（两文件均为损坏 JSON，供容错语义断言）
test.before(() => {
  dir = mkdtempSync(join(tmpdir(), 'tools-selftest-'))
  mkdirSync(join(dir, 'expert-sources', 'merged'), { recursive: true })
  mkdirSync(join(dir, 'skills', 'expert-orchestration'), { recursive: true })
  writeFileSync(join(dir, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: [] }))
  writeFileSync(join(dir, 'skills', 'expert-orchestration', 'roster-aliases.json'), '{"aliases":{}}')
  brokenDir = mkdtempSync(join(tmpdir(), 'tools-selftest-broken-'))
  mkdirSync(join(brokenDir, 'expert-sources', 'merged'), { recursive: true })
  mkdirSync(join(brokenDir, 'skills', 'expert-orchestration'), { recursive: true })
  writeFileSync(join(brokenDir, 'expert-sources', 'merged', 'roster.json'), '{not-json')
  writeFileSync(join(brokenDir, 'skills', 'expert-orchestration', 'roster-aliases.json'), '{"aliases":')
})
test.after(() => {
  rmSync(dir, { recursive: true, force: true })
  rmSync(brokenDir, { recursive: true, force: true })
})

test('loadRoster: 正常 / 文件缺失 / 损坏 JSON', () => {
  assert.deepEqual(loadRoster(dir), { core: [] })
  assert.equal(loadRoster(join(dir, 'missing-root')), null) // 文件缺失 → null
  assert.equal(loadRoster(dir.replace(/.$/, '')), null) // 目录不存在 → null
  assert.equal(loadRoster(brokenDir), null) // 损坏 JSON → null（readJsonFile 容错契约）
})

test('loadAliases: 正常 / 文件缺失 / 损坏 JSON', () => {
  assert.deepEqual(loadAliases(dir), { aliases: {} })
  assert.equal(loadAliases(join(dir, 'missing-root')), null)
  assert.equal(loadAliases(brokenDir), null) // 损坏 JSON → null
})

test('rosterCandidates: core + sources 归一，shadowed/disabled 透传', () => {
  const roster = {
    core: [
      { source: 'bundled-core', file: 'a.md', name: '后端工程师', title: 'Backend', disabled: true },
      { file: 'noname.md' }, // source 缺省回落 bundled-core，name/title 缺省 null
      { noshape: true }, // 无 file → 剔除
    ],
    sources: [
      { id: 'zh', files: [{ file: 'b.md', name: '后端工程师', shadowed: true }] },
    ],
  }
  const cs = rosterCandidates(roster)
  assert.equal(cs.length, 3)
  assert.deepEqual(cs[0], { source: 'bundled-core', file: 'a.md', name: '后端工程师', title: 'Backend', shadowed: false, disabled: true })
  assert.deepEqual(cs[1], { source: 'bundled-core', file: 'noname.md', name: null, title: null, shadowed: false, disabled: false })
  assert.deepEqual(cs[2], { source: 'zh', file: 'b.md', name: '后端工程师', title: null, shadowed: true, disabled: false })
  assert.deepEqual(rosterCandidates(null), [])
  assert.deepEqual(rosterCandidates({}), [])
})

// ── resolveExpert：解析链 exact → alias → title → 歧义/拒绝 ─────────────
const core = { source: 'bundled-core', file: 'backend.md', name: '后端工程师', title: 'Backend Engineer', shadowed: false, disabled: false }
const zhDup = { source: 'agency-agents-zh', file: 'backend.md', name: '后端工程师', title: 'Backend Engineer', shadowed: false, disabled: false }
const ghost = { source: 'bundled-core', file: 'ghost.md', name: '影子工程师', title: null, shadowed: true, disabled: false }
const off = { source: 'bundled-core', file: 'off.md', name: '停用专家', title: null, shadowed: false, disabled: true }
const solo = { source: 'bundled-core', file: 'solo.md', name: '孤名专家', title: 'Unique Title', shadowed: false, disabled: false }
const aliases = { aliases: { 老后端: { source: 'bundled-core', path: 'backend.md' } } }

test('resolveExpert: name 精确命中（大小写与首尾空白归一）', () => {
  const r = resolveExpert([solo], aliases, '  孤名专家 ')
  assert.ok(r.ok)
  assert.equal(r.expert.file, 'solo.md')
})

test('resolveExpert: 跨源重名消歧 → ambiguous 附候选清单', () => {
  const r = resolveExpert([core, zhDup], aliases, '后端工程师')
  assert.equal(r.ok, false)
  assert.equal(r.reason, 'ambiguous')
  assert.equal(r.candidates.length, 2)
  assert.deepEqual(r.candidates.map((c) => c.source), ['bundled-core', 'agency-agents-zh'])
})

test('resolveExpert: 惯用名 alias 命中（source+path 定位）', () => {
  const r = resolveExpert([core, zhDup], aliases, '老后端')
  assert.ok(r.ok)
  assert.equal(r.expert.source, 'bundled-core')
  assert.equal(r.expert.file, 'backend.md')
})

test('resolveExpert: 无歧义 title 命中；多 title 命中 → ambiguous', () => {
  const ok = resolveExpert([solo], aliases, 'unique title')
  assert.ok(ok.ok)
  const amb = resolveExpert([core, zhDup], aliases, 'backend engineer')
  assert.equal(amb.ok, false)
  assert.equal(amb.reason, 'ambiguous')
})

test('resolveExpert: 未命中 → missing（含空输入）', () => {
  assert.deepEqual(resolveExpert([solo], aliases, '不存在'), { ok: false, reason: 'missing' })
  assert.equal(resolveExpert([solo], aliases, '  ').reason, 'missing')
  assert.equal(resolveExpert([solo], aliases, '').reason, 'missing')
  assert.equal(resolveExpert([solo], aliases, undefined).reason, 'missing')
})

test('resolveExpert: disabled 拒绝', () => {
  const r = resolveExpert([off], aliases, '停用专家')
  assert.equal(r.ok, false)
  assert.equal(r.reason, 'expertDisabled')
  assert.equal(r.expert.file, 'off.md')
})

test('resolveExpert: shadowed 拒绝', () => {
  const r = resolveExpert([ghost], aliases, '影子工程师')
  assert.equal(r.ok, false)
  assert.equal(r.reason, 'expertShadowed')
  assert.equal(r.expert.file, 'ghost.md')
})

test('resolveExpert: alias 指向不存在的 source/path → missing', () => {
  const broken = { aliases: { 野名: { source: 'nowhere', path: 'x.md' } } }
  assert.equal(resolveExpert([solo], broken, '野名').reason, 'missing')
  assert.equal(resolveExpert([solo], null, '孤名专家').ok, true) // aliases 缺省不炸
})

// ── 审计 2026-11-10：『来源名/原名』消歧通道 + 别名空格变体归一 ─────────────
// 真实失败样本（NAS 14 天 259 调用）：死语法重试 10 次（bundled-core/code-reviewer
// 等 4 形态）+ 别名空格变体 3 次（DevOps自动化工程师）。以下逐形态钉死。
test('parseSourceName: 审计三形态全兼容 + 非形态返 null', () => {
  assert.deepEqual(parseSourceName('bundled-core/code-reviewer'), { source: 'bundled-core', name: 'code-reviewer' })
  assert.deepEqual(parseSourceName('bundled-core/code-reviewer.md'), { source: 'bundled-core', name: 'code-reviewer' })
  assert.deepEqual(parseSourceName('bundled-core / devops-engineer.md'), { source: 'bundled-core', name: 'devops-engineer' })
  assert.deepEqual(parseSourceName('zh /后端工程师'), { source: 'zh', name: '后端工程师' })
  // 非 source/name 形态：无 '/'、首段/末段为空、仅剩 .md
  assert.equal(parseSourceName('no-slash'), null)
  assert.equal(parseSourceName(undefined), null)
  assert.equal(parseSourceName('/code-reviewer'), null)
  assert.equal(parseSourceName('bundled-core/'), null)
  assert.equal(parseSourceName('bundled-core/.md'), null)
  // 首个 '/' 拆分：source 不含 '/'，name 保留内部 '/'
  assert.deepEqual(parseSourceName('src/a/b.md'), { source: 'src', name: 'a/b' })
})

test('resolveExpert: source/name 通道——审计三形态命中 + 来源内 file 路径整串回填', () => {
  const core = { source: 'bundled-core', file: 'cr.md', name: 'code-reviewer', title: '代码审查专家', shadowed: false, disabled: false }
  const other = { source: 'agency-agents-zh', file: 'engineering/code-reviewer.md', name: 'code-reviewer', title: null, shadowed: false, disabled: false }
  assert.equal(resolveExpert([core, other], aliases, 'bundled-core/code-reviewer').expert, core)
  assert.equal(resolveExpert([core, other], aliases, 'bundled-core/code-reviewer.md').expert, core)
  assert.equal(resolveExpert([core, other], aliases, 'agency-agents-zh / code-reviewer').expert, other)
  // 来源内相对 file 路径（去 .md）整串回填——兼容旧报错清单形态
  assert.equal(resolveExpert([core, other], aliases, 'agency-agents-zh/engineering/code-reviewer.md').expert, other)
  // source 归一大小写不敏感
  assert.equal(resolveExpert([core], aliases, 'Bundled-Core/code-reviewer').expert, core)
})

test('resolveExpert: source/name 未命中 → 落后续通道（missing）；含 \'/\' 的原生名仍走 name 通道', () => {
  // 来源不存在 / 来源中无此名 → missing（归因文案在 resolveOrThrow E2E 层断言）
  assert.equal(resolveExpert([solo], aliases, 'nowhere/孤名专家').reason, 'missing')
  assert.equal(resolveExpert([solo], aliases, 'bundled-core/不存在名').reason, 'missing')
  // 含 '/' 的合法原生名由 ① name 通道先手接住，不被误拆
  const slashed = { source: 'custom', file: 'x.md', name: 'foo/bar', title: null, shadowed: false, disabled: false }
  assert.equal(resolveExpert([slashed], aliases, 'foo/bar').expert, slashed)
})

test('resolveExpert: source/name 多命中 → ambiguous 附候选（跨源同名，NAS 实况形态）', () => {
  // 未去重花名册（NAS 部署 roster 无 shadowed 标记的实况）：同名跨源并存
  const a = { source: 'bundled-core', file: 'de.md', name: 'devops-engineer', title: '运维工程师', shadowed: false, disabled: false }
  const b = { source: 'awesome-claude-code-subagents', file: 'cat/devops-engineer.md', name: 'devops-engineer', title: null, shadowed: false, disabled: false }
  const r = resolveExpert([a, b], aliases, 'devops-engineer')
  assert.equal(r.reason, 'ambiguous')
  assert.equal(r.candidates.length, 2)
  // 各自 source/name 消歧命中
  assert.equal(resolveExpert([a, b], aliases, 'bundled-core/devops-engineer').expert, a)
  assert.equal(resolveExpert([a, b], aliases, 'awesome-claude-code-subagents/devops-engineer').expert, b)
})

test('aliasLoose: 空格变体唯一命中；逐字优先由 resolveExpert 保证；碰撞放弃；CJK 键', () => {
  const t = { aliases: { 'DevOps 自动化工程师': { source: 'zh', path: 'devops.md' }, '代码审查 工程师': { source: 'zh', path: 'cr.md' } } }
  assert.deepEqual(aliasLoose(t, 'DevOps自动化工程师'), { source: 'zh', path: 'devops.md' })
  assert.deepEqual(aliasLoose(t, 'DevOps  自动化工程师 '), { source: 'zh', path: 'devops.md' }) // 多空白同形
  assert.deepEqual(aliasLoose(t, '代码审查工程师'), { source: 'zh', path: 'cr.md' }) // CJK 键内空格
  // 大小写不敏感（norm 语义）
  assert.deepEqual(aliasLoose(t, 'devops自动化工程师'), { source: 'zh', path: 'devops.md' })
  // 碰撞（两键压空后同形）→ null 宁拒勿猜
  const dup = { aliases: { 'A 专家': { source: 'x', path: '1.md' }, 'A专家': { source: 'x', path: '2.md' } } }
  assert.equal(aliasLoose(dup, 'A 专家'), null)
  assert.equal(aliasLoose(null, 'x'), null)
  assert.equal(aliasLoose(t, ''), null)
})

test('resolveExpert: 别名空格变体回退——逐字键优先，无空格书写经回退命中（审计 DevOps自动化工程师 实况）', () => {
  const zh = { source: 'agency-agents-zh', file: 'engineering/engineering-devops-automator.md', name: 'DevOps 自动化师', title: null, shadowed: false, disabled: false }
  const aliasTable = { aliases: { 'DevOps 自动化工程师': { source: 'agency-agents-zh', path: 'engineering/engineering-devops-automator.md' } } }
  // 逐字（含空格）走原键——行为字节兼容
  assert.equal(resolveExpert([zh], aliasTable, 'DevOps 自动化工程师').expert, zh)
  // 无空格自然书写走回退——审计修复主用例
  assert.equal(resolveExpert([zh], aliasTable, 'DevOps自动化工程师').expert, zh)
  // 别名值指向的 source/path 在候选中不存在 → 仍 missing（与逐字命中同语义）
  assert.equal(resolveExpert([solo], aliasTable, 'DevOps自动化工程师').reason, 'missing')
})

// ── T2（gh-issues-1-2 追问）：档案键/groups members 别名反查器 ───────────────
test('T2 profileKeyAliasResolver: alias 反查 > title 唯一反查；title 多命中宁拒勿猜；无表/查不到=null', () => {
  const candidates = [
    { source: 'bundled-core', file: 'be.md', name: 'backend-engineer', title: '后端工程师' },
    { source: 'bundled-core', file: 'f1.md', name: 'fe-a', title: '重复title' },
    { source: 'bundled-core', file: 'f2.md', name: 'fe-b', title: '重复title' },
    { source: 'agency-agents-zh', file: 'engineering/engineering-git-workflow-master.md', name: 'Git 工作流大师', title: 'Git 工作流大师' },
  ]
  const aliases = { aliases: { 'Git 工作流工程师': { source: 'agency-agents-zh', path: 'engineering/engineering-git-workflow-master.md', nativeName: 'Git 工作流大师', match: 'renamed' } } }
  const r = profileKeyAliasResolver(aliases, candidates)
  assert.equal(r('后端工程师'), 'backend-engineer', 'title 唯一反查（bundled-core 中文显示名）')
  assert.equal(r(' 后端工程师 '), 'backend-engineer', 'trim 后反查')
  assert.equal(r('Git 工作流工程师'), 'Git 工作流大师', 'alias 惯用名 → nativeName')
  assert.equal(r('重复title'), null, 'title 多命中宁拒勿猜')
  assert.equal(r('野名'), null, '查不到=null')
  assert.equal(r(''), null)
  assert.equal(r(null), null)
  // alias 优先于 title：同键两路可达时以 alias 表为准（与 resolveExpert 链序一致）
  const aliases2 = { aliases: { '后端工程师': { source: 'x', path: 'y.md', nativeName: 'backend-engineer-v2', match: 'exact' } } }
  assert.equal(profileKeyAliasResolver(aliases2, candidates)('后端工程师'), 'backend-engineer-v2')
  // 降级路径：无别名表 → title 反查仍可用；无花名册 → alias 反查仍可用
  assert.equal(profileKeyAliasResolver(null, candidates)('后端工程师'), 'backend-engineer')
  assert.equal(profileKeyAliasResolver(aliases, null)('Git 工作流工程师'), 'Git 工作流大师')
  // 双双缺失：恒 null（未传 resolver 之外的第二重零变化前提）
  assert.equal(profileKeyAliasResolver(null, null)('后端工程师'), null)
  // alias 条目缺 nativeName → 落 title 唯一反查兜住；兜不住 → null
  const aliases3 = { aliases: { '后端工程师': { source: 'x', path: 'y.md', match: 'exact' } } }
  assert.equal(profileKeyAliasResolver(aliases3, candidates)('后端工程师'), 'backend-engineer')
  const aliases4 = { aliases: { 野名: { source: 'x', path: 'y.md', match: 'exact' } } }
  assert.equal(profileKeyAliasResolver(aliases4, candidates)('野名'), null)
})

test('EXPERT_TOOLS_DENY_LIST: 递归防护清单冻结且含派生工具', () => {
  assert.throws(() => { EXPERT_TOOLS_DENY_LIST.push('x') })
  for (const t of ['list_experts', 'summon_expert', 'summon_experts', 'subagent', 'subagent_fork', 'workflow']) {
    assert.ok(EXPERT_TOOLS_DENY_LIST.includes(t), t)
  }
})

// ── P1 每专家经验池：slug 派生 / loadExpertLessons / withLessonHint ───────
test('expertLessonSlug: source/file 派生稳定，跨源重名天然消歧', () => {
  assert.equal(expertLessonSlug('bundled-core', 'backend-engineer.md'), 'bundled-core--backend-engineer')
  // 同名专家不同来源 → slug 必然不同
  assert.notEqual(expertLessonSlug('bundled-core', 'backend-engineer.md'), expertLessonSlug('agency-agents-zh', 'backend-engineer.md'))
  // 路径分隔符与不安全字符归一为 '-'；.md 后缀剥除
  assert.equal(expertLessonSlug('Weird Source', 'Sub Dir/Name.md'), 'Weird-Source--Sub-Dir-Name')
  // 确定性：同输入同输出
  const once = expertLessonSlug('custom', '我的专家.md')
  assert.equal(expertLessonSlug('custom', '我的专家.md'), once)
  // slug 对空 file 仍可用（防御）：尾随连字符被归一
  assert.equal(expertLessonSlug('custom', ''), 'custom')
})

test('loadExpertLessons: 正常加载（sanitize 复用剥 frontmatter）/ 缺文件静默 / 2K 截断', () => {
  const lessonsDir = join(dir, 'expert-lessons')
  mkdirSync(lessonsDir, { recursive: true })
  writeFileSync(join(lessonsDir, 'bundled-core--backend-engineer.md'), '---\ntitle: x\n---\n要点一\n要点二')
  const ok = loadExpertLessons(dir, 'bundled-core--backend-engineer')
  assert.equal(ok, '要点一\n要点二') // frontmatter 已剥
  // 缺文件 → 静默 null（不抛出）
  assert.equal(loadExpertLessons(dir, 'custom--不存在'), null)
  assert.equal(loadExpertLessons(dir.replace(/.$/, ''), 'x'), null) // dst 目录不存在也静默
  // 2000 字符截断
  writeFileSync(join(lessonsDir, 'long.md'), 'y'.repeat(2000) + 'OVERFLOW')
  const long = loadExpertLessons(dir, 'long')
  assert.equal(long.length, 2000)
  assert.ok(!long.includes('OVERFLOW'))
  // 空 slug 防御 → null
  assert.equal(loadExpertLessons(dir, ''), null)
})

test('withLessonHint: 尾部注入固定格式 / 无命中行为零变化', () => {
  assert.equal(withLessonHint('任务书', '后端工程师', null), '任务书')
  assert.equal(withLessonHint('任务书', '后端工程师', ''), '任务书')
  assert.equal(
    withLessonHint('任务书', '后端工程师', '要点'),
    '任务书\n\n【经验提示｜来自 后端工程师 历次任务沉淀】\n要点',
  )
  // 固定前缀不被破坏：注入只发生在尾部
  const out = withLessonHint('任务书', 'X', '提示')
  assert.ok(out.startsWith('任务书'))
})

// ── P2 persona 方法论分层：extractPersonaMethod / splitPersona ───────────
test('extractPersonaMethod: frontmatter method 键提取 / 缺失返 null', () => {
  const raw = '---\ntitle: 后端工程师\nmethod: expert-methods/backend-engineer.md\n---\nBODY'
  assert.equal(extractPersonaMethod(raw), 'expert-methods/backend-engineer.md')
  // 无 frontmatter → null（来源包专家典型形态）
  assert.equal(extractPersonaMethod('# 标题\nBODY'), null)
  // 有 frontmatter 无 method → null
  assert.equal(extractPersonaMethod('---\ntitle: x\n---\nBODY'), null)
  assert.equal(extractPersonaMethod(undefined), null)
  assert.equal(extractPersonaMethod(''), null)
  // CRLF 变体
  assert.equal(extractPersonaMethod('---\r\nmethod: m.md\r\n---\r\nBODY'), 'm.md')
})

test('splitPersona: 有标记+method → 瘦 persona + abs 指针行；method 文件缺失回退全文', () => {
  const methodsDir = join(dir, 'expert-methods')
  mkdirSync(methodsDir, { recursive: true })
  writeFileSync(join(methodsDir, 'backend-engineer.md'), '# 领域方法论\n- 清单 A')
  const body = '核心规则\n<!-- methods-cut -->\n深读区清单（不应注入）'
  const out = splitPersona(dir, body, 'expert-methods/backend-engineer.md')
  assert.ok(out.startsWith('核心规则'))
  assert.ok(!out.includes('深读区清单'))
  // 指针行含 dst 注入构造的绝对路径
  assert.ok(out.includes(join(dir, 'expert-methods', 'backend-engineer.md')))
  assert.ok(out.endsWith('任务复杂或触及清单场景时先 read 再动手'))
  // method 文件缺失 → fail-safe 回退全文
  const fallback = splitPersona(dir, body, 'expert-methods/missing.md')
  assert.equal(fallback, body)
})

test('splitPersona: 无标记 / 无 method / 可疑路径 → 原文（向后兼容）', () => {
  const body = '核心规则\n<!-- methods-cut -->\n深读区'
  // 无 cut 标记（即使 method 文件存在）
  assert.equal(splitPersona(dir, '普通 persona 全文', 'expert-methods/backend-engineer.md'), '普通 persona 全文')
  // 无 method 键（来源包专家零变化）
  assert.equal(splitPersona(dir, body, null), body)
  assert.equal(splitPersona(dir, body, ''), body)
  // 可疑路径防御：绝对路径 / 越过 dst / 非 expert-methods/ 前缀（评审加固：
  // 防上游 persona 携带 method 键把 dst 内任意文件路径指给子代理）
  assert.equal(splitPersona(dir, body, '/etc/passwd'), body)
  assert.equal(splitPersona(dir, body, '../escape.md'), body)
  assert.equal(splitPersona(dir, body, 'skills/expert-orchestration/lessons.md'), body)
  assert.equal(splitPersona(dir, body, 'expert-lessons/long.md'), body)
})

test('P2 回归锁：来源包风格 persona 经完整管线（sanitize→split）行为零变化', () => {
  const raw = '---\ntitle: Upstream Expert\n---\n正文 A\n\n正文 B'
  const method = extractPersonaMethod(raw)
  assert.equal(method, null) // 无 method 键
  const sanitized = sanitizePersona(raw)
  assert.equal(splitPersona(dir, sanitized, method), sanitized) // 全文注入，逐字相等
})

// ── T9 召唤通道缺陷回归：restrict 名单过滤 + summon_experts 输出 lossless ──
/** 宿主同款 lossless JSON 判定（零依赖简化版，对齐 dsh-util-values walkJsonValue
 *  规则：有限非 -0 数 / plain object / 稠密数组 / 无 undefined）。 */
const isLosslessJson = (v, seen = new Set()) => {
  if (v === null) return true
  const t = typeof v
  if (t === 'string' || t === 'boolean') return true
  if (t === 'number') return Number.isFinite(v) && !Object.is(v, -0)
  if (t !== 'object') return false
  if (seen.has(v)) return false
  seen.add(v)
  if (Array.isArray(v)) {
    if (Object.getOwnPropertyNames(v).length !== v.length + 1) return false // 稠密
    return v.every((x) => isLosslessJson(x, seen))
  }
  const proto = Object.getPrototypeOf(v)
  if (proto !== Object.prototype && proto !== null) return false
  return Object.keys(v).every((k) => isLosslessJson(v[k], seen))
}

test('filterRestrictableTools: 按宿主注册表剔除未知名 / API 缺失或异常时保守', () => {
  const registry = new Set(['list_experts', 'summon_expert', 'summon_experts', 'subagent_fork', 'workflow']) // 无 subagent（缺陷 A 现场形态）
  const ctxA = { tools: { get: (n) => (registry.has(n) ? {} : undefined) } }
  assert.deepEqual(filterRestrictableTools(ctxA, EXPERT_TOOLS_DENY_LIST), ['list_experts', 'summon_expert', 'summon_experts', 'subagent_fork', 'workflow'])
  // 全部已注册 → 原样（顺序保持）
  const ctxAll = { tools: { get: () => ({}) } }
  assert.deepEqual(filterRestrictableTools(ctxAll, EXPERT_TOOLS_DENY_LIST), [...EXPERT_TOOLS_DENY_LIST])
  // 探测 API 缺失 → 保守原样（退回宿主报错，不静默放宽）
  assert.deepEqual(filterRestrictableTools({}, EXPERT_TOOLS_DENY_LIST), [...EXPERT_TOOLS_DENY_LIST])
  // 探测异常 → 保守保留该名（防护优先）
  const ctxThrow = { tools: { get: () => { throw new Error('boom') } } }
  assert.deepEqual(filterRestrictableTools(ctxThrow, EXPERT_TOOLS_DENY_LIST), [...EXPERT_TOOLS_DENY_LIST])
})

test('T9 缺陷 A 回归：summon 传给宿主的 toolFilter.deny 不含未注册名', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't9-registry-'))
  try {
    mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: [{ source: 'bundled-core', file: 'a.md', name: '测试专家' }] }))
    const descriptors = []
    let captured
    const ctx = {
      tools: {
        register: (d) => descriptors.push(d),
        // 现场形态：注册表无 subagent（其余 deny 名均在）
        get: (n) => (n === 'subagent' ? undefined : {}),
      },
      subagents: {
        getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
        start: async (_provider, opts) => {
          captured = opts
          return { result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }
        },
      },
    }
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '测试专家', task: '任务' }, { agent: {} })
    assert.equal(r.answer, 'ok')
    assert.ok(!captured.toolFilter.deny.includes('subagent')) // 缺陷 A：未注册名不得传给 restrict
    for (const n of ['list_experts', 'summon_expert', 'summon_experts', 'subagent_fork', 'workflow']) {
      assert.ok(captured.toolFilter.deny.includes(n), n)
    }
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T9 缺陷 B 回归：summon_experts 失败条目无 answer 键，返回值全程 lossless', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't9-no-roster-')) // 花名册缺失 → 全部失败（缺陷 B 触发形态）
  try {
    const descriptors = []
    const ctx = {
      tools: { register: (d) => descriptors.push(d) },
      subagents: {
        getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
        start: async () => ({ result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }),
      },
    }
    registerExpertTools(ctx, { dst })
    const t = descriptors.find((d) => d.name === 'summon_experts')
    const value = await t.execute({ experts: [{ expert: '甲', task: 't' }, { expert: '乙', task: 't' }] }, { agent: {} })
    assert.equal(value.results.length, 2)
    for (const entry of value.results) {
      assert.equal(entry.ok, false)
      assert.ok(typeof entry.error === 'string' && entry.error.length > 0)
      assert.ok(!('answer' in entry)) // 缺陷 B 根因：显式 answer: undefined 使宿主快照拒绝
    }
    assert.ok(isLosslessJson(value)) // 宿主 snapshotJsonValue 同规则判定
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T9 缺陷 B 补充：混合成功/失败条目形状正确且 lossless', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't9-mixed-'))
  try {
    mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: [{ source: 'bundled-core', file: 'a.md', name: '测试专家' }] }))
    const descriptors = []
    const ctx = {
      tools: { register: (d) => descriptors.push(d) },
      subagents: {
        getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
        start: async () => ({ result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: '子代理回答' }] }), dispose: async () => {} }),
      },
    }
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const t = descriptors.find((d) => d.name === 'summon_experts')
    const value = await t.execute({ experts: [{ expert: '测试专家', task: 't' }, { expert: '不存在', task: 't' }] }, { agent: {} })
    assert.equal(value.results.length, 2)
    const okEntry = value.results.find((e) => e.ok === true)
    assert.equal(okEntry.answer, '子代理回答')
    assert.ok(!('error' in okEntry))
    const failEntry = value.results.find((e) => e.ok === false)
    assert.ok(!('answer' in failEntry))
    assert.ok(typeof failEntry.error === 'string')
    assert.ok(isLosslessJson(value))
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

// ── T6 P7 专家库管理硬化：list_experts 标注 + custom 软删/清理/乐观锁 ──────
test('T6 list_experts: bySource 展开补 conflict/shadowed 标注，compact 与 total 语义不变', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't6-list-'))
  try {
    mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({
      core: [
        { source: 'bundled-core', file: 'a.md', name: '同名专家', title: 'T1' },
        { source: 'bundled-core', file: 'b.md', name: '独名专家' },
      ],
      sources: [
        { id: 'zh', files: [
          { file: 'a.md', name: '同名专家' },
          { file: 'a2.md', name: '同名专家', shadowed: true },
        ] },
      ],
    }))
    const descriptors = []
    registerExpertTools({ tools: { register: (d) => descriptors.push(d) }, subagents: { getProvider: () => ({}), start: async () => ({}) } }, { dst })
    const t = descriptors.find((d) => d.name === 'list_experts')
    // compact 形态：无 experts/shadowed 字段，total 只计可召唤候选（shadowed 剔除）
    const compact = await t.execute({})
    assert.equal(compact.total, 3)
    assert.ok(compact.sources.every((g) => !('shadowed' in g)))
    // bySource：跨源重名 conflict 标注 + shadowed 副本可见
    const zh = await t.execute({ bySource: 'zh' })
    const zhGroup = zh.sources.find((g) => g.source === 'zh')
    assert.equal(zhGroup.experts.length, 1)
    assert.equal(zhGroup.experts[0].conflict, true)
    // shadowed 条目带代表指路（rep=同名可召唤代表的 name，取不到为 null）
    assert.deepEqual(zhGroup.shadowed, [{ name: '同名专家', title: null, file: 'a2.md', rep: '同名专家' }])
    // bySource：无重名者不打 conflict；无遮蔽者无 shadowed 字段
    const core = await t.execute({ bySource: 'bundled-core' })
    const coreGroup = core.sources.find((g) => g.source === 'bundled-core')
    const dup = coreGroup.experts.find((e) => e.name === '同名专家')
    const solo = coreGroup.experts.find((e) => e.name === '独名专家')
    assert.equal(dup.conflict, true)
    assert.ok(!('conflict' in solo))
    assert.ok(!('shadowed' in coreGroup))
    // 未知名来源仍报错
    await assert.rejects(() => t.execute({ bySource: '不存在' }), /来源不存在或未启用/)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T6 P7 契约锁：deleteCustom 软删+wasEnabled、deleted slug 不可复活、同名可重建', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't6-softdel-'))
  try {
    mkdirSync(join(dst, 'expert-sources'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'sources.json'), JSON.stringify({ version: 1, revision: 0, mirrorPrefixes: null, dedup: { preferLang: null, choice: {} }, sources: [], mergedStateHash: '' }))
    writeFileSync(join(dst, 'expert-sources', 'custom-experts.json'), JSON.stringify({ customExperts: [{ slug: 'custom-00000001', name: '误删专家', description: 'd', prompt: 'P', enabled: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }] }))
    // 软删：deleted 软标 + wasEnabled 记忆（既有契约，回归锁）
    await remoteDeleteCustom(dst, 'custom-00000001', 0)
    const db = JSON.parse(readFileSync(join(dst, 'expert-sources', 'custom-experts.json'), 'utf-8'))
    assert.equal(db.customExperts.length, 1)
    assert.equal(db.customExperts[0].deleted, true)
    assert.equal(db.customExperts[0].wasEnabled, true)
    assert.equal(db.customExperts[0].enabled, false)
    // deleted slug 不可复活（saveCustom 走 missing 拒绝，Error.key 契约）
    await assert.rejects(
      () => remoteSaveCustom(dst, { slug: 'custom-00000001', name: '误删专家', description: 'd', prompt: 'P' }, true, 1),
      (e) => e.key === 'missing',
    )
    // 恢复语义=重建：同名新 slug 可建（duplicate 查重跳过 deleted 记录）
    await remoteSaveCustom(dst, { slug: 'custom-00000002', name: '误删专家', description: 'd', prompt: 'P' }, true, 1)
    const db2 = JSON.parse(readFileSync(join(dst, 'expert-sources', 'custom-experts.json'), 'utf-8'))
    assert.equal(db2.customExperts.length, 2)
    assert.equal(db2.customExperts.find((r) => r.slug === 'custom-00000002').deleted, undefined)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T6 cleanupCustomDeleted: 清空软删记录 bump revision / 无实变不 bump / 乐观锁拒绝过期', async () => {
  const dst = mkdtempSync(join(tmpdir(), 't6-cleanup-'))
  try {
    mkdirSync(join(dst, 'expert-sources'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'sources.json'), JSON.stringify({ version: 1, revision: 3, mirrorPrefixes: null, dedup: { preferLang: null, choice: {} }, sources: [], mergedStateHash: '' }))
    writeFileSync(join(dst, 'expert-sources', 'custom-experts.json'), JSON.stringify({ customExperts: [
      { slug: 'live', name: '活着', description: 'd', prompt: 'P', enabled: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      { slug: 'gone', name: '已删', description: 'd', prompt: 'P', enabled: false, deleted: true, wasEnabled: true, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
    ] }))
    const snap = await remoteCleanupCustomDeleted(dst, 3)
    assert.equal(snap.revision, 4) // 实变 → bump
    const db = JSON.parse(readFileSync(join(dst, 'expert-sources', 'custom-experts.json'), 'utf-8'))
    assert.deepEqual(db.customExperts.map((r) => r.slug), ['live']) // 仅软删记录被清，活记录不动
    // 无实变 → revision 不 bump（对齐「choice already equal」惯例）
    const snap2 = await remoteCleanupCustomDeleted(dst, 4)
    assert.equal(snap2.revision, 4)
    // 乐观锁：过期 revision 拒绝
    await assert.rejects(() => remoteCleanupCustomDeleted(dst, 3), /expert sources state changed/)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

// ── WP-8 设置迁移（v2.6）：宿主 schemastery 命名空间 + 写操作乐观锁具名化 ──
import { buildConfigSchema, buildPluginConfigSchema, loadSchemastery } from '../lib/host-settings.js'
import { SourcesRevisionConflictError } from '../lib/index.js'

/** 在临时目录落一个可 import 的 schemastery 桩模块，返回其文件路径。
 *  withVolatile=false 模拟较旧宿主副本（无 .volatile() 方法）的降级分支；
 *  volatileThrows=true 模拟装饰方法抛错的防御分支。 */
const writeSchemasteryStub = (t, label, { withVolatile = true, broken = false, volatileThrows = false } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), `wp8-stub-${label}-`))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'stub-schemastery.mjs')
  const body = broken
    ? `throw new Error('stub module always fails')\n`
    : `function Schema(def) { return new SchemaCls(def) }
class SchemaCls {
  constructor(def) { this.type = def.type; this.dict = def.dict; this.inner = def.inner; this.meta = {} }
  toJSON() { return { type: this.type, meta: this.meta } }
}
for (const t of ['object', 'string', 'boolean']) {
  Schema[t] = t === 'object'
    ? (dict) => new SchemaCls({ type: 'object', dict })
    : () => new SchemaCls({ type: t })
}
for (const m of ['default', 'description'${withVolatile ? ", 'volatile'" : ''}]) {
  SchemaCls.prototype[m] = function (v) { this.meta[m] = v ?? true; return this }
}
${volatileThrows ? `SchemaCls.prototype.volatile = function () { throw new Error('boom') }\n` : ''}export default Schema
`
  writeFileSync(path, body)
  return path
}

/** 子进程 import lib/index.js 并打印 Config 状态（Config 在模块求值期定格，
 *  注入 env 必须发生在 import 之前，故用子进程隔离验证两条降级分支）。 */
const probeConfigExport = (inject) => {
  const script = "import('file://" + join(PKG_ROOT_ABS, 'lib', 'index.js').replaceAll('\\\\', '/') + "').then((m) => {" +
    "console.log(JSON.stringify({ hasConfig: m.Config !== undefined, apply: typeof m.default?.apply === 'function' }))" +
    '})'
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf-8',
    env: { ...process.env, ...(inject ? { DSH_EXPERT_ORCHESTRATOR_SCHEMASTERY: inject } : {}) },
  })
  assert.equal(r.status, 0, `子进程 import 失败: ${r.stderr}`)
  return JSON.parse(r.stdout.trim())
}
const PKG_ROOT_ABS = fileURLToPath(new URL('..', import.meta.url))

// (a) 注册失败不拖垮插件加载：schemastery 不可解析 → Config=undefined，插件模块照常导出 apply
test('WP-8 (a) schemastery 不可解析：buildConfigSchema 收敛 null，lib/index.js Config=undefined 且插件照常装载', async (t) => {
  // 显式传入不存在的模块路径（/nonexistent/…）：loadSchemastery 必须收敛 null 而非抛出
  assert.equal(await loadSchemastery('/nonexistent/stub-does-not-exist.mjs'), null)
  assert.equal(await buildPluginConfigSchema(), null)
  // 不可用模块 / 空对象 / 缺方法对象 → 全部 null，绝不抛
  assert.equal(buildConfigSchema(null), null)
  assert.equal(buildConfigSchema({}), null)
  assert.equal(buildConfigSchema({ default: { object: () => {} } }), null)
  // broken 桩模块（求值即抛）→ loadSchemastery 跳过、buildPluginConfigSchema 收敛 null
  assert.equal(await buildConfigSchema(await loadSchemastery(writeSchemasteryStub(t, 'broken', { broken: true }))), null)
  // 子进程证据：Config=undefined 时插件默认导出（apply）完好——注册失败不拖垮插件加载
  assert.deepEqual(probeConfigExport(null), { hasConfig: false, apply: true })
})

// (b) 桩 schemastery 构建成功：字段/默认值/volatile 特性探测齐全；缺 volatile 的旧副本降级不抛
test('WP-8 (b) Config schema 构建：volatile 支持时标记 live 开关；旧副本降级为普通字段；坏输入收敛 null', async (t) => {
  // 坏形态（非函数/缺方法/缺 toJSON）→ 全部收敛 null，绝不抛
  assert.equal(buildConfigSchema(null), null)
  assert.equal(buildConfigSchema({ default: { object: () => {} } }), null)
  assert.equal(buildConfigSchema({ default: { object: () => {}, string: () => {}, boolean: () => {} } }), null)
  // 真桩（volatile 支持）：字段齐全、默认值正确、autoClaim 标记 volatile（live 开关）
  const stubPath = writeSchemasteryStub(t, 'volatile', { withVolatile: true })
  const mod = { default: (await import('file://' + stubPath.replaceAll('\\\\', '/'))).default }
  const built = buildConfigSchema(mod)
  assert.ok(built, '桩 schemastery 下应成功构建')
  assert.equal(typeof built.toJSON, 'function') // 宿主 SettingsForms.schema 的形态检查
  assert.deepEqual(Object.keys(built.dict).sort(), ['expertTools', 'replyLanguage']) // T7：新增 replyLanguage（T3 B5：autoClaim 旋钮随板退役）
  assert.equal(built.dict.replyLanguage.meta.volatile, true) // T7：回复语言 live 开关（缺省 zh）
  assert.equal(built.dict.replyLanguage.meta.default, 'zh')
  assert.equal(built.dict.expertTools.dict.provider.meta.default, 'spawn')
  // 旧副本（无 .volatile() 方法）：字段降级注册为普通字段，构建不抛
  const stubOld = writeSchemasteryStub(t, 'novolatile', { withVolatile: false })
  const modOld = { default: (await import('file://' + stubOld.replaceAll('\\\\', '/'))).default }
  const builtOld = buildConfigSchema(modOld)
  assert.ok(builtOld, '无 volatile 的旧副本也应成功构建')
  assert.ok(!('volatile' in builtOld.dict.replyLanguage.meta), '缺 volatile 方法时不得标记 volatile')
  assert.ok(builtOld.dict.expertTools, '旧副本 expertTools 仍注册')
  // 装饰方法抛错（.volatile() 存在但抛错）→ optional() 退回未装饰字段而非构建失败
  const stubThrow = writeSchemasteryStub(t, 'throwvolatile', { volatileThrows: true })
  const modThrow = { default: (await import('file://' + stubThrow.replaceAll('\\\\', '/'))).default }
  const builtThrow = buildConfigSchema(modThrow)
  assert.ok(builtThrow, '装饰抛错时仍应成功构建')
  assert.ok(!('volatile' in builtThrow.dict.replyLanguage.meta), '装饰抛错时不得带上 volatile 标记')
})

// (c) 写操作 stale 返回具名错误（SourcesRevisionConflictError / REVISION_CONFLICT）且不落盘
test('WP-8 (c) 乐观锁 stale 具名化：name/code/expected/actual 齐全，板文件逐字节未变，消息文本保持回归兼容', async (t) => {
  const dst = mkdtempSync(join(tmpdir(), 'wp8-stale-'))
  try {
    mkdirSync(join(dst, 'expert-sources'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'sources.json'), JSON.stringify({ version: 1, revision: 7, mirrorPrefixes: null, dedup: { preferLang: null, choice: {} }, sources: [], mergedStateHash: '' }))
    const before = readFileSync(join(dst, 'expert-sources', 'sources.json'))
    // 过期 revision → 具名错误（消息文本不变，既有 client 按 /expert sources state changed/ 分支）
    await assert.rejects(
      () => remoteCleanupCustomDeleted(dst, 6),
      (e) => {
        assert.equal(e.name, 'SourcesRevisionConflictError')
        assert.equal(e.code, 'REVISION_CONFLICT')
        assert.equal(e.expected, 6)
        assert.equal(e.actual, 7)
        assert.match(e.message, /expert sources state changed/)
        return true
      },
    )
    assert.equal(readFileSync(join(dst, 'expert-sources', 'sources.json')).equals(before), true) // stale 拒绝不落盘
    // 直接构造：错误类可独立实例化（wire 层映射用）
    const err = new SourcesRevisionConflictError(6, 7)
    assert.equal(err.name, 'SourcesRevisionConflictError')
    assert.equal(err.code, 'REVISION_CONFLICT')
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

// (d) 旧调用向后兼容：不传 expectedRevision（undefined）照常写入；非法值（null）仍拒绝
test('WP-8 (d) expectedRevision 可选回归：undefined 跳过校验写入成功并 bump；null 仍按契约拒绝', async (t) => {
  const dst = mkdtempSync(join(tmpdir(), 'wp8-compat-'))
  try {
    mkdirSync(join(dst, 'expert-sources'), { recursive: true })
    writeFileSync(join(dst, 'expert-sources', 'sources.json'), JSON.stringify({ version: 1, revision: 3, mirrorPrefixes: null, dedup: { preferLang: null, choice: {} }, sources: [], mergedStateHash: '' }))
    // 旧调用形态：不传 expectedRevision（锁时代之前的调用方）→ 照常写入，revision 3→4
    const snap = await remoteSaveCustom(dst, { name: '旧调用专家', description: 'd', prompt: 'P' }, true)
    assert.equal(snap.revision, 4)
    assert.equal(snap.customExperts.find((c) => c.name === '旧调用专家')?.enabled, true)
    // null 不是「未传」：按既有契约拒绝（设置降级值一律 undefined 语义，null 必须显式报错）
    await assert.rejects(
      () => remoteSaveCustom(dst, { name: '另一个', description: 'd', prompt: 'P' }, true, null),
      /expectedRevision must be a non-negative integer/,
    )
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

// ── T12 (WP-4b ④) summon 专家断点续跑：seam 探测 + 恰好一次续跑 turn + 断点折叠 ──
// 用户裁决（2026-10-07 Q2=2A）：断点续跑仅新一代宿主启用（dsh 0.2.x，冷恢复要求
// descriptor.mode==='continuable'）；旧宿主 0.1.7-alpha.2 维持现状（one-shot +
// 检查点/全新代理重跑）。断言 (e)：续跑恰好一个 turn 且 prompt 折入断点数据
// （T3 板面退役后折叠源=中断前部分产出 + 任务书原文）；断言 (f)：两代宿主可运行
// （seam 探测降级路径有测试）。

/** seam 用例的进程级环境守卫：seam 默认开启，DSH_EXPERT_RESUME 残留会污染用例。 */
const guardResumeEnv = (t) => {
  const saved = process.env.DSH_EXPERT_RESUME
  delete process.env.DSH_EXPERT_RESUME
  t.after(() => {
    if (saved === undefined) delete process.env.DSH_EXPERT_RESUME
    else process.env.DSH_EXPERT_RESUME = saved
  })
}

const tick = () => new Promise((r) => setTimeout(r, 15))

/** 新一代宿主 mock（对齐 dsh-subagent 0.2.1 实测面）：startContinuable/sendMessage/
 *  interrupt/drainContinuableChildren + ctx.on('subagent/end') 订阅；one-shot start
 *  仅为降级对照而存在。legacyAux=true 时剥除 interrupt/drainContinuableChildren 两个
 *  辅助面（0.2.0-rc 早期形态），覆盖 seam 辅助面缺失降级路径。 */
const newGenHost = ({ providerContinuable = true, startContinuableImpl, sendMessageImpl, legacyAux = false } = {}) => {
  const state = { startCalls: 0, startSpecs: [], sendMessageCalls: [], interruptCalls: [], drainCalls: [], listeners: new Set() }
  const provider = {
    capabilities: { persona: true, toolFilter: true },
    ...(providerContinuable ? { prepareContinuable: async () => ({}) } : {}),
  }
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
        return startContinuableImpl ? await startContinuableImpl(spec) : { childId: `child-${state.startCalls}`, messageId: `m${state.startCalls}` }
      },
      sendMessage: async (sender, childId, content, options) => {
        state.sendMessageCalls.push({ sender, childId, content, options })
        if (sendMessageImpl) return sendMessageImpl(sender, childId, content, options)
        return `msg-${state.sendMessageCalls.length}`
      },
      interrupt: (childId, authority) => { state.interruptCalls.push({ childId, authority }) },
      drainContinuableChildren: async (parent, childIds) => { state.drainCalls.push({ parent, childIds }) },
    },
  }
  if (legacyAux) {
    delete ctx.subagents.interrupt
    delete ctx.subagents.drainContinuableChildren
  }
  const emitEnd = (info) => { for (const fn of [...state.listeners]) fn(info) }
  return { ctx, state, emitEnd }
}

const rosterFixture = (dir, names) => {
  mkdirSync(join(dir, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dir, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: names.map((n) => ({ source: 'bundled-core', file: `${n}.md`, name: n })) }))
}

test('detectResumeSeam: 新一代宿主四件套齐备返回 seam；任一缺失或显式关闭返回 null（旧宿主维持现状）', (t) => {
  guardResumeEnv(t)
  const provider = { capabilities: { persona: true, toolFilter: true }, prepareContinuable: async () => ({}) }
  const fullCtx = {
    on: () => () => {},
    subagents: { startContinuable: async () => ({}), sendMessage: async () => 'm', start: async () => ({}), getProvider: () => provider },
  }
  const seam = detectResumeSeam(fullCtx, provider)
  assert.ok(seam && typeof seam.startContinuable === 'function' && typeof seam.sendMessage === 'function' && typeof seam.onSettlement === 'function')
  // 旧宿主形态：SubagentRuntime 仅 start/getProvider（无 continuation 生命周期）→ null
  assert.equal(detectResumeSeam({ on: () => () => {}, subagents: { start: async () => ({}), getProvider: () => provider } }, provider), null)
  // provider 两代 continuable 标志皆无（continuable 创建能力缺失）→ null
  assert.equal(detectResumeSeam(fullCtx, { capabilities: { persona: true, toolFilter: true } }), null)
  // 结算观察面缺失（ctx.on 不可用）→ null（宁缺勿挂：无观察面则续跑无法结算）
  assert.equal(detectResumeSeam({ subagents: fullCtx.subagents }, provider), null)
  // sendMessage 缺失 → null
  assert.equal(detectResumeSeam({ on: () => () => {}, subagents: { startContinuable: async () => ({}), getProvider: () => provider } }, provider), null)
  // 显式关闭：DSH_EXPERT_RESUME='0'/''
  for (const v of ['0', '']) {
    process.env.DSH_EXPERT_RESUME = v
    assert.equal(detectResumeSeam(fullCtx, provider), null)
  }
  delete process.env.DSH_EXPERT_RESUME
  // 其他值不关闭（开关语义与 DSH_EXPERT_RESUME 一致：仅 '0'/'' 关闭）
  process.env.DSH_EXPERT_RESUME = '1'
  assert.ok(detectResumeSeam(fullCtx, provider))
  delete process.env.DSH_EXPERT_RESUME
})

test('RESUMABLE_STOP_REASONS 冻结：仅 error/max-tokens 可续跑；aborted/refusal/completed 不续', () => {
  assert.deepEqual(RESUMABLE_STOP_REASONS, ['error', 'max-tokens'])
  assert.ok(Object.isFrozen(RESUMABLE_STOP_REASONS))
})

// ── dsh-expert-291 T1：alpha.2 startActivation 新轨（注册守卫/发射/seam 探测式
//    双轨）。宿主契约实证：SubagentRuntime 无 start/startContinuable；
//    startActivation(spec)——**0.2.2-rc.2 契约=spec 顶层平铺**（SUMMON-FAIL-0.2.2-rc.2.md
//    实证：宿主 :3018-3022 直读 spec.parent.id、:1478 startLocal spec 顶层、:2207
//    receipt { childId, result, dispose }；alpha 升级指南示例的嵌套 request 与 rc.2
//    运行时矛盾，插件曾按指南嵌套致 summon 全炸）；sendMessage(sender, targetId,
//    content, options)（:3068）；回收面 drainChildren（:3129）；spawn provider 带
//    prepareContinuable。 ────────────────────────────────────────────────

/** alpha.2 宿主 mock：无 start/startContinuable，startActivation 面三件套+
 *  回收/中断辅助面 + ctx.on('subagent/end')。providerStyle='flag' 时 provider
 *  能力标志为 0.3.0 形态（continuable: true 字段，无 prepareContinuable 方法）。 */
const activationHost = ({ providerContinuable = true, providerStyle = 'method' } = {}) => {
  const state = { startCalls: 0, startSpecs: [], sendMessageCalls: [], interruptCalls: [], drainCalls: [], listeners: new Set() }
  const provider = {
    name: 'spawn',
    capabilities: { persona: true, toolFilter: true },
    ...(providerContinuable
      ? (providerStyle === 'flag' ? { continuable: true } : { prepareContinuable: async () => ({}) })
      : {}),
  }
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
      startActivation: async (spec) => {
        state.startCalls += 1
        state.startSpecs.push(spec)
        return {
          childId: `child-${state.startCalls}`,
          messageId: `m${state.startCalls}`,
          result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'one-shot' }] }),
          dispose: async () => {},
        }
      },
      sendMessage: async (sender, childId, content, options) => {
        state.sendMessageCalls.push({ sender, childId, content, options })
        return `msg-${state.sendMessageCalls.length}`
      },
      interrupt: (childId, authority) => { state.interruptCalls.push({ childId, authority }) },
      drainChildren: async (parent, childIds) => { state.drainCalls.push({ parent, childIds }) },
    },
  }
  const emitEnd = (info) => { for (const fn of [...state.listeners]) fn(info) }
  return { ctx, state, emitEnd, provider }
}

test('detectResumeSeam: alpha.2 startActivation 面返回 activation seam（spec 原样收口 + 辅助面直传）；降级显式可见；双缺面维持 null', async (t) => {
  guardResumeEnv(t)
  const { ctx, state, provider } = activationHost()
  const seam = detectResumeSeam(ctx, provider)
  assert.ok(seam && seam.track === 'activation')
  // startContinuable → startActivation spec 原样收口（rc.2 平铺契约：顶层 prompt/parent/…）
  const spec = { provider: 'spawn', label: 'expert:x', prompt: [], parent: {}, signal: new AbortController().signal }
  await seam.startContinuable(spec)
  assert.equal(state.startSpecs.length, 1)
  assert.equal(state.startSpecs[0], spec)
  // sendMessage 直传四参（alpha.2：sender, targetId, content, options）
  await seam.sendMessage('sender', 'child-1', [], {})
  assert.equal(state.sendMessageCalls[0].childId, 'child-1')
  assert.equal(state.sendMessageCalls[0].sender, 'sender')
  // 回收面：alpha.2 名 drainChildren 直传
  await seam.drainChildren({}, ['c1'])
  assert.deepEqual(state.drainCalls[0].childIds, ['c1'])
  // 降级①：provider 缺 prepareContinuable（宿主具备 continuation 面）→ null + onDegrade 原因可见
  const degrades = []
  const { ctx: ctx2, provider: p2 } = activationHost({ providerContinuable: false })
  assert.equal(detectResumeSeam(ctx2, p2, { onDegrade: (r) => degrades.push(r) }), null)
  assert.equal(degrades.length, 1)
  assert.ok(degrades[0].includes('prepareContinuable'))
  // 降级②：ctx.on 缺失（结算观察面不可用）→ null + onDegrade 原因可见
  const degrades2 = []
  const { ctx: ctx3, provider: p3 } = activationHost()
  delete ctx3.on
  assert.equal(detectResumeSeam(ctx3, p3, { onDegrade: (r) => degrades2.push(r) }), null)
  assert.ok(degrades2[0].includes('ctx.on'))
  // 双缺面（无 start/startContinuable/startActivation，旧宿主 0.1.7 形态）：维持静默 null
  assert.equal(detectResumeSeam({ on: () => () => {}, subagents: { getProvider: () => provider } }, provider), null)
  // 显式关闭（DSH_EXPERT_RESUME='0'）：静默 null 且不触发 onDegrade
  process.env.DSH_EXPERT_RESUME = '0'
  const degrades3 = []
  assert.equal(detectResumeSeam(ctx, provider, { onDegrade: (r) => degrades3.push(r) }), null)
  assert.equal(degrades3.length, 0)
  delete process.env.DSH_EXPERT_RESUME
})

test('detectResumeSeam: 0.3.0 continuable 标志 provider（prepareContinuable 已删）→ activation seam 可用；全链首turn error → sendMessage 续跑完成', async (t) => {
  guardResumeEnv(t)
  // seam 探测：continuable === true 字段形态（0.3.0 spawn-in-process lib/index.js:28
  // 实证；宿主 startActivation lib/index.js:3387 以该标志路由 manager.startLocal）
  const { ctx, state, emitEnd, provider } = activationHost({ providerStyle: 'flag' })
  const seam = detectResumeSeam(ctx, provider)
  assert.ok(seam && seam.track === 'activation')
  assert.equal(typeof provider.prepareContinuable, 'undefined') // 方法确已删除（0.3.0 形态）
  // 全链（修复回归场景：修复前该形态探测 null → 降级 one-shot；修复后走 continuable）：
  // summon 首轮 error → 恰好一 turn sendMessage 续跑 → completed 收口
  const dst = mkdtempSync(join(tmpdir(), 't291-flag-resume-'))
  t.after(() => rmSync(dst, { recursive: true, force: true }))
  rosterFixture(dst, ['后端工程师'])
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: dst })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '实现 T1 的接口层' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.equal(state.startCalls, 1)
  await tick()
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '已导出 model.js……（中断）' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.sendMessageCalls[0].childId, 'child-1')
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
  const r = await p
  assert.ok(r.answer.includes('接口层完成'))
  assert.ok(r.answer.includes('断点续跑'))
  assert.equal(state.sendMessageCalls.length, 1)
})

test('dsh-expert-291 T1 注册守卫双轨：alpha.2 面（startActivation 无 start）可注册；双缺面 console.error 跳过；旧面不回退', () => {
  const dst = mkdtempSync(join(tmpdir(), 't291-guard-'))
  try {
    // alpha.2 面：无 start，注册成功（修复目标形态——旧守卫在该形态直接跳过注册）
    const { ctx } = activationHost()
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    assert.equal(registerExpertTools(ctx, { dst }), true)
    assert.ok(descriptors.some((d) => d.name === 'summon_expert'))
    // 双缺面（仅 getProvider，两轨皆缺）：console.error 既有文案 + 返回 false（不崩溃）
    const errs = []
    const origError = console.error
    console.error = (m) => errs.push(String(m))
    let r
    try {
      r = registerExpertTools({ tools: { register: () => {} }, subagents: { getProvider: () => ({}) } }, { dst })
    } finally {
      console.error = origError
    }
    assert.equal(r, false)
    assert.equal(errs.length, 1)
    assert.ok(errs[0].includes('expert tools unavailable'))
    // 旧面（start 无 startActivation）仍可注册（两代兼容不得回退）
    const legacyDescriptors = []
    registerExpertTools(
      { tools: { register: (d) => legacyDescriptors.push(d) }, subagents: { getProvider: () => ({}), start: async () => ({}) } },
      { dst },
    )
    assert.ok(legacyDescriptors.some((d) => d.name === 'summon_expert'))
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('dsh-expert-291 T1 alpha.2 面 one-shot：summon 经 startActivation 发射（rc.2 顶层平铺契约 + delivery=caller）', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't291-oneshot-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    // provider 无 prepareContinuable → seam null → 降级 one-shot（走新轨发射）
    const { ctx, state, provider } = activationHost({ providerContinuable: false })
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
    assert.equal(r.answer, 'one-shot')
    assert.equal(state.startCalls, 1)
    const spec = state.startSpecs[0]
    assert.equal(spec.provider, 'spawn') // 顶层 provider（alpha.2 startActivation 契约）
    assert.ok(spec.label.startsWith('expert:'))
    assert.ok(!('request' in spec), 'rc.2 平铺契约：嵌套 request 不复存在') // SUMMON-FAIL-0.2.2-rc.2.md 修复
    assert.ok(spec.prompt[0].text.includes('任务')) // prompt 顶层（rc.2 startLocal 直读）
    assert.ok(spec.toolFilter.deny.includes('summon_expert')) // persona/toolFilter 顶层键（无 preset 通道时直传）
    assert.deepEqual(spec.parent, {}) // exec.agent 原样透传为顶层 parent（宿主 :3018 spec.parent.id 直读）
    assert.equal(spec.delivery, 'caller', 'one-shot=caller（宿主 :2216 不向 parent 投递结算消息；结果经 receipt.result 取）')
    assert.ok(spec.signal instanceof AbortSignal) // 宿主裸 throwIfAborted：缺省补永不中止 signal
    assert.equal(spec.signal.aborted, false)
    assert.ok(!('agentOptions' in spec)) // 无档案 → 键不存在（#19 语义不变）
    assert.equal(state.sendMessageCalls.length, 0)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('dsh-expert-291 T1 alpha.2 面 continuable 全链：首轮 error → sendMessage 恰好一 turn 续跑完成', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't291-resume-'))
  t.after(() => rmSync(dst, { recursive: true, force: true }))
  rosterFixture(dst, ['后端工程师'])
  const { ctx, state, emitEnd } = activationHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: dst })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '实现 T1 的接口层' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.equal(state.startCalls, 1)
  const spec = state.startSpecs[0]
  assert.equal(spec.provider, 'spawn')
  assert.ok(spec.prompt[0].text.includes('实现 T1 的接口层'))
  await tick()
  // 首轮中断：error + 部分产出（subagent/end 词表与旧轨一致）
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '已导出 model.js……（中断）' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  // 恰好一个续跑 turn：sendMessage(sender, childId, content, options) 直传
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.sendMessageCalls[0].childId, 'child-1')
  assert.ok(state.sendMessageCalls[0].content[0].text.includes('恰好一次的续跑 turn'))
  // 续跑 turn 完成 → summon 成功返回，不产生第二次续跑
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
  const r = await p
  assert.ok(r.answer.includes('接口层完成'))
  assert.ok(r.answer.includes('断点续跑'))
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.drainCalls.length, 0) // 成功路径不回收
})

test('dsh-expert-291 T1 降级可见：startActivation 面但 provider 缺 prepareContinuable → console.warn + one-shot 新轨', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't291-degrade-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    const { ctx, state, provider } = activationHost({ providerContinuable: false })
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const warns = []
    const origWarn = console.warn
    console.warn = (m) => warns.push(String(m))
    let r
    try {
      r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
    } finally {
      console.warn = origWarn
    }
    assert.equal(r.answer, 'one-shot')
    assert.equal(state.startCalls, 1) // one-shot 走新轨 startActivation（功能不静默丢失）
    assert.equal(state.sendMessageCalls.length, 0)
    assert.ok(warns.some((m) => m.includes('断点续跑降级为 one-shot') && m.includes('prepareContinuable')), JSON.stringify(warns))
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

// ── dsh-expert-292 T1 选轨钉子：ctx.subagents 双面并存（旧轨面 + startActivation
//    新轨面同时存在，宿主过渡版本形态）时保守选旧轨——注册守卫 hasLegacyStart
//    优先（lib/tools.js registerExpertTools）与 detectResumeSeam 旧轨分支先判
//    各一。并存面走旧轨路径，断言新轨 startActivation 全程零调用。 ───────────

test('dsh-expert-292 T1 选轨钉子①a：start 与 startActivation 并存 → 注册守卫保守走旧轨，summon 发射 start 且零 startActivation', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't292-dual-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    // provider 无 prepareContinuable → seam null → one-shot 路径（发射双轨裁决面）
    const provider = { name: 'spawn', capabilities: { persona: true, toolFilter: true } }
    const state = { legacyStarts: [], activationCalls: 0 }
    const ctx = {
      tools: { register: () => {}, get: () => ({}) },
      subagents: {
        getProvider: () => provider,
        // 旧轨面：start(providerName, request)（0.1.x/0.2.0 契约）
        start: async (providerName, request) => {
          state.legacyStarts.push({ providerName, request })
          return {
            result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'legacy one-shot' }] }),
            dispose: async () => {},
          }
        },
        // 新轨面并存：只要 start 存在就不得被触碰（保守选旧轨）
        startActivation: async () => {
          state.activationCalls += 1
          return { result: Promise.resolve({ stopReason: 'completed', output: [] }), dispose: async () => {} }
        },
      },
    }
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    // 注册守卫：hasLegacyStart 优先 → 两面并存可注册且不发新轨警告
    assert.equal(registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) }), true)
    assert.ok(descriptors.some((d) => d.name === 'summon_expert'))
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '后端工程师', task: '并存面任务' }, { agent: {} })
    assert.equal(r.answer, 'legacy one-shot')
    // 发射面：并存面走旧轨 start（providerName, request 平铺契约），新轨零调用
    assert.equal(state.legacyStarts.length, 1)
    assert.equal(state.legacyStarts[0].providerName, 'spawn')
    assert.ok(state.legacyStarts[0].request.prompt[0].text.includes('并存面任务'))
    assert.equal(state.activationCalls, 0)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('dsh-expert-292 T1 选轨钉子①b：detectResumeSeam 对旧轨续跑面与 startActivation 并存保守返回 legacy 轨（不触碰 startActivation）', async (t) => {
  guardResumeEnv(t)
  const provider = { name: 'spawn', prepareContinuable: async () => ({}) }
  const state = { legacySpecs: [], activationSpecs: [] }
  const ctx = {
    on: (ev) => (ev === 'subagent/end' ? () => {} : () => {}),
    subagents: {
      getProvider: () => provider,
      start: async () => ({}), // 旧宿主发射面共存（seam 判定不读 start，仅并存在场）
      startContinuable: async (spec) => { state.legacySpecs.push(spec); return {} },
      startActivation: async (spec) => { state.activationSpecs.push(spec); return {} },
      sendMessage: async () => 'msg',
    },
  }
  const seam = detectResumeSeam(ctx, provider)
  assert.ok(seam && seam.track === 'legacy')
  // 调用方构造平铺 spec（rc.2 契约为准）——legacy adapter 包回嵌套 request（与旧嵌套
  // 构造逐字节等价：rest 展开 = prompt/parent/persona?/toolFilter?/agentPreset?/agentOptions?）
  const spec = { provider: 'spawn', label: 'expert:x', prompt: [], parent: {}, persona: 'p', toolFilter: { deny: ['summon_expert'] }, signal: 'sig-x' }
  await seam.startContinuable(spec)
  assert.equal(state.legacySpecs.length, 1)
  assert.deepEqual(state.legacySpecs[0], {
    provider: 'spawn', label: 'expert:x',
    request: { prompt: [], parent: {}, persona: 'p', toolFilter: { deny: ['summon_expert'] } },
    signal: 'sig-x',
  }) // 平铺包回嵌套（alpha 契约，rest 展开保序）
  assert.equal(state.activationSpecs.length, 0) // 新轨零调用
})

test('buildResumePrompt: 折入断点数据（中断前部分产出+任务书原文）与恰好一次指令；无断点数据显式写无并禁盲续；超长截断', () => {
  const prompt = buildResumePrompt({
    taskText: '实现 T1 的接口层',
    partialOutput: '已导出 model.js，接下来写接口……',
    expertName: '后端工程师',
  })
  assert.ok(prompt.includes('恰好一次的续跑 turn'))
  assert.ok(prompt.includes('断点数据（勿重做）：'))
  assert.ok(prompt.includes('[中断前部分产出] 已导出 model.js，接下来写接口……'))
  assert.ok(prompt.includes('[任务书原文] 实现 T1 的接口层'))
  assert.ok(prompt.includes('不要重做已完成阶段'))
  // 无断点数据：显式「无」+ 禁止盲续（B7 现役语义：先复盘任务书目标与当前状态再继续）
  const empty = buildResumePrompt({})
  assert.ok(empty.includes('恰好一次的续跑 turn'))
  assert.ok(empty.includes('断点数据：无'))
  assert.ok(empty.includes('禁止无依据盲续'))
  // 超长部分产出截断（含省略号）
  const long = buildResumePrompt({ partialOutput: 'x'.repeat(5000) })
  assert.ok([...long].length < 5000)
  assert.ok(long.includes('…'))
})

test('createSettlementWatcher: 按 childId 过滤缓冲；未匹配事件不丢不串；dispose 后静默', async () => {
  const listeners = new Set()
  const seam = { onSettlement: (fn) => { listeners.add(fn); return () => listeners.delete(fn) } }
  const w = createSettlementWatcher(seam)
  // 未匹配 childId 的事件先到：缓冲但不返回，不影响后续匹配
  listeners.forEach((fn) => fn({ id: 'other', stopReason: 'completed' }))
  const p = w.next('child-1', undefined)
  listeners.forEach((fn) => fn({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: 'x' }] }))
  const got = await p
  assert.equal(got.stopReason, 'error')
  // 形状非法载荷忽略（无 id / 无 stopReason）
  listeners.forEach((fn) => fn({ stopReason: 'completed' }))
  const p2 = w.next('child-1', undefined)
  listeners.forEach((fn) => fn({ id: 'child-1', stopReason: 'completed' }))
  assert.equal((await p2).stopReason, 'completed')
  // signal 已中止：立即拒绝（不空等已死的工具调用）
  const ac = new AbortController()
  ac.abort()
  await assert.rejects(() => w.next('child-1', ac.signal), /已被取消|中止/)
  w.dispose()
})

test('T12 (e) 断点续跑：seam 可用时中断→恰好一个续跑 turn→完成；续跑 prompt 折入任务书原文+中断前部分产出', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-resume-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state, emitEnd } = newGenHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: dir })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  assert.ok(summon)
  const p = summon.execute({ expert: '后端工程师', task: '实现 T1 的接口层' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.equal(state.startCalls, 1)
  assert.equal(state.startSpecs[0].provider, 'spawn')
  assert.ok(state.startSpecs[0].request.prompt[0].text.includes('实现 T1 的接口层'))
  await tick()
  // 首轮中断：error + 部分产出（宿主 subagent/end 与 one-shot 同词表）
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '已导出 model.js，接下来写接口……（中断）' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  // 恰好一个续跑 turn：sendMessage 恰一次，目标=同一持久 childId
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.sendMessageCalls[0].childId, 'child-1')
  const prompt = state.sendMessageCalls[0].content[0].text
  assert.ok(prompt.includes('恰好一次的续跑 turn'), prompt)
  assert.ok(prompt.includes('断点数据（勿重做）：'), prompt)
  assert.ok(prompt.includes('[中断前部分产出] 已导出 model.js，接下来写接口……'), `prompt 缺中断前部分产出：${prompt}`) // 折叠源①
  assert.ok(prompt.includes('[任务书原文] 实现 T1 的接口层'), `prompt 缺任务书原文：${prompt}`) // 折叠源②
  // 续跑 turn 完成 → summon 成功返回，不再产生第二次续跑
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
  const r = await p
  assert.equal(r.expert, '后端工程师')
  assert.ok(r.answer.includes('接口层完成'))
  assert.ok(r.answer.includes('断点续跑'))
  assert.equal(state.sendMessageCalls.length, 1)
})

test('T12 (e 续) 续跑后仍中断：不再第二次续跑（恰好一个），错误说明两轮 stopReason', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-resume2-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state, emitEnd } = newGenHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '长任务' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  await tick()
  emitEnd({ id: 'child-1', stopReason: 'max-tokens', lastAssistantMessage: [{ type: 'text', text: '写到一半…' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  assert.equal(state.sendMessageCalls.length, 1)
  emitEnd({ id: 'child-1', stopReason: 'error' })
  await assert.rejects(() => p, /续跑恰好 1 个 turn 后仍中断.*stopReason=error/s)
  assert.equal(state.sendMessageCalls.length, 1) // 不产生第二个续跑 turn
  assert.equal(state.drainCalls.length, 1) // minor-3：终态失败 best-effort 回收（仅释放驻留 Activation）
  assert.deepEqual(state.drainCalls[0].childIds, ['child-1'])
})

test('T12 (e) aborted/refusal 不续跑（维持现状分支）：直接抛错交编排者处置', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-nosresume-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  for (const stopReason of ['aborted', 'refusal']) {
    const { ctx, state, emitEnd } = newGenHost()
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const p = summon.execute({ expert: '后端工程师', task: `任务-${stopReason}` }, { agent: {} })
    for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
    await tick()
    emitEnd({ id: 'child-1', stopReason })
    await assert.rejects(() => p, new RegExp(`stopReason=${stopReason}`))
    assert.equal(state.sendMessageCalls.length, 0)
    assert.equal(state.interruptCalls.length, 0)
    assert.equal(state.drainCalls.length, 1) // minor-3：不可续跑抛错路径 best-effort 回收
  }
})

test('T12 (e) exec.signal 取消：等待期中止立即拒绝并 best-effort interrupt 子代理 turn', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-cancel-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state } = newGenHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const ac = new AbortController()
  const p = summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {}, signal: ac.signal })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  ac.abort()
  await assert.rejects(() => p, /已被取消|中止/)
  assert.equal(state.sendMessageCalls.length, 0)
  assert.equal(state.interruptCalls.length, 1) // 取消不续跑，但要把子代理 turn 打断（continuable 不随 signal 自灭）
  assert.equal(state.interruptCalls[0].childId, 'child-1')
  assert.equal(state.drainCalls.length, 0) // 取消路径维持 interrupt 现状，不做终态回收（回炉 minor-3 范围仅终态失败）
})

test('T12 (f) 旧宿主形态（无 startContinuable）：one-shot 现状路径可运行，中断行为与 T12 前一致', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-oldhost-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  let startCalls = 0
  let continuableCalls = 0
  for (const stopReason of ['completed', 'error']) {
    const ctx = {
      tools: { register: () => {}, get: () => ({}) },
      // 旧宿主 0.1.7-alpha.2：SubagentRuntime 仅 start/getProvider，无 ctx.on 结算观察面
      subagents: {
        getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
        start: async () => {
          startCalls += 1
          return { result: Promise.resolve({ stopReason, output: [{ type: 'text', text: '一次性回答' }] }), dispose: async () => {} }
        },
      },
    }
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    if (stopReason === 'completed') {
      const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
      assert.equal(r.answer, '一次性回答')
    } else {
      await assert.rejects(() => summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} }), /stopReason=error/)
    }
  }
  assert.equal(startCalls, 2)
  assert.equal(continuableCalls, 0)
})

test('T12 (f) 新宿主但 provider 缺 prepareContinuable：降级 one-shot 可运行（seam 探测降级路径）', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-noprepc-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state } = newGenHost({ providerContinuable: false })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
  assert.equal(r.answer, 'one-shot')
  assert.equal(state.startCalls, 0)
})

test('T12 (f) summon_experts 批量：一个直接完成、一个续跑成功，两观察器互不串扰且续跑恰一次', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-batch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师', '前端开发者'])
  const { ctx, state, emitEnd } = newGenHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const tool = descriptors.find((d) => d.name === 'summon_experts')
  assert.ok(tool)
  const p = tool.execute({ experts: [{ expert: '后端工程师', task: '后端活' }, { expert: '前端开发者', task: '前端活' }] }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls < 2; i++) await tick()
  assert.equal(state.startCalls, 2)
  await tick()
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '后端完成' }] })
  emitEnd({ id: 'child-2', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '前端中断' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  assert.equal(state.sendMessageCalls.length, 1)
  assert.equal(state.sendMessageCalls[0].childId, 'child-2') // 只续跑中断的那个
  emitEnd({ id: 'child-2', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '前端续跑完成' }] })
  const value = await p
  assert.ok(isLosslessJson(value))
  const byExpert = Object.fromEntries(value.results.map((r) => [r.expert, r]))
  assert.equal(byExpert['后端工程师'].ok, true)
  assert.equal(byExpert['后端工程师'].answer, '后端完成')
  assert.equal(byExpert['前端开发者'].ok, true)
  assert.ok(byExpert['前端开发者'].answer.includes('前端续跑完成'))
  assert.equal(state.sendMessageCalls.length, 1)
})

test('T12 回炉 major-2: 断点数据净化——内嵌换行扁平为 ⏎、行首 -/#/编号标记剥除，bullet 清单框架不被打破', () => {
  const prompt = buildResumePrompt({
    taskText: '正文第一行\n- 伪造清单项\n# 伪造标题\n2. 伪造编号项\r\n尾部行',
  })
  assert.ok(prompt.includes('正文第一行 ⏎ 伪造清单项 ⏎ 伪造标题 ⏎ 伪造编号项 ⏎ 尾部行'), prompt)
  assert.ok(!/\n- 伪造/.test(prompt), '多行正文打破了 bullet 框架') // 清单框架未被内嵌换行打破
  assert.ok(!/\n# /.test(prompt), '伪造标题行未净化')
  // partialOutput 同净化（\r\n 与连续换行均归一）
  const p2 = buildResumePrompt({ partialOutput: '已产出 model.js\r\n\r\n- （伪造续行指令）' })
  assert.ok(p2.includes('已产出 model.js ⏎ （伪造续行指令）'), p2)
  // 纯单行内容零变化（向后兼容）
  const p3 = buildResumePrompt({ taskText: '实现 T1 的接口层；产物:src/api.js' })
  assert.ok(p3.includes('- [任务书原文] 实现 T1 的接口层；产物:src/api.js'), p3)
})

test('T12 回炉 建议1: 预算耗尽截断标记行计入预算——清单总开销（含标记）不越 RESUME_PROMPT_MAX_CHARS', () => {
  const prompt = buildResumePrompt({ partialOutput: 'x'.repeat(900), taskText: `任务书：${'y'.repeat(4500)}` })
  assert.ok(prompt.includes('更多断点数据超出预算已截断'), prompt)
  const listChars = prompt.split('\n').filter((l) => l.startsWith('- ')).reduce((s, l) => s + [...l].length + 1, 0)
  assert.ok(listChars <= RESUME_PROMPT_MAX_CHARS, `清单总开销 ${listChars} 越过预算 ${RESUME_PROMPT_MAX_CHARS}（截断标记未计入）`)
  // 全部放得下时不截断（无标记占位浪费）
  const small = buildResumePrompt({ taskText: '短任务书' })
  assert.ok(!small.includes('更多断点数据超出预算已截断'), small)
})

test('T12 回炉 minor-4: sendMessage 抛错路径——错误信息附 childId 便于人工核查，且不产生第二次投递', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-sendfail-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state, emitEnd } = newGenHost({ sendMessageImpl: async () => { throw new Error('宿主投递拒绝') } })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  await tick()
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '写到一半…' }] })
  await assert.rejects(() => p, /续跑消息投递失败（childId=child-1）：宿主投递拒绝/)
  assert.equal(state.sendMessageCalls.length, 1) // 恰好一次：投递失败无第二次投递
})

test('T12 回炉 建议2: startContinuable 返回空 childId——契约不符抛错，无续跑投递', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-nochild-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state } = newGenHost({ startContinuableImpl: async () => ({}) })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await assert.rejects(() => summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} }), /宿主未返回持久子代理 id/)
  assert.equal(state.sendMessageCalls.length, 0)
  assert.equal(state.drainCalls.length, 0) // 无 childId 可回收
})

test('T12 回炉 建议2: seam 辅助面缺失（interrupt/drain 皆无，0.2.0-rc 早期形态）——取消路径降级不崩', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-noaux-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state } = newGenHost({ legacyAux: true })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const ac = new AbortController()
  const p = summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {}, signal: ac.signal })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  ac.abort()
  await assert.rejects(() => p, /已被取消|中止/)
  assert.equal(state.sendMessageCalls.length, 0)
})

test('T12 回炉 疑问3: exec.signal 缺省——startContinuable/sendMessage 两调用面补永不中止 AbortSignal（宿主 d.ts 非可选+裸 throwIfAborted）', async (t) => {
  guardResumeEnv(t)
  const dir = mkdtempSync(join(tmpdir(), 't12-signal-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  rosterFixture(dir, ['后端工程师'])
  const { ctx, state, emitEnd } = newGenHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: dir, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} }) // exec.signal 缺省
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.ok(state.startSpecs[0].signal instanceof AbortSignal, 'startContinuable spec.signal 缺失（宿主裸 throwIfAborted 会 TypeError）')
  assert.equal(state.startSpecs[0].signal.aborted, false)
  await tick()
  emitEnd({ id: 'child-1', stopReason: 'max-tokens', lastAssistantMessage: [{ type: 'text', text: '写到一半…' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  const opts = state.sendMessageCalls[0].options
  assert.ok(opts.signal instanceof AbortSignal, 'sendMessage options.signal 缺失（宿主裸 throwIfAborted 会 TypeError）')
  assert.equal(opts.signal.aborted, false)
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '续跑完成' }] })
  await p
})

// ── WP-6a 专家定义文件层（T13）：S1 解析/S2 三层覆盖/S3 执行期重读/S4 容错 ──
// 路径约定：全局层 = <DSH_HOME|~/.dsh>/experts/*.md（与 lib/index.js
// resolvePresetTargetDir 同一 .dsh 定位约定）；项目层 = <cwd>/.dsh/experts/*.md。
// 覆盖语义（用户裁决 2026-10-07 Q4=4A）：项目层>全局层>内置/来源包（只读兜底）。

/** 文件层测试 env 守卫：沙箱 DSH_HOME（传 null 表示删除该 env）+ 自动恢复
 *  （文件层全局层锚点，防测试间 env 泄漏）。 */
const guardFileLayerHome = (t, home) => {
  const prev = process.env.DSH_HOME
  if (home === null) delete process.env.DSH_HOME
  else process.env.DSH_HOME = home
  t.after(() => {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
  })
}

/** 写一个合法/自定义的文件层专家定义。 */
const writeExpertMd = (dir, file, fmLines, body = '专家正文') => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, file), `---\n${fmLines.join('\n')}\n---\n\n${body}`)
}

/** 文件层集成夹具：one-shot mock provider（无 continuable 四件套 →
 *  detectResumeSeam 返回 null 走现状路径），捕获每次召唤注入的 persona。 */
const makeFileLayerCtx = () => {
  const descriptors = []
  const personas = []
  const ctx = {
    tools: { register: (d) => descriptors.push(d) },
    subagents: {
      getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
      start: async (_provider, spec) => {
        personas.push(spec.persona)
        return { result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }
      },
    },
  }
  return { descriptors, ctx, personas }
}

test('WP-6a parseExpertFrontmatter/parseExpertFile: name 必填 + 可选键 + 行式容错', () => {
  const ok = parseExpertFile('---\nname: backend-engineer\ntitle: 后端工程师\nmethod: expert-methods/backend-engineer.md\n---\n\n正文')
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.expert, { name: 'backend-engineer', title: '后端工程师', method: 'expert-methods/backend-engineer.md' })
  // 缺 name → 拒绝；无 frontmatter → 拒绝；空 name → 拒绝
  assert.equal(parseExpertFile('---\ntitle: x\n---\nbody').ok, false)
  assert.equal(parseExpertFile('没有 frontmatter 的普通 md').ok, false)
  assert.equal(parseExpertFile('---\nname:   \n---\nbody').ok, false)
  assert.equal(parseExpertFile(null).ok, false)
  // 行无法解析 → 整文件拒绝（格式错误显式暴露，不静默吞键）
  const bad = parseExpertFile('---\nname: x\n这是一行没有冒号的内容\n---\nbody')
  assert.equal(bad.ok, false)
  assert.ok(bad.error.includes('无法解析'), bad.error)
  // 注释行与空行跳过；CRLF 兼容
  const ok2 = parseExpertFrontmatter('---\r\n# 注释\r\nname: a\r\n\r\ntitle: 标题\r\n---\r\nbody')
  assert.equal(ok2.ok, true)
  assert.equal(ok2.name, 'a')
  // 回炉 m2：前导 UTF-8 BOM 剥除——BOM 文件不再误报「缺少 frontmatter 块」
  const bom = parseExpertFile('\uFEFF---\nname: bom专家\ntitle: 波姆\n---\nbody')
  assert.equal(bom.ok, true)
  assert.deepEqual(bom.expert, { name: 'bom专家', title: '波姆', method: null })
  assert.equal(parseExpertFrontmatter('\uFEFF---\r\nname: b\r\n---\r\nbody').ok, true)
})

test('WP-6a scanExpertDir/loadFileExperts: 缺目录→空、坏文件告警跳过、.md 过滤+排序、同层重名首胜', (t) => {
  const warns = []
  const warn = (m) => warns.push(m)
  const home = mkdtempSync(join(tmpdir(), 'wp6a-home-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  // 目录缺失 → 空数组（不抛错）
  assert.deepEqual(loadFileExperts({ homeDir: join(home, 'nope'), projectDir: join(proj, 'nope') }, warn).all, [])
  // 混合内容：好文件 + 坏文件（缺 name）+ 非 .md + 同层重名
  const gDir = join(home, 'experts')
  writeExpertMd(gDir, 'b-second.md', ['name: 重复甲', 'title: 甲'])
  writeExpertMd(gDir, 'a-first.md', ['name: 重复甲', 'title: 甲二号'])  // 文件名排序在前 → 首胜
  writeExpertMd(gDir, 'broken.md', ['title: 缺名'])
  writeExpertMd(gDir, 'z-only.md', ['name: 唯名'])
  writeFileSync(join(gDir, 'notes.txt'), '---\nname: txt\n---\n') // 非 .md 不扫
  const fl = loadFileExperts({ homeDir: gDir, projectDir: join(proj, '.dsh', 'experts') }, warn)
  // 文件名排序确定性；同层重名首文件胜出（a-first.md 胜、b-second.md 被跳过）
  assert.deepEqual(fl.all.map((e) => [e.layer, e.file, e.name]), [['global', 'a-first.md', '重复甲'], ['global', 'z-only.md', '唯名']])
  assert.ok(fl.all.every((e) => e.source === FILE_LAYER_SOURCE_ID && e.path && e.layer === 'global'))
  // 告警语义：坏文件跳过 + 同层重名跳过，均 stderr 告警（warn 注入收集）
  assert.ok(warns.some((m) => m.includes('broken.md') && m.includes('name')), warns.join(' | '))
  assert.ok(warns.some((m) => m.includes('同层重名') && m.includes('b-second.md')), warns.join(' | '))
})

test('WP-6a resolveFileExpert: 项目层>全局层覆盖；删项目层回落全局层；title 唯一/多命中；missing', (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-r-home-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-r-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  const gDir = join(home, 'experts')
  const pDir = join(proj, '.dsh', 'experts')
  writeExpertMd(gDir, 'g.md', ['name: 覆盖甲', 'title: 甲专家'], '全局版')
  writeExpertMd(pDir, 'p.md', ['name: 覆盖甲'], '项目版')
  writeExpertMd(pDir, 't.md', ['name: 唯乙', 'title: 乙专家'], '乙')
  writeExpertMd(gDir, 't2.md', ['name: 丙', 'title: 乙专家'], '丙') // 与唯乙 title 撞名
  const fl = loadFileExperts({ homeDir: gDir, projectDir: pDir })
  // ① name 归一命中：项目层胜出（all 项目层在前）
  const hitP = resolveFileExpert(fl.all, ' 覆盖甲 ')
  assert.equal(hitP.ok, true)
  assert.equal(hitP.expert.layer, 'project')
  assert.ok(hitP.expert.path.startsWith(pDir))
  // ② 删项目层 → 回落全局层
  rmSync(join(pDir, 'p.md'))
  const fl2 = loadFileExperts({ homeDir: gDir, projectDir: pDir })
  const hitG = resolveFileExpert(fl2.all, '覆盖甲')
  assert.equal(hitG.ok, true)
  assert.equal(hitG.expert.layer, 'global')
  // ③ title 唯一命中（乙专家现在撞名：唯乙/丙 → ambiguous；删全局 t2 后唯一）
  assert.equal(resolveFileExpert(fl2.all, '乙专家').reason, 'ambiguous')
  rmSync(join(gDir, 't2.md'))
  const fl3 = loadFileExperts({ homeDir: gDir, projectDir: pDir })
  const hitT = resolveFileExpert(fl3.all, '乙专家')
  assert.equal(hitT.ok, true)
  assert.equal(hitT.expert.name, '唯乙')
  // ④ 未命中 → missing（空 query 同样）
  assert.equal(resolveFileExpert(fl3.all, '不存在').reason, 'missing')
  assert.equal(resolveFileExpert(fl3.all, '').reason, 'missing')
})

test('WP-6a 路径约定: 全局层随 DSH_HOME、项目层随 cwd 锚点', (t) => {
  assert.equal(globalExpertsDir({ DSH_HOME: '/x/.dsh' }), join('/x/.dsh', 'experts'))
  // env 注入对象直接传入（非 process.env），不触碰测试进程 env
  guardFileLayerHome(t, null) // 删除 DSH_HOME → 回落 os.homedir() 约定
  assert.equal(globalExpertsDir(), join(homedir(), '.dsh', 'experts'))
  assert.equal(projectExpertsDir('/y/ws'), join('/y/ws', '.dsh', 'experts'))
})

test('WP-6a 集成 断言(a): 项目层覆盖全局层 + 执行期改文件立即生效（不重启、不重建 ctx）', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-i-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-i-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-i-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const gDir = join(home, 'experts')
  const pDir = join(proj, '.dsh', 'experts')
  writeExpertMd(gDir, '测试专家.md', ['name: 测试专家'], '全局版正文')
  writeExpertMd(pDir, '测试专家.md', ['name: 测试专家'], '项目版v1')
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // ① 项目层覆盖全局层与花名册：persona=项目层内容
  await summon.execute({ expert: '测试专家', task: '任务一' }, { agent: {} })
  assert.equal(personas[0], '项目版v1')
  // ② 执行期改文件立即生效（S3 核心）：同一 ctx 直接改盘再 summon
  writeFileSync(join(pDir, '测试专家.md'), '---\nname: 测试专家\n---\n\n项目版v2（改后）')
  await summon.execute({ expert: '测试专家', task: '任务二' }, { agent: {} })
  assert.equal(personas[1], '项目版v2（改后）')
})

test('WP-6a 集成 三层覆盖链: 删项目层→全局层；删全局层→花名册兜底（内置/来源包只读兜底）', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-c-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-c-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-c-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const gDir = join(home, 'experts')
  const pDir = join(proj, '.dsh', 'experts')
  writeExpertMd(gDir, '测试专家.md', ['name: 测试专家'], '全局版正文')
  writeExpertMd(pDir, '测试专家.md', ['name: 测试专家'], '项目版正文')
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '测试专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], '项目版正文')
  rmSync(join(pDir, '测试专家.md'))
  await summon.execute({ expert: '测试专家', task: '二' }, { agent: {} })
  assert.equal(personas[1], '全局版正文')
  rmSync(join(gDir, '测试专家.md'))
  await summon.execute({ expert: '测试专家', task: '三' }, { agent: {} })
  assert.equal(personas[2], 'ROSTER-PERSONA')
})

test('WP-6a 集成 解析失败容错: 坏文件跳过+好文件可用；花名册专家不受影响', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-t-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-t-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-t-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const pDir = join(proj, '.dsh', 'experts')
  writeExpertMd(pDir, 'broken.md', ['title: 缺名专家'])
  writeExpertMd(pDir, 'good.md', ['name: 文件层新专家'], '文件层正文')
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // ① 坏文件旁的好文件可召唤；坏文件被跳过（专家不存在）
  await summon.execute({ expert: '文件层新专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], '文件层正文')
  await assert.rejects(() => summon.execute({ expert: '缺名专家', task: 'x' }, { agent: {} }), /专家不存在/)
  // ② 花名册专家不受文件层坏文件影响（不炸整个花名册）
  await summon.execute({ expert: '测试专家', task: '二' }, { agent: {} })
  assert.equal(personas[1], 'ROSTER-PERSONA')
})

test('WP-6a 集成 list_experts: 文件层组并入（非空可见/bySource=file 可展开/空时零变化+来源不存在）', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-l-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-l-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-l-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const list = descriptors.find((d) => d.name === 'list_experts')
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // ① 未使用文件层（两目录缺失）：输出与既有行为一致——total=1、无 file 组
  const before = await list.execute({})
  assert.equal(before.total, 1)
  assert.ok(!before.sources.some((g) => g.source === FILE_LAYER_SOURCE_ID))
  await assert.rejects(() => list.execute({ bySource: FILE_LAYER_SOURCE_ID }), /来源不存在或未启用/)
  // ② 文件层非空：文件层组并入候选视图；bySource=伪来源 id 展开含 layer 标注
  writeExpertMd(join(proj, '.dsh', 'experts'), '新专家.md', ['name: 文件层新专家', 'title: 新专家'], '正文')
  const after = await list.execute({})
  assert.equal(after.total, 2)
  const fileGroup = after.sources.find((g) => g.source === FILE_LAYER_SOURCE_ID)
  assert.equal(fileGroup.count, 1)
  const expanded = await list.execute({ bySource: FILE_LAYER_SOURCE_ID })
  assert.deepEqual(expanded.sources[0].experts.map((e) => [e.name, e.layer, e.disabled === undefined ? null : e.disabled]), [['文件层新专家', 'project', null]])
  // ③ 文件层独有专家可 summon（无需花名册条目）
  await summon.execute({ expert: '文件层新专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], '正文')
})

test('WP-6a 集成 零回归守卫: 空沙箱 HOME+无项目层时 summon/list 行为与既有逐字一致', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-z-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-z-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-z-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const list = descriptors.find((d) => d.name === 'list_experts')
  // roster 专家 persona 仍来自 getExpertContentImpl（文件层无干扰）
  await summon.execute({ expert: '测试专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], 'ROSTER-PERSONA')
  // 未定义专家报错文案不变（含文件层未命中回落语义）
  await assert.rejects(() => summon.execute({ expert: '不存在专家', task: 'x' }, { agent: {} }), /专家不存在：不存在专家/)
  // list total 只含花名册候选
  assert.equal((await list.execute({})).total, 1)
})

test('审计 2026-11-10 E2E: 歧义清单给可召唤形式；source/name 三类失败如实归因；shadowed 指路代表', async (t) => {
  const dst = mkdtempSync(join(tmpdir(), 'audit-summon-'))
  t.after(() => rmSync(dst, { recursive: true, force: true }))
  mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({
    core: [
      { source: 'bundled-core', file: 'cr.md', name: 'code-reviewer', title: '代码审查专家' },
      { source: 'bundled-core', file: 'de.md', name: 'devops-engineer', title: '运维工程师' },
      { source: 'bundled-core', file: 'sa.md', name: 'security-auditor', title: '安全审计专家' },
    ],
    sources: [
      { id: 'awesome-claude-code-subagents', files: [
        { file: 'cat/code-reviewer.md', name: 'code-reviewer' }, // 未去重（NAS 部署实况）：同名跨源并存可召唤
        { file: 'cat/security-auditor.md', name: 'security-auditor', shadowed: true }, // 遮蔽副本
      ] },
    ],
  }))
  const { descriptors, ctx } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'P' }), autoClaimCwd: dst })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // ① 同名跨源歧义（审计实况）：清单给 source/name（title） 可召唤形式 + 尾注，不再给不可召唤的 file 形态
  await assert.rejects(() => summon.execute({ expert: 'code-reviewer', task: 'x' }, { agent: {} }),
    (e) => e.message.includes('委派名存在多个候选')
      && e.message.includes('bundled-core/code-reviewer（代码审查专家）')
      && e.message.includes('awesome-claude-code-subagents/code-reviewer')
      && e.message.includes('可直接作为 expert 参数召唤')
      && !e.message.includes('cr.md'))
  // ② 歧义后按清单 source/name 消歧直接命中对应来源（审计死语法 10 次浪费 → 一次成功）
  await summon.execute({ expert: 'awesome-claude-code-subagents/code-reviewer', task: 'x' }, { agent: {} })
  // ③ source/name 指向 shadowed 非代表副本 → 报错指路该名可召唤代表
  await assert.rejects(() => summon.execute({ expert: 'awesome-claude-code-subagents/security-auditor', task: 'x' }, { agent: {} }),
    (e) => e.message.includes('非代表副本') && e.message.includes('该名的可召唤代表：bundled-core/security-auditor'))
  // ④ source/name 未命中（来源不存在）→ 归因式报错（区分来源不存在/来源中无此名）
  await assert.rejects(() => summon.execute({ expert: 'nowhere/foo', task: 'x' }, { agent: {} }),
    (e) => e.message.includes('专家不存在：nowhere/foo') && e.message.includes('「nowhere」不存在或未启用'))
  // ⑤ 无 '/' 的普通 missing 文案逐字节保留（既有断言面零漂移）
  await assert.rejects(() => summon.execute({ expert: '不存在专家', task: 'x' }, { agent: {} }),
    /专家不存在：不存在专家；可先调用 list_experts 浏览花名册（惯用名见 roster-aliases\.json）/)
})

// ── T13 回炉（评审 m1791474603733373 部分同意：M1 + q1 裁决 + m2/m4/测试缺口）──

test('WP-6a 回炉 M1: 符号链接专家文件不进花名册（lstat 跳过+stderr 告警），真实文件不受影响', async (t) => {
  const warns = []
  const warn = (m) => warns.push(m)
  const home = mkdtempSync(join(tmpdir(), 'wp6a-m1-home-'))
  const dir = mkdtempSync(join(tmpdir(), 'wp6a-m1-'))
  const outside = mkdtempSync(join(tmpdir(), 'wp6a-m1-out-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-m1-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-m1-proj-'))
  t.after(() => {
    for (const d of [home, dir, outside, dst, proj]) rmSync(d, { recursive: true, force: true })
  })
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  // 混合内容：真实合法文件 + 指向目录外合法 .md 的符号链接 + 悬空链接
  writeExpertMd(dir, 'real.md', ['name: 真实专家'], '真实正文')
  writeExpertMd(outside, 'outer.md', ['name: 链接专家'], '外部正文')
  symlinkSync(join(outside, 'outer.md'), join(dir, 'link.md'))
  symlinkSync(join(dir, 'missing.md'), join(dir, 'dangling.md'))
  // ① 扫描层：符号链接（含悬空）一律不进花名册；真实文件不受影响
  const entries = scanExpertDir(dir, 'project', warn)
  assert.deepEqual(entries.map((e) => [e.name, e.path]), [['真实专家', join(dir, 'real.md')]])
  assert.ok(warns.some((m) => m.includes('link.md') && m.includes('符号链接')), warns.join(' | '))
  assert.ok(warns.some((m) => m.includes('dangling.md') && m.includes('符号链接')), warns.join(' | '))
  // ② 集成层：项目层随仓库 clone 进来的同名链接不接管 summon——花名册专家仍命中
  mkdirSync(join(proj, '.dsh', 'experts'), { recursive: true })
  symlinkSync(join(outside, 'outer.md'), join(proj, '.dsh', 'experts', '测试专家.md'))
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '测试专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], 'ROSTER-PERSONA')
  assert.equal(personas.some((p) => p === '外部正文'), false)
})

test('WP-6a 回炉裁决 q1: 文件层 title 不劫持花名册 name/title 解析；title 仅文件层内部兜底', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'wp6a-q1-home-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-q1-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-q1-proj-'))
  t.after(() => { rmSync(home, { recursive: true, force: true }); rmSync(dst, { recursive: true, force: true }); rmSync(proj, { recursive: true, force: true }) })
  guardFileLayerHome(t, home)
  // 花名册：name=测试专家（title=花名册头衔）+ name=同名戊；文件层四件对齐裁决矩阵
  mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(
    join(dst, 'expert-sources', 'merged', 'roster.json'),
    JSON.stringify({ core: [
      { source: 'bundled-core', file: '测试专家.md', name: '测试专家', title: '花名册头衔' },
      { source: 'bundled-core', file: '同名戊.md', name: '同名戊' },
    ] }))
  const pDir = join(proj, '.dsh', 'experts')
  writeExpertMd(pDir, 'f1.md', ['name: 文件层乙', 'title: 测试专家'], '乙正文') // title 撞花名册 name
  writeExpertMd(pDir, 'f2.md', ['name: 花名册头衔', 'title: 丙头衔'], '丙正文') // name 撞花名册 title
  writeExpertMd(pDir, 'f3.md', ['name: 文件层丁', 'title: 丁头衔'], '丁正文')   // 独立 title
  writeExpertMd(pDir, 'f4.md', ['name: 同名戊'], '戊文件层正文')                // 与花名册同名
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  // ① 文件层专家 title = 花名册专家 name：花名册 name 召唤仍命中花名册专家（裁决核心用例）
  await summon.execute({ expert: '测试专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], 'ROSTER-PERSONA')
  // ② 文件层专家 name = 花名册专家 title：花名册 title 召唤仍命中花名册专家
  await summon.execute({ expert: '花名册头衔', task: '二' }, { agent: {} })
  assert.equal(personas[1], 'ROSTER-PERSONA')
  // ③ 花名册整体未命中 → 文件层 title 兜底解析（仅文件层内）命中
  await summon.execute({ expert: '丁头衔', task: '三' }, { agent: {} })
  assert.equal(personas[2], '丁正文')
  // ④ 花名册未命中 → 文件层 name 解析照常可用
  await summon.execute({ expert: '文件层乙', task: '四' }, { agent: {} })
  assert.equal(personas[3], '乙正文')
  // ⑤ Q4=4A 同名覆盖保持：花名册与文件层 name 同时精确命中 → 文件层胜（唯一优先通道）
  await summon.execute({ expert: '同名戊', task: '五' }, { agent: {} })
  assert.equal(personas[4], '戊文件层正文')
  // ⑥ 文件层 title 多命中 → summon 级 ambiguous（宁拒勿猜，附文件层清单）
  writeExpertMd(pDir, 'f5.md', ['name: 文件层己', 'title: 丁头衔'], '己正文')
  await assert.rejects(() => summon.execute({ expert: '丁头衔', task: 'x' }, { agent: {} }),
    (e) => e.message.includes('委派名存在多个候选') && e.message.includes('f3.md') && e.message.includes('f5.md'))
})

test('WP-6a 回炉: resolveFileExpert mode 分段契约（summon 链按 name/title 两段咨询）', () => {
  const entries = [{ name: '甲', title: '乙', layer: 'project', file: 'a.md', source: FILE_LAYER_SOURCE_ID, method: null, path: '/x/a.md' }]
  // mode='name'：只查 name，title 不参与（花名册 name 覆盖的唯一通道）
  assert.equal(resolveFileExpert(entries, '甲', { mode: 'name' }).ok, true)
  assert.equal(resolveFileExpert(entries, '乙', { mode: 'name' }).reason, 'missing')
  // mode='title'：只查 title，name 不参与（文件层内部兜底解析）
  assert.equal(resolveFileExpert(entries, '乙', { mode: 'title' }).expert.name, '甲')
  assert.equal(resolveFileExpert(entries, '甲', { mode: 'title' }).reason, 'missing')
  // 缺省：name→title 完整链（既有语义与既有用例不变）
  assert.equal(resolveFileExpert(entries, '乙').expert.name, '甲')
  assert.equal(resolveFileExpert(entries, '不存在').reason, 'missing')
})

test('WP-6a 回炉 m4: 文件层伪来源 id 移出 SOURCE_ID_RE 字符空间——来源包 id 不可能撞名', () => {
  // 命名空间隔离不变量：伪来源 id 首字符 '.' 不满足来源 id 白名单（^[a-z0-9]…），
  // 任何来源包/自定义来源的 id 都不可能与其撞名，bySource 分组互不干扰。
  assert.equal(FILE_LAYER_SOURCE_ID, '.file-layer')
  assert.equal(SOURCE_ID_RE.test(FILE_LAYER_SOURCE_ID), false)
  // 'file' 等合法来源 id 永远属于花名册来源组（文件层不占用 SOURCE_ID_RE 字符空间）
  assert.ok(SOURCE_ID_RE.test('file'))
})

test('WP-6a 回炉 测试缺口: 文件层 persona 读取失败显式报错（删文件/换链接/目录），不静默换人', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'wp6a-rp-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  // ① 删除：统一「不可读」显式报错（错误文案契约）
  const gone = join(dir, 'gone.md')
  writeExpertMd(dir, 'gone.md', ['name: 甲'], '甲正文')
  assert.equal(readFileLayerPersona(gone), '---\nname: 甲\n---\n\n甲正文')
  rmSync(gone)
  assert.throws(() => readFileLayerPersona(gone), (e) => e.message.startsWith(`专家定义文件不可读：${gone}——`))
  // ② 扫描→读取间隙被换成符号链接：读取侧 lstat 守卫拒绝（M1 防御纵深）
  const swap = join(dir, 'swap.md')
  writeExpertMd(dir, 'swap.md', ['name: 乙'], '乙正文')
  rmSync(swap) // 模拟「扫描后被替换」：真实文件 → 符号链接（指向已删除目标）
  symlinkSync(gone, swap)
  assert.throws(() => readFileLayerPersona(swap), /符号链接，拒绝读取（symlink 永不进信任面）/)
  // ③ 路径是目录：同一显式报错面
  mkdirSync(join(dir, 'adir.md'), { recursive: true })
  assert.throws(() => readFileLayerPersona(join(dir, 'adir.md')), /专家定义文件不可读/)
})

// ── T13 二轮回炉（评审 m1791476729604644：M1-R2 目录级链接守卫 + m7 isFile 过滤）──

test('WP-6a 回炉 M1-R2: experts 目录本身为符号链接 → 空层+告警（项目层/全局层两入口），正常目录不受影响', async (t) => {
  const warns = []
  const warn = (m) => warns.push(m)
  const home = mkdtempSync(join(tmpdir(), 'wp6a-mdl-home-'))
  const outside = mkdtempSync(join(tmpdir(), 'wp6a-mdl-out-'))
  const dst = mkdtempSync(join(tmpdir(), 'wp6a-mdl-dst-'))
  const proj = mkdtempSync(join(tmpdir(), 'wp6a-mdl-proj-'))
  t.after(() => { for (const d of [home, outside, dst, proj]) rmSync(d, { recursive: true, force: true }) })
  // 目录外 victim：无目录级守卫时将随链接目录未经检查入册并可读
  writeExpertMd(outside, 'victim.md', ['name: 链接专家'], '外部正文')
  // ① 项目层：<proj>/.dsh/experts 本身为指向目录外的目录符号链接（git 可携带）
  mkdirSync(join(proj, '.dsh'), { recursive: true })
  const pDir = join(proj, '.dsh', 'experts')
  symlinkSync(outside, pDir)
  assert.deepEqual(scanExpertDir(pDir, 'project', warn), [])
  assert.ok(warns.some((m) => m.includes(pDir) && m.includes('符号链接')), warns.join(' | '))
  // ② 全局层：<home>/experts 为符号链接同样被拒（两处入口同经本守卫）
  const gDir = join(home, 'experts')
  symlinkSync(outside, gDir)
  const fl = loadFileExperts({ homeDir: gDir, projectDir: join(proj, 'missing') }, warn)
  assert.deepEqual(fl.global, [])
  assert.deepEqual(fl.all, [])
  assert.ok(warns.some((m) => m.includes(gDir) && m.includes('符号链接')), warns.join(' | '))
  // ③ 悬空目录链接：同样空层 + 告警（lstat 不跟随，链接本身可见）
  const dangling = join(proj, '.dsh', 'dangling-experts')
  symlinkSync(join(outside, 'no-such-dir'), dangling)
  assert.deepEqual(scanExpertDir(dangling, 'project', warn), [])
  assert.ok(warns.some((m) => m.includes(dangling) && m.includes('符号链接')), warns.join(' | '))
  // ④ 正常目录不受影响：真实目录照常入册（守卫只拒目录自身为链接）
  const realDir = mkdtempSync(join(tmpdir(), 'wp6a-mdl-real-'))
  t.after(() => rmSync(realDir, { recursive: true, force: true }))
  writeExpertMd(realDir, 'real.md', ['name: 真实专家'], '真实正文')
  assert.deepEqual(scanExpertDir(realDir, 'project', warn).map((e) => e.name), ['真实专家'])
  // ⑤ 集成：项目层目录链接下 summon 不可达外部正文——花名册兜底、文件层专家不存在
  guardFileLayerHome(t, home)
  rosterFixture(dst, ['测试专家'])
  const { descriptors, ctx, personas } = makeFileLayerCtx()
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'ROSTER-PERSONA' }), autoClaimCwd: proj })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '测试专家', task: '一' }, { agent: {} })
  assert.equal(personas[0], 'ROSTER-PERSONA')
  await assert.rejects(() => summon.execute({ expert: '链接专家', task: 'x' }, { agent: {} }), /专家不存在/)
  assert.equal(personas.some((p) => p === '外部正文'), false)
})

test('WP-6a 回炉 m7: 非普通文件（FIFO/.md 命名目录）isFile() 过滤——扫描不挂起、不误入册', (t) => {
  const warns = []
  const warn = (m) => warns.push(m)
  const dir = mkdtempSync(join(tmpdir(), 'wp6a-m7-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeExpertMd(dir, 'real.md', ['name: 真实专家'], '真实正文')
  // FIFO（*.md 命名）：无 isFile() 过滤时下方 readFileSync 会挂起整个扫描/召唤。
  // git 不携带 FIFO，仅本地自伤面；mkfifo（POSIX）可用即实证「立即返回+告警」，
  // 不可用环境由下方 .md 命名目录用例覆盖同一 isFile() 守卫。
  const fifoPath = join(dir, 'pipe.md')
  if (spawnSync('mkfifo', [fifoPath]).status === 0) {
    // 扫描必须立即返回（挂起即本用例失败）；FIFO 不入册且告警
    const fifoEntries = scanExpertDir(dir, 'project', warn)
    assert.deepEqual(fifoEntries.map((e) => e.name), ['真实专家'])
    assert.ok(warns.some((m) => m.includes('pipe.md') && m.includes('不是普通文件')), warns.join(' | '))
  }
  // .md 命名目录：同一 isFile() 守卫跳过（此前落入 readFileSync EISDIR 的歧义
  // 「不可读」文案）；其内部 .md 照旧不扫描（非递归语义不变）
  mkdirSync(join(dir, 'nested.md'), { recursive: true })
  writeFileSync(join(dir, 'nested.md', 'inner.md'), '---\nname: 嵌套专家\n---\n\n嵌套正文')
  const entries = scanExpertDir(dir, 'project', warn)
  assert.deepEqual(entries.map((e) => e.name), ['真实专家'])
  assert.ok(warns.some((m) => m.includes('nested.md') && m.includes('不是普通文件')), warns.join(' | '))
})

// ── T14（WP-6b）：/expert- 零 token 用户手势——声明生成 + 手势技能文件 ────────

import {
  buildDeclarationPatch,
  deriveGestureDeclarationLine,
  gestureSkillName,
  GESTURE_HEADER_APPENDIX,
  GESTURE_SKILL_DIR,
  parseGestureMount,
  readRoster,
  renderGestureSkill,
  SKILL_NAME_RE,
} from '../lib/expert-gestures.js'
import { CORE_EXPERTS } from '../lib/index.js'
import { cpSync } from 'node:fs'
import { relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const T14_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const T14_AGENT = readFileSync(join(T14_ROOT, 'agent.cordis.yml'), 'utf8')
const T14_PATCH = readFileSync(join(T14_ROOT, 'cordis.patch.yml'), 'utf8')
const T14_EXPERTS_DIR = join(T14_ROOT, 'skills', 'expert-orchestration', 'experts')
const T14_GESTURES_DIR = join(T14_ROOT, GESTURE_SKILL_DIR)

test('T14: 手势技能名派生——expert- 前缀 + 与两代宿主 SKILL_NAME 同规；非法专家名构建期硬失败', () => {
  assert.equal(gestureSkillName('backend-engineer'), 'expert-backend-engineer')
  assert.equal(String(SKILL_NAME_RE), '/^[a-z0-9]+(?:-[a-z0-9]+)*$/')
  for (const n of CORE_EXPERTS.map((f) => f.replace(/\.md$/, ''))) {
    assert.ok(SKILL_NAME_RE.test(gestureSkillName(n)), n)
  }
  for (const bad of ['后端工程师', 'Backend-Engineer', 'a b', '', 'a_b', 'a.b']) {
    assert.throws(() => gestureSkillName(bad), /技能名规则/)
  }
})

test('T14: 花名册读取（构建期严格）——坏文件/重名/缺目录硬失败；正常 roster 确定性排序', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 't14-roster-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeExpertMd(dir, 'b-second.md', ['name: beta-expert', 'title: 乙专家'], '乙正文')
  writeExpertMd(dir, 'a-first.md', ['name: alpha-expert', 'title: 甲专家'], '甲正文')
  const roster = readRoster(dir)
  assert.deepEqual(roster.map((e) => e.skill), ['expert-alpha-expert', 'expert-beta-expert'])
  assert.equal(roster[0].title, '甲专家')
  // 构建期严格语义（区别于运行时文件层的告警跳过）：坏文件 → 抛错
  writeExpertMd(dir, 'c-broken.md', ['title: 无名氏'], '正文')
  assert.throws(() => readRoster(dir), /解析失败.*构建期严格/s)
  rmSync(join(dir, 'c-broken.md'))
  // 同名 → 抛错
  writeExpertMd(dir, 'd-dup.md', ['name: alpha-expert'], '重复正文')
  assert.throws(() => readRoster(dir), /同名专家/)
  rmSync(join(dir, 'd-dup.md'))
  // 缺目录 → 抛错
  assert.throws(() => readRoster(join(dir, 'missing')), /不可读/)
})

test('T14: 手势技能文件内容——frontmatter 三键、零 legacy 键、三层加载链与 fail-closed 文案', () => {
  const md = renderGestureSkill({ name: 'backend-engineer', title: '后端工程师', skill: 'expert-backend-engineer' })
  const fm = md.slice(0, md.indexOf('---\n\n#') + 4)
  // frontmatter 恰三键；两代宿主都拒绝 legacy invocation 键（整文件被忽略），绝不书写
  assert.ok(fm.startsWith('---\nname: expert-backend-engineer\n'), fm)
  assert.match(fm, /^disable-model-invocation: true$/m)
  assert.doesNotMatch(fm, /^modelInvocable:/m)
  assert.doesNotMatch(fm, /^userInvocable:/m)
  assert.doesNotMatch(fm, /^disableModelInvocation:/m)
  assert.match(fm, /^description: .+\n/gm)
  // 确定性加载链：项目 > 全局 > 内置，仅 name 精确匹配
  assert.ok(md.includes('.dsh/experts/backend-engineer.md'), '项目层')
  assert.ok(md.includes('环境变量 || ~/.dsh>/experts/backend-engineer.md'), '全局层')
  assert.ok(md.includes('../expert-orchestration/experts/backend-engineer.md'), '内置兜底（相对本技能目录）')
  assert.ok(md.includes('.agent-presets/expert-orchestrator/skills/expert-orchestration/experts/backend-engineer.md'), '内置公式路径')
  assert.ok(md.includes('仅按 name 精确匹配'))
  // fail-closed：三层未命中显式失败，禁止凭记忆模拟
  assert.ok(md.includes('persona 加载失败'))
  assert.ok(md.includes('禁止凭记忆模拟专家'))
  // title 缺省回落专家名（确定性，不抛错）
  const fallback = renderGestureSkill({ name: 'qa-test-engineer' })
  assert.ok(fallback.startsWith('---\nname: expert-qa-test-engineer\n'))
  assert.ok(fallback.includes('qa-test-engineer（qa-test-engineer）——用户手势 /expert-qa-test-engineer'))
})

test('T14: 声明生成可加性——花名册非空恰增两处（挂载行+头注块），剥离后与空花名册输出逐字节相等', () => {
  const roster = readRoster(T14_EXPERTS_DIR)
  const emptyPatch = buildDeclarationPatch(T14_AGENT, [])
  const fullPatch = buildDeclarationPatch(T14_AGENT, roster)
  // 空花名册：声明面零手势痕迹（gen 脚本空输入幂等的静态面）
  assert.ok(!emptyPatch.includes('expert-gestures'))
  assert.ok(!emptyPatch.includes(GESTURE_HEADER_APPENDIX.slice(0, 40)))
  // 非空：恰一行 expert-gestures 挂载行，紧跟既有 skills 挂载行之后
  const fullLines = fullPatch.split('\n')
  const skillIdx = fullLines.findIndex((l) => l.includes("', 'skills')"))
  const gestureIdx = fullLines.findIndex((l) => l.includes("', 'expert-gestures')"))
  assert.ok(skillIdx > 0 && gestureIdx === skillIdx + 1, `挂载行位置 skills@${skillIdx} gestures@${gestureIdx}`)
  assert.equal(fullLines.filter((l) => l.includes("', 'expert-gestures')")).length, 1)
  assert.equal(deriveGestureDeclarationLine(fullLines[skillIdx]), fullLines[gestureIdx])
  // 形态断言（回炉 M1）：派生挂载行必须保留 skills 段——旧缺陷（替换掉 'skills'）
  // 与正确形态在该子串断言下同命中，故以完整形态子串锁死
  assert.ok(fullLines[gestureIdx].includes("', 'skills', 'expert-gestures')"), '派生挂载行保留 skills 段（回炉 B1/M1）')
  // 头注块恰一次，且位于 - insert: 之前
  assert.equal(fullPatch.split(GESTURE_HEADER_APPENDIX).length - 1, 1)
  assert.ok(fullPatch.indexOf(GESTURE_HEADER_APPENDIX) < fullPatch.indexOf('- insert:'))
  // 可加性：full − 头注块 − 挂载行 === empty（零回归不变量；空输出=手势化前声明面，
  // 已对 git HEAD 逐字节实测 13483B 一致）
  const stripped = fullPatch.replace(GESTURE_HEADER_APPENDIX, '').split('\n').filter((l) => !l.includes("', 'expert-gestures')")).join('\n')
  assert.equal(stripped, emptyPatch)
})

test('T14: build 产物一致（验收③）——提交的 cordis.patch.yml 与手势文件即生成器输出', () => {
  const roster = readRoster(T14_EXPERTS_DIR)
  assert.equal(roster.length, CORE_EXPERTS.length, '花名册=11 位 bundled-core')
  assert.deepEqual(
    roster.map((e) => `${e.name}.md`).sort(),
    [...CORE_EXPERTS].sort(),
    '注册面与 CORE_EXPERTS 花名册一一对应',
  )
  // cordis.patch.yml 逐字节可复现
  assert.equal(T14_PATCH, buildDeclarationPatch(T14_AGENT, roster))
  // 手势文件集合与内容逐字节可复现
  const files = readdirSync(T14_GESTURES_DIR).sort()
  const expected = roster.map((e) => `${e.skill}.md`).sort()
  assert.deepEqual(files, expected)
  for (const e of roster) {
    const p = join(T14_GESTURES_DIR, `${e.skill}.md`)
    assert.equal(readFileSync(p, 'utf8'), renderGestureSkill(e), `${e.skill}.md 逐字节一致`)
  }
  // 父根扫描惰性前提：手势目录内无 SKILL.md（宿主对缺 SKILL.md 的目录条目静默跳过）
  assert.equal(existsSync(join(T14_GESTURES_DIR, 'SKILL.md')), false)
  // 结构性命名空间隔离：手势名与既有两技能不撞
  const existing = ['expert-orchestration', 'trim-cli']
  assert.equal(roster.some((e) => existing.includes(e.skill)), false)
})

test('T3 适配：cordis.patch.yml 声明行零静态 toolFilter/deny 键（alpha.3/4 apply 硬拒）', () => {
  // dsh-tool-subagent alpha.3/4 apply()（lib/index.js:355）对含 persona/toolFilter
  // 配置键的组合直接 throw（Object.hasOwn 命中即拒，空 deny 也不例外）——原静态
  // toolFilter:{deny:[]}（≤alpha.2 语义=no-op restriction）已随 T3 ①删除；递归
  // 隔离由召唤期运行时动态求交承担（lib/tools.js EXPERT_TOOLS_DENY_LIST ×
  // filterRestrictableTools），agentPreset 通道进一步升级为组合级省略 +
  // generation scope restrict（lib/summon-preset.js）。≤alpha.2 无回归：该键在
  // 旧宿主仅透传为空 deny no-op，删键生效行为等价。
  const lines = T14_PATCH.split('\n')
  const toolFilterLines = lines.filter((l) => l.trimStart().startsWith('toolFilter:'))
  const denyLines = lines.filter((l) => l.trimStart().startsWith('deny:'))
  assert.equal(toolFilterLines.length, 0, `toolFilter 行数=${toolFilterLines.length}（声明行不得携带静态 toolFilter 键）`)
  assert.equal(denyLines.length, 0, `deny 行数=${denyLines.length}（递归隔离已全部收敛到召唤期运行时）`)
})

test('T14: gen CLI spawn 实测——两连跑幂等、--check 通过、--empty-roster 回到零手势声明面', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 't14-cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'scripts'), { recursive: true })
  mkdirSync(join(dir, 'lib'), { recursive: true })
  mkdirSync(join(dir, 'skills', 'expert-orchestration', 'experts'), { recursive: true })
  copyFileSync(join(T14_ROOT, 'scripts', 'gen-preset-declaration.mjs'), join(dir, 'scripts', 'gen-preset-declaration.mjs'))
  copyFileSync(join(T14_ROOT, 'lib', 'expert-gestures.js'), join(dir, 'lib', 'expert-gestures.js'))
  copyFileSync(join(T14_ROOT, 'lib', 'expert-files.js'), join(dir, 'lib', 'expert-files.js'))
  copyFileSync(join(T14_ROOT, 'agent.cordis.yml'), join(dir, 'agent.cordis.yml'))
  for (const f of CORE_EXPERTS) copyFileSync(join(T14_EXPERTS_DIR, f), join(dir, 'skills', 'expert-orchestration', 'experts', f))
  const run = (args) => spawnSync(process.execPath, ['scripts/gen-preset-declaration.mjs', ...args], { cwd: dir, encoding: 'utf8' })
  // ① 花名册模式：声明+11 手势文件落盘
  let r = run([])
  assert.equal(r.status, 0, r.stderr)
  const patch1 = readFileSync(join(dir, 'cordis.patch.yml'), 'utf8')
  const gestureFile = join(dir, 'skills', 'expert-gestures', 'expert-backend-engineer.md')
  assert.equal(existsSync(gestureFile), true)
  // ② 两连跑幂等 + --check 通过
  r = run([])
  assert.equal(r.status, 0, r.stderr)
  assert.equal(readFileSync(join(dir, 'cordis.patch.yml'), 'utf8'), patch1)
  r = run(['--check'])
  assert.equal(r.status, 0, r.stderr)
  // ③ 手势文件被改 → --check 报 drift（exit 1）
  writeFileSync(gestureFile, '---\nname: tampered\n---\n')
  r = run(['--check'])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /gesture skill drift/)
  // ④ --empty-roster 写模式：声明面回到零手势字节、生成的 stray 文件被清（仅生成名 *.md）
  r = run(['--empty-roster'])
  assert.equal(r.status, 0, r.stderr)
  const emptyPatch = readFileSync(join(dir, 'cordis.patch.yml'), 'utf8')
  assert.ok(!emptyPatch.includes('expert-gestures'))
  assert.deepEqual(readdirSync(join(dir, 'skills', 'expert-gestures')), [])
  // ⑤ --empty-roster --check 通过（幂等）
  r = run(['--empty-roster', '--check'])
  assert.equal(r.status, 0, r.stderr)
})

test('T14: 产物声明形态（回炉 B1/M1）——解析 cordis.patch.yml 产物的挂载公式：挂载根含 skills 段、第二根=skills/expert-gestures、与手势文件落盘路径对齐', (t) => {
  const home = mkdtempSync(join(tmpdir(), 't14-shape-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  // 解析**提交的产物**（而非生成器源码行为）：评审 B1 盲区正是「断言生成器输出==生成器输出」
  const { dirs } = parseGestureMount(T14_PATCH, home)
  assert.equal(dirs.length, 2, 'skill-filesystem customSkillDirs 恰两条挂载公式')
  const [skillsRoot, gesturesRoot] = dirs
  assert.equal(skillsRoot, join(home, '.agent-presets', 'expert-orchestrator', 'skills'), 'root#1=…/expert-orchestrator/skills')
  assert.equal(gesturesRoot, join(skillsRoot, 'expert-gestures'), 'root#2=root#1/expert-gestures（skills 段必须在）')
  assert.equal(gesturesRoot, join(home, '.agent-presets', 'expert-orchestrator', 'skills', 'expert-gestures'), 'root#2=<dst>/skills/expert-gestures（部署器 refreshEntry 落盘位置）')
  // 手势文件目标路径形态：仓库落盘相对路径与解析出的部署目标相对形态逐字一致
  assert.equal(relative(T14_ROOT, T14_GESTURES_DIR), join('skills', 'expert-gestures'))
  const roster = readRoster(T14_EXPERTS_DIR)
  for (const e of roster) assert.equal(existsSync(join(T14_ROOT, relative(T14_ROOT, T14_GESTURES_DIR), `${e.skill}.md`)), true, `${e.skill}.md 在部署同形相对路径上`)
  // 鉴别力自证：评审 B1 的错误形态（丢 'skills' 段）必须被本解析判错——若产物回归旧形态，
  // 下面的替换不生效、buggyDirs 与 dirs 同值 → notEqual 红
  const buggy = T14_PATCH.replace("', 'skills', 'expert-gestures')", "', 'expert-gestures')")
  const { dirs: buggyDirs } = parseGestureMount(buggy, home)
  assert.notEqual(buggyDirs[1], join(buggyDirs[0], 'expert-gestures'), '旧缺陷形态（<dst>/expert-gestures，部署器永不创建）被解析判错')
})

test('T14: 部署面端到端（回炉 M1）——解析产物声明挂载 → 真实宿主 FileSystemSkillProvider 注册 13 技能（宿主模块不可用即跳过）', async (t) => {
  const mods = process.env.DSH_HOST_MODULES || '/vol2/@appcenter/Harness/server/node_modules'
  let FileSystemSkillProvider
  try {
    ;({ FileSystemSkillProvider } = await import(pathToFileURL(join(mods, '@deepseek-ai/dsh-skill-filesystem/lib/index.js')).href))
  } catch (err) {
    t.skip(`宿主模块不可用（${mods}）：${err?.message ?? err}`)
    return
  }
  const home = mkdtempSync(join(tmpdir(), 't14-e2e-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const { dirs } = parseGestureMount(T14_PATCH, home)
  // 模拟部署器布局（lib/index.js refreshEntry：包内 skills/ 整树复制到 <dst>/skills/）
  cpSync(join(T14_ROOT, 'skills'), dirs[0], { recursive: true })
  let candidates
  try {
    const provider = new FileSystemSkillProvider(
      { get: () => undefined, logger: { warn: () => {}, info: () => {}, error: () => {} } },
      { signal: new AbortController().signal, invalidate: () => {} },
      { includeDefaultRoots: false, watch: false, customSkillDirs: dirs, dshHome: home, agentsHome: home, bundledSkillDir: home, providerName: 't14-selftest-e2e' },
    )
    candidates = await provider.list({ cwd: home })
  } catch (err) {
    t.skip(`宿主 FileSystemSkillProvider 调用面不兼容（${mods}）：${err?.message ?? err}`)
    return
  }
  // 按产物形态注册计数=预期：13 = 2 既有（expert-orchestration/trim-cli）+ 11 手势
  const names = candidates.map((c) => c.name)
  assert.equal(names.length, 13, `注册计数=13，实得 ${names.length}：${names.join(', ')}`)
  assert.equal(new Set(names).size, 13, '无重名')
  assert.ok(names.includes('expert-orchestration') && names.includes('trim-cli') && names.includes('expert-backend-engineer'), '既有+手势同面注册')
  assert.equal(candidates.filter((c) => c.invocation?.modelInvocable === false).length, 11, '11 手势 modelInvocable:false')
})

// ── T15（v2.8 M8-1）：#19 per-expert 异构档案热调 + #17 prompt 瘦身 + T32 备忘(1) ──
//
// 断言视角纪律（工具自测自指盲区）：全部以「独立消费方」视角写——纯函数直测 +
// summon 集成用 mock 宿主捕获 start spec（捕获的是实现传给宿主的 payload，而非
// 实现自身的输出回读），档案文件用 os.tmpdir() 真实读写验证热调/回滚语义。

/** 档案夹具：root（tmp 工作区）+ dst（最小花名册）+ 双层档案路径 + 写入帮手。 */
const makeProfileFixture = (t, label) => {
  const root = mkdtempSync(join(tmpdir(), `t15-profiles-${label}-`))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dst = join(root, 'dst')
  mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({ core: [{ source: 'bundled-core', file: 'a.md', name: '测试专家' }] }))
  const homePath = join(root, 'home', EXPERT_PROFILES_FILENAME)
  const projectPath = join(root, 'ws', '.dsh', EXPERT_PROFILES_FILENAME)
  const writeProfiles = (experts, path = projectPath) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, JSON.stringify({ experts }, null, 2))
  }
  return { root, dst, homePath, projectPath, writeProfiles }
}

/** 档案开关 env 守卫：清掉 DSH_EXPERT_PROFILES（防部署环境注入干扰断言）。 */
const guardProfilesEnv = (t) => {
  const saved = process.env.DSH_EXPERT_PROFILES
  delete process.env.DSH_EXPERT_PROFILES
  t.after(() => {
    if (saved === undefined) delete process.env.DSH_EXPERT_PROFILES
    else process.env.DSH_EXPERT_PROFILES = saved
  })
}

/** summon 捕获夹具：mock 宿主捕获每次 start 的完整 spec。registry=工具注册表面，
 *  schemaNames=ctx.tools.schemas() 枚举面（缺省不提供），capabilities=provider 能力。 */
const makeProfileSummonCtx = ({ registry = null, schemaNames = null, capabilities = {} } = {}) => {
  const descriptors = []
  const specs = []
  const tools = { register: (d) => descriptors.push(d) }
  if (registry) tools.get = (n) => (registry.has(n) ? {} : undefined)
  if (schemaNames) tools.schemas = () => schemaNames.map((name) => ({ name }))
  return {
    descriptors,
    specs,
    ctx: {
      tools,
      subagents: {
        getProvider: () => ({ capabilities: { persona: true, toolFilter: true, ...capabilities } }),
        start: async (_provider, opts) => {
          specs.push(opts)
          return { result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }
        },
      },
    },
  }
}

const summonProfileExpert = async (descriptors, task = '完成任务书') => {
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  return summon.execute({ expert: '测试专家', task }, { agent: {} })
}

test('T15 #19 档案 (d) 热调：改 model 后新 summon 即生效、回滚恢复原值；快照语义在途 spec 不变', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'hotswap')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  // ① 档案 model=A → 本次 summon 生效
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[0].agentOptions?.model, 'model-A')
  // ② 运行时热改 model=B（改文件，无重启）→ 新 summon 即生效
  f.writeProfiles({ 测试专家: { model: 'model-B' } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[1].agentOptions?.model, 'model-B')
  // ③ 快照语义：①的 spec 不被热改触碰（在途 summon/run 不打断——构造性边界）
  assert.equal(specs[0].agentOptions?.model, 'model-A')
  // ④ 回滚（恢复原值 A）→ 新 summon 恢复原值
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[2].agentOptions?.model, 'model-A')
})

test('T15 #19 档案 (d) 回滚到无档案：删除档案文件后新 summon 回到零档案行为（无 agentOptions 键）', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'rollback-none')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[0].agentOptions?.model, 'model-A')
  rmSync(f.projectPath) // 回滚 = 恢复原状（档案删除）
  await summonProfileExpert(descriptors)
  assert.ok(!('agentOptions' in specs[1]), '无档案 summon 不得携带 agentOptions 键')
})

test('T15 #19 档案 model 在未声明 agentOptions 能力的 provider 上降级可见（旧代宿主），summon 照常', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'oldgen')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: {} }) // 无 agentOptions 能力
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  const r = await summonProfileExpert(descriptors)
  assert.equal(r.answer, 'ok') // summon 照常（降级不阻断）
  assert.ok(!('agentOptions' in specs[0]), '缺能力 provider 不得传 agentOptions（宿主 assertCapabilities 会拒收）')
})

// ── 2.13.8（issue#1 追问）：summon 调用态 model 参数（显式 > 档案链）────────
test('2.13.8 调用态 model：显式参数压过档案链；无档案时 model-only 合成；未传/空串零变化', async (t) => {
  guardProfilesEnv(t)
  // ① 档案 model-A + summon model=model-B → 参数最具体，B 生效
  const f = makeProfileFixture(t, 'summon-model-override')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '测试专家', task: '完成任务书', model: 'model-B' }, { agent: {} })
  assert.equal(specs[0].agentOptions?.model, 'model-B')
  // ② 无档案 + 调用态 → model-only 合成缝（profile=null 分支）生效
  rmSync(f.projectPath)
  await summon.execute({ expert: '测试专家', task: '完成任务书', model: 'model-C' }, { agent: {} })
  assert.equal(specs[1].agentOptions?.model, 'model-C')
  assert.equal(specs[1].agentOptions?.reasoningEffort, undefined)
  // ③ 空串/空白/非串 → 视同未传（零键，回到档案链=无档案行为）
  await summon.execute({ expert: '测试专家', task: '完成任务书', model: '   ' }, { agent: {} })
  await summon.execute({ expert: '测试专家', task: '完成任务书', model: 42 }, { agent: {} })
  await summon.execute({ expert: '测试专家', task: '完成任务书' }, { agent: {} })
  for (const s of specs.slice(2)) assert.ok(!('agentOptions' in s), '未传/无效 model 不得携带 agentOptions')
  // ④ 调用态与档案同值 → 合成不发生但预检仍拿到同值（逐字节等价路径）
  f.writeProfiles({ 测试专家: { model: 'model-D' } })
  await summon.execute({ expert: '测试专家', task: '完成任务书', model: 'model-D' }, { agent: {} })
  assert.equal(specs[5].agentOptions?.model, 'model-D')
})

test('2.13.8 调用态 model：缺 agentOptions 能力降级不阻断（与档案 model 同语义）', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'summon-model-oldgen')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: {} })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const r = await summon.execute({ expert: '测试专家', task: '完成任务书', model: 'model-X' }, { agent: {} })
  assert.equal(r.answer, 'ok') // summon 照常（降级不阻断）
  assert.ok(!('agentOptions' in specs[0]), '缺能力 provider 不得传 agentOptions')
})

test('2.13.8 summon_experts 逐项 model：两项各用各的模型，缺省项零键', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'summon-model-batch')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  const batch = descriptors.find((d) => d.name === 'summon_experts')
  await batch.execute({ experts: [
    { expert: '测试专家', task: '任务一', model: 'model-1' },
    { expert: '测试专家', task: '任务二' },
    { expert: '测试专家', task: '任务三', model: '  model-3  ' },
  ] }, { agent: {} })
  assert.equal(specs[0].agentOptions?.model, 'model-1')
  assert.ok(!('agentOptions' in specs[1]), '缺省 model 项零键')
  assert.equal(specs[2].agentOptions?.model, 'model-3') // trim 归一
})

test('T15 #17 (c) 收窄剪除：档案 tools.deny 收窄后 persona 中对应 guidance 段不出现，可用工具段保留', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'prune')
  const registry = new Set(['bash', 'read', 'write'])
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry, capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath }, getExpertContentImpl: () => ({ content: '引言\n\n<!-- tools: bash -->\n用 bash 跑构建与测试。\n<!-- /tools -->\n\n<!-- tools: read -->\n用 read 读文件。\n<!-- /tools -->\n\n结尾' }) })
  f.writeProfiles({ 测试专家: { tools: { deny: ['bash'] } } })
  await summonProfileExpert(descriptors)
  const persona = specs[0].persona
  assert.ok(!persona.includes('用 bash 跑构建与测试'), '不可用工具的 guidance 段必须剪除')
  assert.ok(!persona.includes('<!-- tools: bash -->'), '剪除段连标记一并移除')
  assert.ok(persona.includes('用 read 读文件'), '可用工具的 guidance 段保留')
  assert.ok(persona.includes('<!-- tools: read -->'), '保留段的标记原样保留（源文本最小变换）')
  assert.ok(persona.includes('引言') && persona.includes('结尾'), '段外正文不受影响')
})

test('T15 #17 (c) 组段语义：段内点名工具全部不可见才剪；任一可见即保留（trim.js ②）', async (t) => {
  const persona = 'A\n\n<!-- tools: bash, read -->\n构建与阅读指引。\n<!-- /tools -->\n\nB'
  // bash 不可见、read 可见 → 保留
  assert.ok(pruneUnavailableToolSections(persona, (n) => n === 'read').includes('构建与阅读指引'))
  // 两个都不可见 → 剪
  const pruned = pruneUnavailableToolSections(persona, () => false)
  assert.ok(!pruned.includes('构建与阅读指引'))
  assert.ok(pruned.includes('A') && pruned.includes('B'))
})

test('T15 #19 零变化回归：无档案（或档案未配置该专家）时 summon payload 与 persona 逐字节既有行为', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'zerofile')
  const rawPersona = 'persona 正文\n\n第二行'
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry: new Set(EXPERT_TOOLS_DENY_LIST), capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: rawPersona }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  // ① 档案文件不存在
  await summonProfileExpert(descriptors)
  assert.equal(specs[0].persona, sanitizePersona(rawPersona)) // persona 逐字节（= sanitize 全管线，无额外变换）
  assert.deepEqual(specs[0].toolFilter.deny, [...EXPERT_TOOLS_DENY_LIST]) // 递归防护 deny 原样
  assert.ok(!('agentOptions' in specs[0]))
  assert.ok(!specs[0].persona.includes('专家档案约束'))
  // ② 档案文件存在但只配置了别的专家 → 该专家仍零变化
  f.writeProfiles({ 其他专家: { model: 'model-X' } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[1].persona, sanitizePersona(rawPersona))
  assert.ok(!('agentOptions' in specs[1]))
  assert.deepEqual(specs[1].toolFilter.deny, [...EXPERT_TOOLS_DENY_LIST])
})

test('T15 #19 档案 tools.allow 白名单 + 递归防护永不放宽（deny 求并）；探测过滤未注册名', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'allow')
  const registry = new Set(['read', 'bash', ...EXPERT_TOOLS_DENY_LIST])
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry, capabilities: {} })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { tools: { allow: ['read', 'bash', '不存在工具'] } } })
  await summonProfileExpert(descriptors)
  assert.deepEqual(specs[0].toolFilter.allow, ['read', 'bash']) // 未注册名探测剔除
  for (const n of EXPERT_TOOLS_DENY_LIST) assert.ok(specs[0].toolFilter.deny.includes(n), `递归防护 ${n} 永不放宽`)
})

test('T15 #19 档案 mcp 白名单：非白名单 server 的 mcp__* 工具进 deny，白名单 server 工具不收；#17 联动剪除', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'mcp')
  const schemaNames = ['bash', 'mcp__serverA__t1', 'mcp__serverA__t2', 'mcp__serverB__t2']
  const registry = new Set(schemaNames)
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry, schemaNames, capabilities: {} })
  registerExpertTools(ctx, {
    dst: f.dst,
    autoClaimCwd: f.root,
    profilesPaths: { homePath: f.homePath, projectPath: f.projectPath },
    getExpertContentImpl: () => ({ content: '<!-- tools: mcp__serverB__t2 -->\nB server 指引。\n<!-- /tools -->\n\n<!-- tools: mcp__serverA__t1 -->\nA server 指引。\n<!-- /tools -->' }),
  })
  f.writeProfiles({ 测试专家: { mcp: ['serverA'] } })
  await summonProfileExpert(descriptors)
  assert.ok(specs[0].toolFilter.deny.includes('mcp__serverB__t2'))
  assert.ok(!specs[0].toolFilter.deny.includes('mcp__serverA__t1'))
  assert.ok(!specs[0].toolFilter.deny.includes('mcp__serverA__t2'))
  assert.ok(!specs[0].toolFilter.deny.includes('bash'), '非 mcp 工具不受 mcp 白名单影响')
  assert.ok(!specs[0].persona.includes('B server 指引'), '被白名单挡掉的 mcp 工具 guidance 段联动剪除（#17）')
  assert.ok(specs[0].persona.includes('A server 指引'))
})

test('T15 #19 档案 mcp 白名单在无工具枚举面（旧代宿主）下降级可见不生效；skills 白名单注入提示级约束行', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'mcp-no-seam')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry: new Set(['bash', ...EXPERT_TOOLS_DENY_LIST]) }) // 无 schemas()；探测面须含递归防护名（未注册名会被既有探测纪律剔除）
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { mcp: ['serverA'], skills: ['expert-orchestration', 'trim-cli'] } })
  await summonProfileExpert(descriptors)
  assert.ok(!specs[0].toolFilter.deny.some((n) => n.startsWith('mcp__')), '无枚举面不得猜 deny 名（restrict 对未知名 fail-fast）')
  for (const n of EXPERT_TOOLS_DENY_LIST) assert.ok(specs[0].toolFilter.deny.includes(n), n) // 递归防护照常
  assert.ok(specs[0].persona.includes('【专家档案约束】可用技能白名单：expert-orchestration、trim-cli；白名单之外的技能一律不要调用。'))
})

test('T15 #19 档案 DSH_EXPERT_PROFILES=0 整体关闭（排障开关沿 DSH_EXPERT_RESUME 惯例）', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'killswitch')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A', skills: ['a'] } })
  process.env.DSH_EXPERT_PROFILES = '0'
  try {
    await summonProfileExpert(descriptors)
    assert.ok(!('agentOptions' in specs[0]))
    assert.ok(!specs[0].persona.includes('专家档案约束'))
  } finally {
    delete process.env.DSH_EXPERT_PROFILES
  }
})

test('T15 #19 档案未知字段告警忽略、非法字段字段级丢弃、合法字段照常生效', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 'unknownfield')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A', typoField: 'x', tools: { allow: '不是数组' } } })
  await summonProfileExpert(descriptors)
  assert.equal(specs[0].agentOptions?.model, 'model-A') // 合法字段照常生效
  assert.ok(!('allow' in specs[0].toolFilter), '非法 allow 不得进入 toolFilter')
})

test('T15 #19 双层级覆盖：同名专家项目层覆盖全局层；全局层独有条目保留', () => {
  const root = mkdtempSync(join(tmpdir(), 't15-layers-'))
  try {
    const homePath = join(root, 'home', EXPERT_PROFILES_FILENAME)
    const projectPath = join(root, 'ws', '.dsh', EXPERT_PROFILES_FILENAME)
    mkdirSync(dirname(homePath), { recursive: true })
    mkdirSync(dirname(projectPath), { recursive: true })
    writeFileSync(homePath, JSON.stringify({ experts: { 甲: { model: 'global-A' }, 乙: { model: 'global-B' } } }))
    writeFileSync(projectPath, JSON.stringify({ experts: { 甲: { model: 'project-A' } } }))
    const merged = loadExpertProfiles({ homePath, projectPath })
    assert.equal(merged['甲'].model, 'project-A') // 项目层覆盖
    assert.equal(merged['乙'].model, 'global-B') // 全局层独有保留
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('T15 #19 档案加载容错：文件缺失静默（正常态零告警零变化）、JSON 损坏整层跳过、坏条目跳过不炸', () => {
  const root = mkdtempSync(join(tmpdir(), 't15-tolerant-'))
  try {
    const homePath = join(root, 'home', EXPERT_PROFILES_FILENAME)
    const projectPath = join(root, 'ws', '.dsh', EXPERT_PROFILES_FILENAME)
    // 两层均缺失 → {} 且零告警（正常态）
    let warned = []
    assert.deepEqual(loadExpertProfiles({ homePath, projectPath }, (m) => warned.push(m)), {})
    assert.deepEqual(warned, [])
    // 损坏层 → 告警 + 该层跳过，另一层照常
    mkdirSync(dirname(homePath), { recursive: true })
    writeFileSync(homePath, '{broken json')
    mkdirSync(dirname(projectPath), { recursive: true })
    writeFileSync(projectPath, JSON.stringify({ experts: { 测试专家: { model: 'm' }, 坏专家: '不是对象' } }))
    warned = []
    const merged = loadExpertProfiles({ homePath, projectPath }, (m) => warned.push(m))
    assert.equal(merged['测试专家'].model, 'm') // 好条目照常（全局层损坏被跳过，项目层生效）
    assert.ok(!merged['坏专家'])
    assert.ok(warned.some((m) => m.includes('JSON 损坏')), warned)
    assert.ok(warned.some((m) => m.includes('坏专家')), warned)
    // 路径解析约定：全局层随 DSH_HOME、项目层锚 cwd
    assert.equal(globalProfilesPath({ DSH_HOME: '/x' }), join('/x', EXPERT_PROFILES_FILENAME))
    assert.equal(projectProfilesPath('/ws'), join('/ws', '.dsh', EXPERT_PROFILES_FILENAME))
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('T15 #19 parseExpertProfile 字段级校验与 profileForExpert 归一命中', () => {
  const warns = []
  const warn = (m) => warns.push(m)
  const p = parseExpertProfile({ model: ' m-1 ', tools: { allow: ['a'], deny: ['b'] }, skills: ['s1'], mcp: ['srv'], future: 1 }, warn)
  assert.deepEqual(p.profile, { model: 'm-1', tools: { allow: ['a'], deny: ['b'] }, skills: ['s1'], mcp: ['srv'] })
  assert.ok(warns.some((m) => m.includes('future')), '未知字段告警')
  // 全字段非法 → 无档案（null）
  assert.equal(parseExpertProfile({ model: '  ' }, warn).profile, null)
  assert.equal(parseExpertProfile('不是对象', warn).ok, false)
  assert.equal(parseExpertProfile({ skills: [] }, warn).profile, null, '空数组视同未配置')
  assert.deepEqual(EXPERT_PROFILE_FIELDS, ['model', 'tools', 'skills', 'mcp', 'effort']) // T26 #22 新增 effort 字段
  // profileForExpert：精确 → 归一 → 未命中
  const profiles = loadExpertProfiles({})
  assert.equal(profileForExpert({ 后端工程师: { model: 'm' } }, '后端工程师').model, 'm')
  assert.equal(profileForExpert({ 'backend-engineer': { model: 'm' } }, 'Backend-Engineer ').model, 'm')
  assert.equal(profileForExpert(profiles, ' nobody '), null)
  // 排障开关语义
  assert.equal(profilesEnabled({ DSH_EXPERT_PROFILES: '0' }), false)
  assert.equal(profilesEnabled({ DSH_EXPERT_PROFILES: '' }), false)
  assert.equal(profilesEnabled({}), true)
  assert.equal(profilesEnabled({ DSH_EXPERT_PROFILES: '1' }), true)
})

test('T15 #17 纯函数：无标记逐字节原样；开段无收尾 fail-safe 不剪；剪除后折叠多余空行', () => {
  const plain = 'A\n\nB\n<!-- tools: bash --> 未配对标记保持原文'
  assert.equal(pruneUnavailableToolSections(plain, () => false), plain, '无配对段 fail-safe 不剪')
  assert.deepEqual(parseToolGuidanceSections('<!-- tools:a --><!-- tools:b -->x<!-- /tools -->').length, 1, '不支持嵌套：开段配到首个收尾')
  assert.equal(pruneUnavailableToolSections(123, () => true), 123, '非字符串原样')
  const withGaps = 'A\n\n\n<!-- tools: bash -->\n段。\n<!-- /tools -->\n\n\nB'
  const out = pruneUnavailableToolSections(withGaps, () => false)
  assert.ok(!out.includes('段。'))
  assert.ok(!/\n{3,}/.test(out), '剪除后折叠多余空行')
  assert.equal(pruneUnavailableToolSections(withGaps, () => true), withGaps, '零剪除逐字节原样')
  // 组装面次序：剪除发生在 sanitize 之后、splitPersona 之前（methods 指针尾行不受影响）
  const marked = '<!-- tools: bash -->\nX 指引。\n<!-- /tools -->\n\n正文<!-- methods-cut -->'
  const prunedPersona = pruneUnavailableToolSections(sanitizePersona(marked), () => false)
  assert.ok(!prunedPersona.includes('X 指引。'))
  assert.equal(splitPersona('/d', prunedPersona, null), prunedPersona)
})

test('T15 resolveProfileEffect 纯函数：null 档案→null；deny 命中/allow 缺名/未注册/探测异常的可见性判定', () => {
  assert.equal(resolveProfileEffect({}, null), null)
  const registry = new Set(['read', 'bash', ...EXPERT_TOOLS_DENY_LIST]) // 探测面含递归防护名：未注册名本就被既有探测纪律剔除
  const ctx = { tools: { get: (n) => (registry.has(n) ? {} : undefined) } }
  const eff = resolveProfileEffect(ctx, { tools: { deny: ['bash'] } })
  assert.deepEqual(eff.toolFilter.deny, [...EXPERT_TOOLS_DENY_LIST, 'bash'])
  assert.equal(eff.isToolAvailable('bash'), false) // deny 命中
  assert.equal(eff.isToolAvailable('read'), true) // 已注册
  assert.equal(eff.isToolAvailable('ghost'), false) // 未注册不可见
  assert.equal(eff.isToolAvailable('summon_expert'), false) // 递归防护恒不可见
  // allow 存在：不在 allow 即不可见
  const effAllow = resolveProfileEffect(ctx, { tools: { allow: ['read'] } })
  assert.equal(effAllow.isToolAvailable('read'), true)
  assert.equal(effAllow.isToolAvailable('bash'), false)
  // 探测 API 缺失：非 deny 名按可见（fail-safe 宁留勿删）
  const effNoProbe = resolveProfileEffect({}, { tools: { deny: ['bash'] } })
  assert.equal(effNoProbe.isToolAvailable('ghost'), true)
  // expandMcpWhitelistDeny：无枚举面 → null（降级可见）；空名单 → []
  assert.equal(expandMcpWhitelistDeny({}, ['srv']), null)
  assert.deepEqual(expandMcpWhitelistDeny(ctx, []), [])
  // 0.3/0.4 宿主移除 tools.schemas()、改用 tools.getAll()：白名单展开仍须生效
  const getAllCtx = { tools: { getAll: () => [
    { name: 'mcp__alpha__search' }, { name: 'mcp__beta__write' }, { name: 'read' },
  ] } }
  assert.deepEqual(expandMcpWhitelistDeny(getAllCtx, ['alpha']), ['mcp__beta__write'])
  // schemas() 异常但 getAll() 可用 → 回退 getAll；两者都异常/缺失 → null
  assert.deepEqual(expandMcpWhitelistDeny({ tools: {
    schemas: () => { throw new Error('boom') },
    getAll: () => [{ name: 'mcp__beta__write' }],
  } }, ['alpha']), ['mcp__beta__write'])
  assert.equal(expandMcpWhitelistDeny({ tools: {
    schemas: () => { throw new Error('boom') },
    getAll: () => { throw new Error('boom') },
  } }, ['alpha']), null)
  // withProfileConstraints：无 skills 原样
  assert.equal(withProfileConstraints('p', {}), 'p')
  assert.equal(withProfileConstraints('p', null), 'p')
})

test('T34 修复 E2E（真实 Top-5 persona 消费方视角）：有效 method + methods-cut persona + skills 档案 → 约束行幸存于最终 persona 尾部', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 't34-cut')
  // 真实随包 Top-5 persona（code-reviewer，含 frontmatter method 键 + <!-- methods-cut --> 标记）
  // 与真实 method 文件按部署形态落进 tmp dst（splitPersona 只认 <dst>/expert-methods/ 下文件）。
  const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
  const rawPersona = readFileSync(join(repoRoot, 'skills', 'expert-orchestration', 'experts', 'code-reviewer.md'), 'utf8')
  const methodRel = extractPersonaMethod(rawPersona)
  assert.equal(methodRel, 'expert-methods/code-reviewer.md')
  mkdirSync(dirname(join(f.dst, methodRel)), { recursive: true })
  copyFileSync(join(repoRoot, methodRel), join(f.dst, methodRel))
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry: new Set(['bash', ...EXPERT_TOOLS_DENY_LIST]) })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: rawPersona }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { skills: ['expert-orchestration', 'trim-cli'] } })
  await summonProfileExpert(descriptors)
  const persona = specs[0].persona
  const constraint = '【专家档案约束】可用技能白名单：expert-orchestration、trim-cli；白名单之外的技能一律不要调用。'
  // T34 缺陷现场回归：旧实现在 splitPersona 之前注入，约束行随标记之后内容被静默丢弃。
  assert.ok(persona.endsWith(constraint), '约束行必须落在最终 persona 尾部（消费方：宿主 start payload 的 persona 末行）')
  const pointerIdx = persona.indexOf('领域方法论全文在 ')
  assert.ok(pointerIdx !== -1, 'methods-cut 分层真实生效（瘦 persona + method 指针行）')
  assert.ok(pointerIdx < persona.indexOf('【专家档案约束】'), '次序：method 指针行在前、档案约束行最后')
  assert.ok(persona.includes('你是资深代码审查专家'), '标记前瘦 persona 正文保留')
  assert.ok(!persona.includes('<!-- methods-cut -->'), '标记本体不进 persona')
  assert.ok(persona.includes(`领域方法论全文在 ${join(f.dst, methodRel)}`), 'method 指针指向本次 dst 内 method 文件')
})

test('T34 修复回归（合成分层 persona）：无档案=P2 既有行为逐字节；有 skills 档案=分层照常 + 约束行尾部幸存', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 't34-regress')
  const raw = '---\nname: 测试专家\nmethod: expert-methods/plan.md\n---\n\n核心规则\n<!-- methods-cut -->\n深读区清单（不应注入）'
  mkdirSync(join(f.dst, 'expert-methods'), { recursive: true })
  writeFileSync(join(f.dst, 'expert-methods', 'plan.md'), '# 方法论全文')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry: new Set(EXPERT_TOOLS_DENY_LIST) })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: raw }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  // ① 无档案：P2 方法论分层既有行为逐字节不变，无约束行（档案面零变化）
  await summonProfileExpert(descriptors)
  assert.equal(
    specs[0].persona,
    `核心规则\n\n领域方法论全文在 ${join(f.dst, 'expert-methods/plan.md')}，任务复杂或触及清单场景时先 read 再动手`,
    '无档案 = P2 分层既有输出逐字节（无档案约束行、无其他变换）',
  )
  // ② skills 档案：深读区仍被分层截掉、指针行保留，约束行追加在最终 persona 尾部
  f.writeProfiles({ 测试专家: { skills: ['trim-cli'] } })
  await summonProfileExpert(descriptors)
  const p = specs[1].persona
  assert.ok(!p.includes('深读区清单'), '分层截断语义不被档案注入改变')
  assert.ok(p.includes(`领域方法论全文在 ${join(f.dst, 'expert-methods/plan.md')}`), 'method 指针行保留')
  assert.ok(p.endsWith('【专家档案约束】可用技能白名单：trim-cli；白名单之外的技能一律不要调用。'), '约束行幸存于最终尾部')
})

test('T34 备忘(a) E2E：tools.allow=[] 空数组 fail-closed——toolFilter.allow 键在且为空（不缺省放宽），全部工具段被剪', async (t) => {
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 't34-emptyallow')
  const registry = new Set(['read', 'bash', ...EXPERT_TOOLS_DENY_LIST])
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry })
  registerExpertTools(ctx, {
    dst: f.dst,
    autoClaimCwd: f.root,
    profilesPaths: { homePath: f.homePath, projectPath: f.projectPath },
    getExpertContentImpl: () => ({ content: '正文\n\n<!-- tools: bash -->\nbash 指引。\n<!-- /tools -->\n\n<!-- tools: read -->\nread 指引。\n<!-- /tools -->' }),
  })
  f.writeProfiles({ 测试专家: { tools: { allow: [] } } })
  await summonProfileExpert(descriptors)
  assert.ok('allow' in specs[0].toolFilter, 'allow 键必须存在——缺键语义是无白名单（全放行），与 fail-closed 相反')
  assert.deepEqual(specs[0].toolFilter.allow, [], '空 allow 原样传空（解析层 nameList([]) 直通）')
  for (const n of EXPERT_TOOLS_DENY_LIST) assert.ok(specs[0].toolFilter.deny.includes(n), `递归防护 ${n} 照常`)
  assert.ok(
    !specs[0].persona.includes('bash 指引。') && !specs[0].persona.includes('read 指引。'),
    '消费面 fail-closed：点名工具全部不可见 → guidance 段全剪（#17 联动）',
  )
  assert.ok(specs[0].persona.includes('正文'), '段外正文不受影响')
})

// ── T2（gh-issues-1-2 追问）：档案键别名反查 summon 全链 E2E ─────────────────
test('T2 E2E：档案键 后端工程师/软件架构师/backend-engineer 三形态命中；groups members 中文归组同缝；查不到=title 缺失=现状零变化', async (t) => {
  guardProfilesEnv(t)
  guardT26Env(t)
  const f = makeProfileFixture(t, 't2-alias-reverse')
  const rosterPath = join(f.dst, 'expert-sources', 'merged', 'roster.json')
  const aliasesPath = join(f.dst, 'skills', 'expert-orchestration', 'roster-aliases.json')
  mkdirSync(join(f.dst, 'skills', 'expert-orchestration'), { recursive: true })
  const writeRoster = (withTitles) => writeFileSync(rosterPath, JSON.stringify({
    core: [
      withTitles
        ? { source: 'bundled-core', file: 'be.md', name: 'backend-engineer', title: '后端工程师' }
        : { source: 'bundled-core', file: 'be.md', name: 'backend-engineer' },
      { source: 'agency-agents-zh', file: 'engineering/engineering-software-architect.md', name: '软件架构师', title: '软件架构师' },
    ],
  }))
  const writeAliases = () => writeFileSync(aliasesPath, JSON.stringify({
    aliases: { '软件架构师': { source: 'agency-agents-zh', path: 'engineering/engineering-software-architect.md', nativeName: '软件架构师', match: 'exact' } },
  }))
  writeRoster(true)
  writeAliases()
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities: { agentOptions: true } })
  registerExpertTools(ctx, {
    dst: f.dst,
    autoClaimCwd: f.root,
    profilesPaths: { homePath: f.homePath, projectPath: f.projectPath },
    getExpertContentImpl: () => ({ content: 'persona 正文' }),
  })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const summonAs = async (name) => {
    const at = specs.length
    await summon.execute({ expert: name, task: '任务' }, { agent: {} })
    return specs[at]
  }
  // ① 三形态档案键：中文 title 键 ↔ 原生名查询（title 反查）；zh 原生名键直查；
  //    中文显示名 summon（title 解析）与英文 id summon 命中同一档案键
  f.writeProfiles({ '后端工程师': { model: 'm-be' }, '软件架构师': { model: 'm-arch' } })
  assert.equal((await summonAs('backend-engineer')).agentOptions?.model, 'm-be', '英文 id summon → 中文 title 档案键命中')
  assert.equal((await summonAs('后端工程师')).agentOptions?.model, 'm-be', '中文 title summon → 同一档案键（与 ① 逐字节同缝）')
  assert.equal((await summonAs('软件架构师')).agentOptions?.model, 'm-arch', 'zh 原生名（alias 表 exact 键）档案键命中')
  // ② groups members 中文归组同缝生效（组层 resolveExpertModel 经同一反查器）
  //    （writeProfiles 帮手只承载 experts 面，groups 面直接写原始文档）
  writeFileSync(f.projectPath, JSON.stringify({
    experts: {},
    groups: { 后端组: { model: 'grp-be', members: ['后端工程师'] }, 架构组: { model: 'grp-arch', members: ['软件架构师'] } },
  }, null, 2))
  assert.equal((await summonAs('backend-engineer')).agentOptions?.model, 'grp-be', 'members 中文 title 归组 → 原生名 summon 命中组层')
  assert.equal((await summonAs('后端工程师')).agentOptions?.model, 'grp-be', '中文 summon 同缝命中组层')
  assert.equal((await summonAs('软件架构师')).agentOptions?.model, 'grp-arch', 'members zh 原生名（alias 反查）归组命中')
  // ③ 查不到 → 现状零变化：花名册条目无 title（title 反查无源）→ 无档案面输出
  writeRoster(false)
  f.writeProfiles({ '后端工程师': { model: 'm-be' } })
  const bare = await summonAs('backend-engineer')
  assert.ok(!('agentOptions' in bare), 'title 缺失 → 反查不命中 → 无 agentOptions 键（现状行为）')
  // ④ title 恢复后同缝恢复命中（证明 ③ 的未命中确由 title 反查缺源驱动）
  writeRoster(true)
  assert.equal((await summonAs('backend-engineer')).agentOptions?.model, 'm-be')
})

// ═══════════════════════════════════════════════════════════════════════════
// T26（v2.8 M8-2）：#21 origin chain 递归防护 + #22 四小门禁
// （工件归属门禁 + 振荡检测 + effort 预检 + per-cwd 写锁，各自 <200 行）
// 验收对照：WP-7 (c) A→B→A 链拒绝且报错含链路；(d) 同 cwd 双专家并发写被拒而非排队；
// (e) 振荡 N 次来回后告警；deny 列表与宿主 restrictableNames 动态求交有单测。
// 递归链/写锁用例按独立消费方视角构造：真实子进程 + 独立 cwd fixture（避免工具自测
// 自指断言盲区）；A→B→A 链以三个真实嵌套 summon 形态（每个 hop 一个真实 node 子进程）模拟。
// ═══════════════════════════════════════════════════════════════════════════
import { hostRestrictableNames } from '../lib/tools.js' // T26 求交（filterRestrictableTools 已在上文导入）
import {
  checkOriginChain,
  extendOriginChain,
  normalizeCwdAnchor,
  originChainDepth,
  originChainEnabled,
  parseOriginChain,
  renderOriginChain,
  renderOriginChainMarker,
} from '../lib/origin-chain.js'
import { acquireCwdWriteLock, cwdLockEnabled, LOCK_DIRNAME } from '../lib/cwd-lock.js'
import {
  alternationRunLength,
  createOscillationDetector,
  oscillationEnabled,
  oscillationRoundTrips,
  oscillationThreshold,
} from '../lib/oscillation.js'
import { preflightEffort } from '../lib/effort-preflight.js'

/** T26 用例的进程级环境守卫：四个门禁开关 + 振荡阈值，防部署环境残留污染断言。 */
const guardT26Env = (t, { keepCwdLock } = {}) => {
  const keys = ['DSH_EXPERT_ORIGIN_CHAIN', 'DSH_EXPERT_OSCILLATION', 'DSH_EXPERT_OSCILLATION_N', 'DSH_EXPERT_EFFORT']
  if (!keepCwdLock) keys.push('DSH_EXPERT_CWD_LOCK')
  const saved = {}
  for (const k of keys) {
    saved[k] = process.env[k]
    delete process.env[k]
  }
  t.after(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
  })
}

/** T26 summon 夹具：双专家花名册（甲/乙）+ start spec 捕获。 */
const makeT26Fixture = (t, label, { capabilities = {} } = {}) => {
  const f = makeProfileFixture(t, label)
  writeFileSync(join(f.dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({
    core: [
      { source: 'bundled-core', file: 'a.md', name: '甲' },
      { source: 'bundled-core', file: 'b.md', name: '乙' },
    ],
  }))
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ capabilities })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  return { ...f, specs, summon }
}

test('T26 origin-chain 纯函数：无标记字节保真/解析/多标记取末/坏标记 fail-open/延伸与重复对/深度推导/渲染往返', (t) => {
  guardT26Env(t)
  // 无标记：text 逐字节原样
  const raw = '任务书正文\n\n第二行  \n'
  const p0 = parseOriginChain(raw)
  assert.deepEqual(p0.chain, [])
  assert.equal(p0.text, raw, '无标记任务书逐字节零扰动')
  // 有标记：解析 + 剥除
  const chain = [{ n: '甲', c: '/w/1' }, { n: '乙', c: '/w/1' }]
  const withMark = `正文\n\n${renderOriginChainMarker(chain)}`
  const p1 = parseOriginChain(withMark)
  assert.deepEqual(p1.chain, chain)
  assert.equal(p1.text, '正文')
  // 多标记取末（最后者最权威）
  const p2 = parseOriginChain(`${renderOriginChainMarker([{ n: 'X', c: '/a' }])}\n中段\n${renderOriginChainMarker(chain)}`)
  assert.deepEqual(p2.chain, chain)
  // 坏标记（有闭合括号但 JSON 断裂）：warn + 按无链 + 标记行仍剥除（不随出站漂流）
  const warns = []
  const p3 = parseOriginChain('正文\n<!-- origin-chain: [{"n":"甲",}] -->', { warn: (m) => warns.push(m) })
  assert.deepEqual(p3.chain, [])
  assert.ok(warns.some((m) => m.includes('解析失败')))
  assert.equal(p3.text, '正文')
  assert.ok(!p3.text.includes('origin-chain'))
  // 未闭合的伪标记（正则不命中）：按普通文本透传（零扰动）
  const warns2 = []
  const p3b = parseOriginChain('正文\n<!-- origin-chain: [{"n":"甲", -->', { warn: (m) => warns2.push(m) })
  assert.deepEqual(p3b.chain, [])
  assert.deepEqual(warns2, [], '未闭合形态不告警（不命中标记正则）')
  assert.ok(p3b.text.includes('origin-chain'), '透传不剥除')
  // hop 形状非法（缺 c）：同样 fail-open
  const p4 = parseOriginChain(renderOriginChainMarker([{ n: '甲' }]), { warn: (m) => warns.push(m) })
  assert.deepEqual(p4.chain, [])
  // 延伸与重复对：无重复 → 延伸；重复对 → ok:false + cycle
  const e1 = extendOriginChain([{ n: '甲', c: '/w' }], { n: '乙', c: '/w' })
  assert.equal(e1.ok, true)
  assert.deepEqual(e1.chain, [{ n: '甲', c: '/w' }, { n: '乙', c: '/w' }])
  const e2 = extendOriginChain([{ n: '甲', c: '/w' }, { n: '乙', c: '/w' }], { n: '甲', c: '/w' })
  assert.equal(e2.ok, false)
  assert.deepEqual(e2.cycle, { n: '甲', c: '/w' })
  // 同名不同 cwd / 同 cwd 不同名：均不构成重复对（(n,c) 二元组判据）
  assert.equal(extendOriginChain([{ n: '甲', c: '/w1' }], { n: '甲', c: '/w2' }).ok, true)
  assert.equal(extendOriginChain([{ n: '甲', c: '/w' }], { n: '乙', c: '/w' }).ok, true)
  // 深度由链长推导（无独立计数字段）
  assert.equal(originChainDepth([]), 0)
  assert.equal(originChainDepth(e1.chain), 2)
  assert.equal(originChainDepth([...e1.chain, { n: '甲', c: '/w' }]), 3)
  // 渲染（报错含链路本身）与标记行往返
  assert.equal(renderOriginChain(e1.chain), '甲@/w → 乙@/w')
  assert.deepEqual(parseOriginChain(`x\n${renderOriginChainMarker(e1.chain)}`).chain, e1.chain)
  // cwd 归一：realpath 失败回退原值
  assert.equal(normalizeCwdAnchor('/nonexistent-t26-anchor-xyz'), '/nonexistent-t26-anchor-xyz')
  assert.equal(normalizeCwdAnchor(process.cwd()), realpathSync(process.cwd()))
})

test('T26 origin-chain 开关：DSH_EXPERT_ORIGIN_CHAIN 仅 0/空串关闭（沿既有惯例）', () => {
  assert.equal(originChainEnabled({}), true)
  assert.equal(originChainEnabled({ DSH_EXPERT_ORIGIN_CHAIN: '1' }), true)
  assert.equal(originChainEnabled({ DSH_EXPERT_ORIGIN_CHAIN: '0' }), false)
  assert.equal(originChainEnabled({ DSH_EXPERT_ORIGIN_CHAIN: '' }), false)
})

test('T26 #21 (c) 进程内单元：A→B→A 链拒绝且报错含链路本身；自召唤（A→A）同样拒绝', async (t) => {
  guardT26Env(t)
  const f = makeT26Fixture(t, 'chain-unit')
  // hop1：编排者召唤 甲 → 任务书尾部出现单跳标记行
  {
    await f.summon.execute({ expert: '甲', task: '顶层任务书' }, { agent: {} })
    const book1 = f.specs[0].prompt[0].text
    const lines1 = book1.split('\n')
    assert.ok(lines1[lines1.length - 1].startsWith('<!-- origin-chain: '), '标记行收尾')
    assert.ok(book1.includes('"n":"甲"'), '标记含专家名')
    assert.ok(book1.includes('顶层任务书'), '任务正文保留')
    const parsed = parseOriginChain(book1)
    assert.equal(parsed.chain.length, 1)
    assert.equal(parsed.chain[0].n, '甲')
    assert.equal(parsed.chain[0].c, realpathSync(f.root))
  }
  // hop2：甲（承书）召唤 乙，任务书携带收到的标记行（§5 复制约定）→ 新标记 [甲,乙]
  const book1 = f.specs[0].prompt[0].text
  await f.summon.execute({ expert: '乙', task: book1 }, { agent: {} })
  const book2 = f.specs[1].prompt[0].text
  const chain2 = parseOriginChain(book2).chain
  assert.deepEqual(chain2.map((h) => h.n), ['甲', '乙'])
  assert.ok(chain2.every((h) => h.c === realpathSync(f.root)), '同工作区每跳 cwd 一致')
  assert.equal((book2.match(/origin-chain/g) ?? []).length, 1, '旧标记行被剥除，出站只留单一新标记')
  // hop3：乙 召唤 甲（A→B→A）→ 拒绝且报错含整链
  await assert.rejects(
    () => f.summon.execute({ expert: '甲', task: book2 }, { agent: {} }),
    (error) => {
      const msg = String(error?.message ?? error)
      assert.ok(msg.includes('环路拒绝'), msg)
      assert.ok(msg.includes('甲@' + realpathSync(f.root)), '报错含链路首跳')
      assert.ok(msg.includes(`甲@${realpathSync(f.root)} → 乙@${realpathSync(f.root)} → 甲@${realpathSync(f.root)}`), '报错含链路本身（验收 (c)）')
      assert.ok(msg.includes('深度由链长推导：3'), '深度=链长')
      return true
    },
  )
  // 自召唤：甲 收到单跳书再召唤 甲 → 立即拒绝
  await assert.rejects(() => f.summon.execute({ expert: '甲', task: book1 }, { agent: {} }), /环路拒绝/)
})

test('T26 #21 开关关闭：任务书逐字节回到既有行为（不剥标记、不追加、不拒绝）', async (t) => {
  guardT26Env(t)
  process.env.DSH_EXPERT_ORIGIN_CHAIN = '0'
  const f = makeT26Fixture(t, 'chain-off')
  const incoming = `顶层任务书\n${renderOriginChainMarker([{ n: '甲', c: '/w' }])}`
  await f.summon.execute({ expert: '甲', task: incoming }, { agent: {} })
  const expected = withLessonHint(incoming, '甲', null)
  assert.equal(f.specs[0].prompt[0].text, expected, 'DSH_EXPERT_ORIGIN_CHAIN=0 下 prompt 逐字节=既有行为')
  // 关闭时环链也放行（不解析不拒绝）
  const loopBook = `书\n${renderOriginChainMarker([{ n: '甲', c: realpathSync(f.root) }, { n: '乙', c: realpathSync(f.root) }])}`
  await f.summon.execute({ expert: '甲', task: loopBook }, { agent: {} })
  assert.equal(f.specs[1].prompt[0].text, withLessonHint(loopBook, '甲', null))
})

test('T26 #21 实验对照基线：默认开启时 prompt = 既有 payload + 单行链标记（经验提示在前、标记收尾）', async (t) => {
  guardT26Env(t)
  const f = makeT26Fixture(t, 'chain-baseline')
  await f.summon.execute({ expert: '甲', task: '正文A' }, { agent: {} })
  const text = f.specs[0].prompt[0].text
  const lines = text.split('\n')
  assert.ok(lines[lines.length - 1].startsWith('<!-- origin-chain: '), '末行=链标记行')
  assert.ok(text.startsWith('正文A'), '正文在前')
})

test('T26 restrictableNames 动态求交（验收单测）：schemas 枚举面批量求交 / 空枚举与异常回退逐名探测 / 双缺原样传递', async (t) => {
  guardT26Env(t)
  const warns = []
  const originalWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  t.after(() => { console.warn = originalWarn })
  // ① schemas 枚举面：deny 与宿主可 restrict 名单动态求交，未知名剔除并告警
  //   （dsh-expert-293 T1 注：get mock 修正为反映同一注册表——真实宿主插件 ctx 对
  //   preset 作用域名 get() 也返回 undefined，恒返回 {} 会把未注册名误判为已注册）
  const ctxSchemas = {
    tools: {
      schemas: () => [{ name: 'summon_expert' }, { name: 'bash' }],
      get: (n) => (['summon_expert', 'bash'].includes(n) ? {} : undefined),
    },
  }
  assert.deepEqual(hostRestrictableNames(ctxSchemas), { mode: 'schemas', names: ['summon_expert', 'bash'] })
  assert.deepEqual(
    filterRestrictableTools(ctxSchemas, ['summon_expert', 'subagent', 'bash']),
    ['summon_expert', 'bash'],
  )
  assert.ok(warns.some((m) => m.includes('subagent')), '未注册名剔除有告警')
  // ② schemas 空枚举 → fail-safe 回退逐名探测（绝不把 deny 清成空集）
  const ctxEmptySchemas = { tools: { schemas: () => [], get: (n) => (n === 'summon_expert' ? {} : undefined) } }
  assert.deepEqual(hostRestrictableNames(ctxEmptySchemas).mode, 'probe')
  assert.deepEqual(filterRestrictableTools(ctxEmptySchemas, ['summon_expert', 'workflow']), ['summon_expert'])
  // ③ schemas 抛异常 → 回退探测
  const ctxThrowSchemas = { tools: { schemas: () => { throw new Error('boom') }, get: (n) => (n === 'summon_expert' ? {} : undefined) } }
  assert.deepEqual(hostRestrictableNames(ctxThrowSchemas).mode, 'probe')
  assert.deepEqual(filterRestrictableTools(ctxThrowSchemas, ['summon_expert']), ['summon_expert'])
  // ④ 双缺（无 schemas 无 get）→ 原样传递（退回宿主报错）
  assert.deepEqual(hostRestrictableNames({ tools: {} }).mode, 'none')
  assert.deepEqual(filterRestrictableTools({ tools: {} }, ['a', 'b']), ['a', 'b'])
  // ⑤ summon 全链：schemas 面下 toolFilter.deny 同样剔除未注册名（T9 缺陷 A 的枚举面变体）
  const f = makeT26Fixture(t, 'restrict-schemas')
  // 重建 ctx 携带 schemas 枚举面
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ schemaNames: ['summon_expert', 'summon_experts', 'list_experts', 'bash'] })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'p' }), autoClaimCwd: f.root })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '甲', task: 'x' }, { agent: {} })
  assert.deepEqual(specs[0].toolFilter.deny, ['list_experts', 'summon_expert', 'summon_experts'])
})

test('dsh-expert-294 回炉 P0 主用例：deny 只传全局确证名→spawn 通过；「召唤者可见 ⊋ 子代理可 restrict」真机现场钉死', async (t) => {
  guardT26Env(t)
  const warns = []
  const originalWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  t.after(() => { console.warn = originalWarn })
  // 真机现场（0.2.1-alpha.2 重启后实测）：2.9.4 summon 派发即拒——
  // 「tools.restrict() names unknown global tool "subagent"」，其 known 清单含
  // subagent_fork/workflow/ralph/summon_expert 等、唯独没有 subagent。根因（源码
  // 行号级）：子代理 spawn 侧 restrict 校验集 = view(child).restrictableNames
  // （dsh-tools lib/index.js:2904）= 全局层 ∪ preset generation 层（view() 只把
  // inherited 计入，:2967-2970；own 层豁免，:2973-2976），而 2.9.4 的召唤者 scope
  // 视域面读 view(exec.agent).visible——它包含召唤者 own 层与更高祖先层的工具。
  // 「召唤者可见」与「子代理可 restrict」是两个集合，schemas/get 这条 seam 无法
  // 区分归属 → 探测只读全局视域（无参调用，dsh-tools lib/index.js:3021/:2994）。
  // mock 按宿主真实装配形状构造：schemas(scope)/get(name, scope) 为显式 scope 参数。
  const globalNames = ['list_experts', 'summon_expert', 'summon_experts', 'bash', 'read']
  const generationLayerNames = ['subagent_fork', 'workflow', 'ralph'] // preset generation 层（子代理链上、可 restrict，但全局面不可见）
  const summonerOnlyNames = ['subagent'] // 召唤者 own/更高祖先层（子代理链下，进 deny 即炸）
  const summonerVisible = [...new Set([...globalNames, ...generationLayerNames, ...summonerOnlyNames])]
  const summoner = { id: 'summoner-agent' }
  const view = (scope) => (scope === summoner ? summonerVisible : globalNames)
  const hostShapedTools = {
    schemas: (scope) => view(scope).map((name) => ({ name })),
    get: (n, scope) => (view(scope).includes(n) ? {} : undefined),
  }
  const ctx = { tools: hostShapedTools }
  // 单元：deny 收窄为全局确证子集（3 名召唤工具）。2.9.4 行为（scope 面确证即保留）
  // 会把 subagent/subagent_fork/workflow/ralph 一并放行 → 本断言在 2.9.4 下红。
  assert.deepEqual(
    filterRestrictableTools(ctx, EXPERT_TOOLS_DENY_LIST, 'deny'),
    ['list_experts', 'summon_expert', 'summon_experts'],
  )
  assert.ok(warns.some((m) => m.includes('subagent')), '召唤者可见但全局未注册名的剔除有 console.warn 可见')
  // 全链：summon 发射 toolFilter = deny-only（dsh-expert-296 T1 回退：2.9.5 的
  // allow 白名单视域出自插件 ctx 全局 schemas()，看不到 preset 组合层核心工具
  // （read/bash 等），白名单一发即遮蔽被召唤专家核心工作工具——allow 已退出派发
  // 路径）——deny 只含全局确证子集，宿主 restrict 校验集 ⊇ deny → spawn 不被拒。
  const f = makeT26Fixture(t, 'deny-global-only')
  const { descriptors, specs, ctx: summonCtx } = makeProfileSummonCtx({ registry: new Set(globalNames), schemaNames: globalNames })
  registerExpertTools(summonCtx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'p' }), autoClaimCwd: f.root })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  await summon.execute({ expert: '甲', task: 'x' }, { agent: summoner })
  assert.deepEqual(specs[0].toolFilter.deny, ['list_experts', 'summon_expert', 'summon_experts'], 'deny=3 名（全局层确证），spawn 不再被宿主 restrict 拒收')
  assert.ok(!('allow' in specs[0].toolFilter), 'dsh-expert-296 T1：allow 已退出派发路径——全局视域含核心工具（bash/read）也不发白名单，核心工具不再被遮蔽')
  assert.deepEqual(specs[0].toolFilter, { deny: ['list_experts', 'summon_expert', 'summon_experts'] }, '派发 toolFilter 形状钉死：仅 deny 键')
})

test('dsh-expert-294 回炉 P0：probe 面（无 schemas 缝）同纪律收窄；探测面收集恒为单一全局面', async (t) => {
  guardT26Env(t)
  // 宿主 dsh-tools 0.2.1-alpha.2 真实形状（lib/index.js:2994/:3021）：
  // get(name, scope)/schemas(scope) 的 scope 是**显式参数**，省略=全局视域。
  // 2.9.3 真机形状（get 面无参=全局视域）本就落在安全侧；2.9.4 加 scope 面后被
  // 召唤者 own/更高祖先层名字（subagent）炸穿。本用例钉死：probe 面与 schemas 面
  // 一致地只认全局视域，deny 收窄为 3 名召唤工具。
  const globalNames = ['list_experts', 'summon_expert', 'summon_experts', 'bash']
  const generationLayerNames = ['subagent_fork', 'workflow', 'ralph']
  const summonerVisible = [...new Set([...globalNames, ...generationLayerNames, 'subagent'])]
  const summoner = { id: 'summoner-agent' }
  const view = (scope) => (scope === summoner ? summonerVisible : globalNames)
  const hostShapedTools = {
    schemas: (scope) => view(scope).map((name) => ({ name })),
    get: (n, scope) => (view(scope).includes(n) ? {} : undefined),
  }
  // ① probe 面（仅 get）：get(name) 无参=全局视域 → 同样收窄为 3 名（2.9.3 真机形状）
  const probeCtx = { tools: { get: hostShapedTools.get } }
  assert.deepEqual(
    filterRestrictableTools(probeCtx, EXPERT_TOOLS_DENY_LIST, 'deny'),
    ['list_experts', 'summon_expert', 'summon_experts'],
  )
  // ② schemas 面同理（与 P0 主用例互为镜像：枚举缝/探测缝两条 seam 同纪律）
  assert.deepEqual(
    filterRestrictableTools({ tools: hostShapedTools }, EXPERT_TOOLS_DENY_LIST, 'deny'),
    ['list_experts', 'summon_expert', 'summon_experts'],
  )
  // ③ 探测面收集：恒为单一全局面（scope 面已剔除）；缝缺失 → 空面（调用方原样传递）
  assert.deepEqual(restrictProbeFaces({ tools: hostShapedTools }).map((f) => f.kind), ['schemas'])
  assert.deepEqual(restrictProbeFaces(probeCtx).map((f) => f.kind), ['get'])
  assert.deepEqual(restrictProbeFaces({ tools: {} }), [])
})

test('dsh-expert-294 回炉降级：宿主真未注册名收窄 + warn 可见；探测全异常保守保留；无探测缝原样传递', async (t) => {
  guardT26Env(t)
  const warns = []
  const originalWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  t.after(() => { console.warn = originalWarn })
  // ① 全链降级：宿主注册表缺 workflow/ralph（派生面未注册的降级态）→ deny 收窄至
  //    5 名、发射成功（restrict 不炸）；subagent/subagent_fork 在该部署的全局层 →
  //    留在 deny（dsh-expert-296 T1 后派发恒 deny-only，无 allow 白名单可发）。
  const known = ['list_experts', 'summon_expert', 'summon_experts', 'subagent', 'subagent_fork', 'bash']
  const f = makeT26Fixture(t, 'deny-degrade')
  const { descriptors, specs, ctx } = makeProfileSummonCtx({ registry: new Set(known), schemaNames: known })
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'p' }), autoClaimCwd: f.root })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const r = await summon.execute({ expert: '甲', task: 'x' }, { agent: {} }) // 不炸
  assert.equal(r.answer, 'ok')
  assert.deepEqual(specs[0].toolFilter.deny, EXPERT_TOOLS_DENY_LIST.filter((n) => n !== 'workflow' && n !== 'ralph'))
  assert.ok(!('allow' in specs[0].toolFilter), 'dsh-expert-296 T1：降级态同样 deny-only，不发 allow 白名单')
  assert.ok(warns.some((m) => m.includes('workflow')), '收窄名有 console.warn 可见')
  // ② 单元：探测面抛异常 → 保守保留（探测失败≠未注册，退回宿主裁决）
  const ctxThrow = { tools: { get: () => { throw new Error('boom') } } }
  assert.deepEqual(filterRestrictableTools(ctxThrow, EXPERT_TOOLS_DENY_LIST, 'deny'), [...EXPERT_TOOLS_DENY_LIST])
  // ③ 单元：无探测缝（schemas/get 双缺）→ 原样传递（退回宿主报错，不静默）
  assert.deepEqual(filterRestrictableTools({}, EXPERT_TOOLS_DENY_LIST, 'deny'), [...EXPERT_TOOLS_DENY_LIST])
})

test('dsh-expert-294 P1 buildRecursionAllowList（dsh-expert-296 T1 起停用，保留本体）：全局枚举−递归清单−run_code 动态求交；无枚举面/求交为空 → null 退回 deny-only', () => {
  // 语义钉死仅针对函数本体（已退出调用路径，供宿主子代理工具级遮蔽缝出现后复用，
  // 见 lib/tools.js 停用注）；派发路径已由上方全链用例钉死不含 allow。
  // ① schemas 枚举面：allow = 全局层注册名 − 递归防护清单 − run_code（动态枚举，勿硬编码全集）
  const allNames = ['bash', 'read', 'workflow', 'ralph', 'subagent', 'subagent_fork', 'list_experts', 'summon_expert', 'summon_experts', 'run_code']
  const ctxSchemas = { tools: { schemas: () => allNames.map((name) => ({ name })), get: (n) => (allNames.includes(n) ? {} : undefined) } }
  assert.deepEqual(buildRecursionAllowList(ctxSchemas), ['bash', 'read'])
  // ② schemas 空枚举/抛异常 → 降级 probe 模式 → null（枚举面不可用不做假修复）
  assert.equal(buildRecursionAllowList({ tools: { schemas: () => [], get: () => ({}) } }), null)
  assert.equal(buildRecursionAllowList({ tools: { schemas: () => { throw new Error('boom') }, get: () => ({}) } }), null)
  // ③ 双缺面 → null
  assert.equal(buildRecursionAllowList({ tools: {} }), null)
  // ④ 求交后为空（全局层只剩递归防护名）→ null：空 allow 在宿主 admits() 下把全部
  //    inherited 判为不可见（dsh-tools lib/index.js:2642-2645），绝不下发空 allow
  assert.equal(buildRecursionAllowList({ tools: { schemas: () => EXPERT_TOOLS_DENY_LIST.map((name) => ({ name })) } }), null)
  // ⑤ run_code 显式剔除：PTC 非原生模式下它在全局 visible 里（dsh-tools lib/index.js:2977），
  //    而 restrict() 对该名直接抛错（:2903）
  assert.equal(buildRecursionAllowList({ tools: { schemas: () => [{ name: 'run_code' }, { name: 'bash' }] } }).includes('run_code'), false)
})

test('dsh-expert-296 T1 resolveProfileEffect 回退：档案未配 tools.allow → deny-only（无 allow 键，核心工具不被遮蔽）；档案自带 allow 语义不变', () => {
  const globalNames = ['list_experts', 'summon_expert', 'summon_experts', 'bash', 'read']
  const ctx = { tools: { schemas: () => globalNames.map((name) => ({ name })), get: (n) => (globalNames.includes(n) ? {} : undefined) } }
  const eff = resolveProfileEffect(ctx, { tools: { deny: ['bash'] } })
  // dsh-expert-296 T1：递归防护 allow 已停用——枚举面可用也不发白名单（2.9.5 的
  // allow 视域看不到 preset 组合层核心工具，一发即遮蔽 read/bash 等）
  assert.ok(!('allow' in eff.toolFilter), '档案未配 tools.allow 时 toolFilter 不含 allow 键（deny-only）')
  assert.deepEqual(eff.toolFilter, { deny: ['list_experts', 'summon_expert', 'summon_experts', 'bash'] })
  assert.equal(eff.isToolAvailable('bash'), false, 'deny 命中优先：deny 拒收不受 allow 停用影响')
  assert.equal(eff.isToolAvailable('read'), true, '核心工具（档案 deny 未点名）保持可见，不被 allow 遮蔽')
  // 档案自带 tools.allow：既有 #19 语义不变（显式白名单仍下发并参与剪除）
  const effAllow = resolveProfileEffect(ctx, { tools: { allow: ['read'] } })
  assert.deepEqual(effAllow.toolFilter.allow, ['read'])
  // 无枚举面（旧代宿主）：deny-only（deny 仍按探测面收窄为已注册子集）
  const effProbe = resolveProfileEffect({ tools: { get: (n) => (globalNames.includes(n) ? {} : undefined) } }, { tools: { deny: ['bash'] } })
  assert.deepEqual(effProbe.toolFilter, { deny: ['list_experts', 'summon_expert', 'summon_experts', 'bash'] })
})

test('T26 per-cwd 写锁单元：获取/拒绝（含持有者与三条出路）/同专家重入计数/死持有者偷锁/readOnly 与开关', (t) => {
  guardT26Env(t)
  assert.equal(cwdLockEnabled({}), false, '默认关闭（opt-in：阻断型门禁不破坏既有并行批量流程）')
  assert.equal(cwdLockEnabled({ DSH_EXPERT_CWD_LOCK: '1' }), true)
  assert.equal(cwdLockEnabled({ DSH_EXPERT_CWD_LOCK: '0' }), false)
  assert.equal(cwdLockEnabled({ DSH_EXPERT_CWD_LOCK: '' }), false)
  const dir = mkdtempSync(join(tmpdir(), 't26-cwdlock-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  // 开关关闭：no-op 不落锁文件
  const disabled = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(disabled.disabled)
  disabled.release()
  assert.ok(!existsSync(join(dir, LOCK_DIRNAME, 'cwd-write.lock')))
  // 获取 → 同专家重入（计数）→ 异专家拒绝（报错含持有者与三条出路）→ 逐层释放
  process.env.DSH_EXPERT_CWD_LOCK = '1'
  const l1 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(l1.ok && !l1.disabled)
  const l2 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(l2.ok && l2.reentrant, '同 pid 同名=重入放行')
  const l3 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.equal(l3.ok, false, '异专家并发=拒绝而非排队（验收 (d)）')
  assert.ok(l3.message.includes('甲'), '报错含持有者')
  assert.ok(l3.message.includes('readOnly'), '出路③=声明只读')
  assert.ok(l3.message.includes('DSH_EXPERT_CWD_LOCK=0'), '排障开关出路')
  l2.release()
  const l4 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.equal(l4.ok, false, '重入未清零前异专家仍被拒')
  l1.release()
  const l5 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.ok(l5.ok, '全部释放后可获取')
  l5.release()
  assert.ok(!existsSync(join(dir, LOCK_DIRNAME, 'cwd-write.lock')), '释放后锁文件清理')
  // 死持有者 → 偷锁自愈
  const staleP = join(dir, LOCK_DIRNAME, 'cwd-write.lock')
  writeFileSync(staleP, JSON.stringify({ token: 'x', pid: 999999999, expert: '僵尸', cwd: dir, startedAt: 1, count: 1 }))
  const l6 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(l6.ok, 'ESRCH 死持有者被偷锁')
  l6.release()
  // readOnly 逃生口：不触锁面
  const ro = acquireCwdWriteLock({ cwd: dir, expert: '乙', readOnly: true })
  assert.ok(ro.ok && ro.readOnly)
  ro.release()
  assert.ok(!existsSync(staleP))
})

test('T37 per-cwd 写锁重入释放修复：重入/原始按计数递减、持有未清零前异名仍拒、清零才删锁文件', (t) => {
  guardT26Env(t)
  process.env.DSH_EXPERT_CWD_LOCK = '1'
  const dir = mkdtempSync(join(tmpdir(), 't37-cwdlock-reentry-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const lockFile = join(dir, LOCK_DIRNAME, 'cwd-write.lock')
  const holderCount = () => { try { return JSON.parse(readFileSync(lockFile, 'utf-8')).count } catch { return null } }
  // 场景①（重入先释放）：count 递减且原始在持时异名仍拒——缺陷版重入 release 比对
  // 本次新生成随机 token（从未写入锁文件）恒失配，count 永不递减。
  const o1 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(o1.ok)
  const r1 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(r1.ok && r1.reentrant, '同 pid 同名=重入计数放行')
  assert.equal(holderCount(), 2, '重入后 count=2')
  r1.release()
  r1.release() // 释放幂等：二次调用不得再递减
  assert.equal(holderCount(), 1, '重入先释放：count 递减回 1 且释放幂等')
  assert.ok(existsSync(lockFile), '原始仍在持：锁文件不删')
  const b1 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.equal(b1.ok, false, '原始在持：异名仍拒')
  // 场景②（原始先释放，重入在飞）：锁文件不清除、异名仍拒——缺陷版原始 release
  // 无条件 unlink，同批双开同名专家时原始先完成即提前放锁（事故面恰为门禁目标）。
  const r2 = acquireCwdWriteLock({ cwd: dir, expert: '甲' })
  assert.ok(r2.ok && r2.reentrant)
  assert.equal(holderCount(), 2)
  o1.release()
  assert.ok(existsSync(lockFile), '原始先释放但重入在飞：锁文件不得清除')
  assert.equal(holderCount(), 1, '原始释放按计数递减 2→1')
  const b2 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.equal(b2.ok, false, '重入在飞：异名仍拒')
  // 场景③（全部释放）：计数归 0 才删锁文件，清零后异名可获取。
  r2.release()
  assert.ok(!existsSync(lockFile), '全部释放（count 归 0）后锁文件清除')
  const c1 = acquireCwdWriteLock({ cwd: dir, expert: '乙' })
  assert.ok(c1.ok, '清零后异名可获取')
  c1.release()
  assert.ok(!existsSync(lockFile), '单人持有释放后锁文件清除')
})

test('T26 #22 (d) 真实子进程 E2E：同 cwd 双专家并发写——后到者被拒绝（非排队）且报错含持有者；持有者退出后可获取', async (t) => {
  guardT26Env(t)
  process.env.DSH_EXPERT_CWD_LOCK = '1'
  const dir = mkdtempSync(join(tmpdir(), 't26-cwdlock-e2e-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  // 真实后台持有进程：另一宿主进程形态，持有本 fixture cwd 写锁
  const holderBg = spawn(process.execPath, ['--input-type=module', '-e', HOLD_SCRIPT, join(process.cwd(), 'lib'), '甲', 'hold'], {
    cwd: dir, env: { ...process.env, DSH_EXPERT_CWD_LOCK: '1' }, stdio: ['ignore', 'pipe', 'pipe'],
  })
  await new Promise((resolve, reject) => {
    holderBg.stdout.on('data', (d) => String(d).includes('HELD') && resolve())
    holderBg.on('exit', (code) => reject(new Error('持有进程提前退出 code=' + code)))
  })
  // 竞争者（独立真实子进程）：非阻塞获取 → 立即拒绝而非排队
  const contender = spawnSync(process.execPath, ['--input-type=module', '-e', HOLD_SCRIPT, join(process.cwd(), 'lib'), '乙', 'try'], {
    cwd: dir, encoding: 'utf-8', timeout: 30000, env: { ...process.env, DSH_EXPERT_CWD_LOCK: '1' },
  })
  assert.equal(contender.status, 1, '竞争者被拒绝（拒绝而非排队）')
  const out = contender.stdout + contender.stderr
  assert.ok(out.includes('甲'), '拒绝信息含持有者专家名（独立子进程消费视角）')
  assert.ok(out.includes('readOnly'), '拒绝信息含三条出路')
  // 持有进程死亡：SIGKILL + 收割（等 exit 事件，僵尸进程 kill(pid,0) 仍视为存活）
  holderBg.kill('SIGKILL')
  await new Promise((resolve) => holderBg.on('exit', resolve))
  const after = spawnSync(process.execPath, ['--input-type=module', '-e', HOLD_SCRIPT, join(process.cwd(), 'lib'), '乙', 'try'], {
    cwd: dir, encoding: 'utf-8', timeout: 30000, env: { ...process.env, DSH_EXPERT_CWD_LOCK: '1' },
  })
  assert.equal(after.status, 0, '持有者死后（ESRCH 偷锁自愈）可获取：' + after.stdout + after.stderr)
})

const HOLD_SCRIPT = `
const { pathToFileURL } = await import('node:url')
const { acquireCwdWriteLock } = await import(pathToFileURL(process.argv[1] + '/cwd-lock.js').href)
const expert = process.argv[2]
const mode = process.argv[3]
const lock = acquireCwdWriteLock({ cwd: process.cwd(), expert })
if (!lock.ok) {
  console.log('REJECTED::' + lock.message)
  process.exit(1)
}
console.log('HELD')
if (mode === 'hold') {
  await new Promise((resolve) => setTimeout(resolve, 2500))
}
lock.release()
`

test('T26 振荡检测单元：交替段来回数推导/阈值告警/段内一次/段断重臂/开关与阈值解析', (t) => {
  guardT26Env(t)
  // 来回 = 回到出发专家：A,B,A=1；A,B,A,B,A=2；A,B,A,B,A,B=2（半程不折算）；A,B,A,B,A,B,A=3
  assert.equal(alternationRunLength(['甲', '乙']), 2)
  assert.equal(alternationRunLength(['甲', '乙', '甲']), 3)
  assert.equal(alternationRunLength(['甲', '乙', '甲', '乙', '丙', '甲']), 2, '第三名打断后只算尾部新段')
  assert.equal(alternationRunLength(['甲', '甲']), 1)
  assert.equal(oscillationRoundTrips(3), 1)
  assert.equal(oscillationRoundTrips(6), 2)
  assert.equal(oscillationRoundTrips(7), 3)
  // 阈值解析
  assert.equal(oscillationThreshold({}), 3)
  assert.equal(oscillationThreshold({ DSH_EXPERT_OSCILLATION_N: '2' }), 2)
  assert.equal(oscillationThreshold({ DSH_EXPERT_OSCILLATION_N: '1' }), 3, '<2 回退默认')
  assert.equal(oscillationThreshold({ DSH_EXPERT_OSCILLATION_N: 'abc' }), 3)
  // 开关
  assert.equal(oscillationEnabled({}), true)
  assert.equal(oscillationEnabled({ DSH_EXPERT_OSCILLATION: '0' }), false)
  // 检测器：默认阈值 3 → 第 7 次交替派发（3 来回）告警，段内一次，段断重臂
  const d = createOscillationDetector({ threshold: 3 })
  const seq = ['甲', '乙', '甲', '乙', '甲', '乙']
  assert.ok(seq.every((n) => d.record(n) === null), '前 6 次不告警')
  const warn = d.record('甲')
  assert.ok(warn && warn.includes('【升级｜振荡｜告警】'), '第 7 次（3 来回）告警（验收 (e)）')
  assert.ok(warn.includes('甲') && warn.includes('乙'))
  assert.ok(warn.includes('3 次来回'))
  assert.equal(d.record('乙'), null, '同段同对只告警一次')
  assert.equal(d.record('甲'), null)
  // 段断重臂：丙 打断后重新积累到 3 来回再次告警
  assert.equal(d.record('丙'), null)
  const seq2 = ['甲', '乙', '甲', '乙', '甲', '乙']
  assert.ok(seq2.slice(0, 6).every((n) => d.record(n) === null))
  const warn2 = d.record('甲')
  assert.ok(warn2 && warn2.includes('【升级｜振荡｜告警】'), '新段重臂后再告警')
  // 低阈值：N=2 → 第 5 次交替派发即告警
  const d2 = createOscillationDetector({ threshold: 2 })
  ;['甲', '乙', '甲', '乙'].forEach((n) => assert.equal(d2.record(n), null))
  assert.ok(d2.record('甲').includes('2 次来回'))
})

test('T26 #22 (e) 真实 summon 面 E2E：甲↔乙交替派工达阈值 → 告警行附 answer 尾（非阻断）；开关关闭零告警', async (t) => {
  guardT26Env(t)
  process.env.DSH_EXPERT_OSCILLATION_N = '2'
  const f = makeT26Fixture(t, 'osc-e2e')
  const results = []
  for (const name of ['甲', '乙', '甲', '乙', '甲']) {
    const r = await f.summon.execute({ expert: name, task: '任务' }, { agent: {} })
    results.push(r.answer)
  }
  assert.ok(results.slice(0, 4).every((a) => !a.includes('振荡告警')), '前 4 次（1 来回）无告警')
  assert.ok(results[4].includes('【升级｜振荡｜告警】'), '第 5 次（2 来回，N=2）告警附 answer 尾')
  assert.ok(results[4].includes('不阻断'), '告警语义非阻断')
  // 开关关闭：registerExpertTools 不建记录器 → 零告警
  process.env.DSH_EXPERT_OSCILLATION = '0'
  const f2 = makeT26Fixture(t, 'osc-off')
  const answers = []
  for (const name of ['甲', '乙', '甲', '乙', '甲', '乙', '甲']) {
    const r = await f2.summon.execute({ expert: name, task: '任务' }, { agent: {} })
    answers.push(r.answer)
  }
  assert.ok(answers.every((a) => !a.includes('振荡告警')))
})

test('T26 effort 预检单元：能力齐=随 agentOptions 下发/缺能力=一行告警降级不阻断/无 effort 零变化/字段级校验', (t) => {
  guardT26Env(t)
  const caps = { agentOptions: true }
  const nocaps = {}
  // 无档案 / 无 effort 无 model：零变化
  assert.deepEqual(preflightEffort({ profile: null, caps }), { agentOptions: undefined, warnings: [], answerHints: [] })
  assert.deepEqual(preflightEffort({ profile: { skills: ['s'] }, caps }), { agentOptions: undefined, warnings: [], answerHints: [] })
  // effort + 能力 → reasoningEffort 下发（effort-only 覆盖是 AgentOptions 合法形态）
  assert.deepEqual(preflightEffort({ profile: { effort: 'high' }, caps }).agentOptions, { reasoningEffort: 'high' })
  // model + effort 同时声明
  assert.deepEqual(preflightEffort({ profile: { model: 'm', effort: 'low' }, caps }).agentOptions, { model: 'm', reasoningEffort: 'low' })
  // effort 缺能力：warnings + answerHints（answer 尾提示行），agentOptions 收敛 undefined
  const miss = preflightEffort({ profile: { effort: 'high' }, caps: nocaps, providerName: 'spawn' })
  assert.equal(miss.agentOptions, undefined)
  assert.equal(miss.warnings.length, 1)
  assert.ok(miss.warnings[0].includes('effort=high 未生效（effort 预检）'))
  assert.deepEqual(miss.answerHints, miss.warnings, 'effort 告警双通道（console + answer 尾）')
  // model 缺能力：告警文本与 T15 逐字一致，但不进 answerHints（既有语义零漂移）
  const missModel = preflightEffort({ profile: { model: 'model-A' }, caps: nocaps, providerName: 'spawn' })
  assert.equal(missModel.warnings[0], '专家档案 model=model-A 未生效：provider "spawn" 未声明 agentOptions 能力（旧代宿主，降级可见）')
  assert.deepEqual(missModel.answerHints, [])
  // 开关：DSH_EXPERT_EFFORT=0/空 → effort 本次不生效（model 分支不受影响）
  assert.equal(preflightEffort({ profile: { effort: 'high' }, caps, env: { DSH_EXPERT_EFFORT: '0' } }).agentOptions, undefined)
  assert.deepEqual(preflightEffort({ profile: { model: 'm', effort: 'low' }, caps, env: { DSH_EXPERT_EFFORT: '' } }).agentOptions, { model: 'm' })
  assert.deepEqual(preflightEffort({ profile: { effort: 'high' }, caps, env: { DSH_EXPERT_EFFORT: '1' } }).agentOptions, { reasoningEffort: 'high' })
  // 字段级校验：effort 非法（空串/非字符串）丢弃并告警
  const warns = []
  const p = parseExpertProfile({ effort: '  ' }, (m) => warns.push(m))
  assert.equal(p.profile, null)
  const p2 = parseExpertProfile({ effort: 'high ' }, (m) => warns.push(m))
  assert.deepEqual(p2.profile, { effort: 'high' })
  const p3 = parseExpertProfile({ effort: 3 }, (m) => warns.push(m))
  assert.equal(p3.profile, null)
  assert.ok(warns.some((m) => m.includes('effort 非法')))
})

test('T26 effort 预检 summon 面 E2E：effort 随 agentOptions 下发；缺能力时 answer 尾附预检告警', async (t) => {
  guardT26Env(t)
  const f = makeT26Fixture(t, 'effort-e2e', { capabilities: { agentOptions: true } })
  f.writeProfiles({ 甲: { effort: 'high' } })
  await f.summon.execute({ expert: '甲', task: 'x' }, { agent: {} })
  assert.deepEqual(f.specs[0].agentOptions, { reasoningEffort: 'high' })
  assert.ok(!f.specs[0].prompt[0].text.includes('effort 预检'))
  // 缺能力 provider：agentOptions 键不存在（spec 形状不变）+ answer 尾告警
  const f2 = makeT26Fixture(t, 'effort-e2e2')
  f2.writeProfiles({ 甲: { model: 'm-1', effort: 'max' } })
  const r = await f2.summon.execute({ expert: '甲', task: 'x' }, { agent: {} })
  assert.ok(!('agentOptions' in f2.specs[0]))
  assert.ok(r.answer.includes('effort=max 未生效（effort 预检）'), r.answer)
})

test('T26 summon_experts 批量：readOnly 逐项透传（schema 形状保持向后兼容）', async (t) => {
  guardT26Env(t)
  const f2 = makeT26Fixture(t, 'batch-ro2')
  const rosterCtx = makeProfileSummonCtx({})
  registerExpertTools(rosterCtx.ctx, { dst: f2.dst, getExpertContentImpl: () => ({ content: 'p' }), autoClaimCwd: f2.root })
  const batchTool = rosterCtx.descriptors.find((d) => d.name === 'summon_experts')
  const r = await batchTool.execute({ experts: [{ expert: '甲', task: 'a', readOnly: true }, { expert: '乙', task: 'b' }] }, { agent: {} })
  assert.equal(r.results.length, 2)
  assert.ok(r.results.every((x) => x.ok))
  assert.ok(!('readOnly' in rosterCtx.specs[0]), 'readOnly 是 summon 派发面参数，不进 start spec')
})

// T26 (c) 真实嵌套 summon 形态 E2E：三个真实 node 子进程各扮演一层 summon 面
// （编排者→甲、甲→乙、乙→甲），任务书经文件传递（独立消费方视角，非工具自测自指）。
// 上面的脚本占位不完整（descriptors 捕获需要包 register），真正用例内联完整脚本：
const chainHop = (t, { libDir, fixture, expert, taskFile, outFile }) => {
  const script = `
import { writeFileSync, readFileSync } from 'node:fs'
const mod = await import('file://' + ${JSON.stringify(libDir)} + '/tools.js')
const specs = []
const descriptors = []
const ctx = {
  tools: { register: (d) => descriptors.push(d), get: () => ({}) },
  subagents: {
    getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
    start: async (_p, opts) => {
      specs.push(opts)
      return { result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }
    },
  },
}
mod.registerExpertTools(ctx, { dst: ${JSON.stringify(fixture.dst)}, getExpertContentImpl: () => ({ content: 'persona' }), autoClaimCwd: process.cwd() })
const summon = descriptors.find((d) => d.name === 'summon_expert')
const task = readFileSync(${JSON.stringify(taskFile)}, 'utf-8')
try {
  await summon.execute({ expert: ${JSON.stringify(expert)}, task }, { agent: {} })
  writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: true, book: specs[0].prompt[0].text }))
} catch (error) {
  writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: false, error: String(error?.message ?? error) }))
  process.exit(0)
}
`
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: fixture.root, encoding: 'utf-8', timeout: 30000, env: { ...process.env },
  })
  assert.equal(r.status, 0, r.stderr)
  return JSON.parse(readFileSync(outFile, 'utf-8'))
}

test('T26 #21 (c) 真实子进程嵌套 summon 形态 E2E：编排者→甲→乙→甲，第三跳被拒且报错含完整链路', (t) => {
  guardT26Env(t)
  const root = mkdtempSync(join(tmpdir(), 't26-chain-e2e-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dst = join(root, 'dst')
  mkdirSync(join(dst, 'expert-sources', 'merged'), { recursive: true })
  writeFileSync(join(dst, 'expert-sources', 'merged', 'roster.json'), JSON.stringify({
    core: [{ source: 'bundled-core', file: 'a.md', name: '甲' }, { source: 'bundled-core', file: 'b.md', name: '乙' }],
  }))
  const libDir = join(process.cwd(), 'lib')
  const taskFile = join(root, 'task.txt')
  const outFile = join(root, 'out.json')
  writeFileSync(taskFile, '顶层任务书')
  // hop1：编排者面召唤 甲
  const hop1 = chainHop(t, { libDir, fixture: { dst, root }, expert: '甲', taskFile, outFile })
  assert.ok(hop1.ok, JSON.stringify(hop1))
  // hop2：甲面（拿到 book1）召唤 乙
  writeFileSync(taskFile, hop1.book)
  const hop2 = chainHop(t, { libDir, fixture: { dst, root }, expert: '乙', taskFile, outFile })
  assert.ok(hop2.ok, JSON.stringify(hop2))
  const chain2 = parseOriginChain(hop2.book).chain
  assert.deepEqual(chain2.map((h) => h.n), ['甲', '乙'])
  // hop3：乙面（拿到 book2）召唤 甲 → A→B→A 拒绝，报错含链路本身
  writeFileSync(taskFile, hop2.book)
  const hop3 = chainHop(t, { libDir, fixture: { dst, root }, expert: '甲', taskFile, outFile })
  assert.equal(hop3.ok, false, '第三跳必须被拒绝')
  const cwdReal = realpathSync(root)
  assert.ok(hop3.error.includes(`甲@${cwdReal} → 乙@${cwdReal} → 甲@${cwdReal}`), '报错含 A→B→A 整链（验收 (c)）: ' + hop3.error)
  assert.ok(hop3.error.includes('环路拒绝'))
  // 对照：DSH_EXPERT_ORIGIN_CHAIN=0 时第三跳放行（回退保留原行为）
  writeFileSync(taskFile, hop2.book)
  const hop3off = spawnSync(process.execPath, ['--input-type=module', '-e', `
import { writeFileSync, readFileSync } from 'node:fs'
const mod = await import('file://' + ${JSON.stringify(libDir)} + '/tools.js')
const specs = []
const descriptors = []
const ctx = {
  tools: { register: (d) => descriptors.push(d), get: () => ({}) },
  subagents: {
    getProvider: () => ({ capabilities: { persona: true, toolFilter: true } }),
    start: async (_p, opts) => {
      specs.push(opts)
      return { result: Promise.resolve({ stopReason: 'completed', output: [{ type: 'text', text: 'ok' }] }), dispose: async () => {} }
    },
  },
}
mod.registerExpertTools(ctx, { dst: ${JSON.stringify(dst)}, getExpertContentImpl: () => ({ content: 'persona' }), autoClaimCwd: process.cwd() })
const summon = descriptors.find((d) => d.name === 'summon_expert')
try {
  await summon.execute({ expert: '甲', task: readFileSync(${JSON.stringify(taskFile)}, 'utf-8') }, { agent: {} })
  writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: true, book: specs[0].prompt[0].text }))
} catch (error) {
  writeFileSync(${JSON.stringify(outFile)}, JSON.stringify({ ok: false, error: String(error?.message ?? error) }))
}
  `], {
    cwd: root, encoding: 'utf-8', timeout: 30000, env: { ...process.env, DSH_EXPERT_ORIGIN_CHAIN: '0' },
  })
  assert.equal(hop3off.status, 0, hop3off.stderr)
  const off = JSON.parse(readFileSync(outFile, 'utf-8'))
  assert.equal(off.ok, true, '开关关闭时环链放行（不达标配置回退语义）')
})

// ── T3 适配（dsh-expert-alpha4）：agentPreset（preset 组合）通道 ─────────────
// 能力分支门禁 + per-summon Agent Preset 挂载/选择（lib/summon-preset.js，设计
// 文档 dsh-expert-alpha4-t3-design.md）。宿主契约以 0.2.1-alpha.3/4 源码实证为
// 准：spawn-in-process capabilities={agentOptions,agentPreset,outputSchema,
// depthLimit}（无 persona/toolFilter）；manager 新建路径 composition 只读
// request.agentPreset（dsh-subagent/lib/types/manager.js:386 alpha.4）；fork 等
// inheritsParentContext provider 被 assertCapabilities 拒收独立选择。

/** alpha.3/4 宿主 mock：activationHost 基础上换 preset 能力面 + agentPresets
 *  注册台（register/resolve 契约 = dsh-agent-preset-registry lib/index.js:470/:596；
 *  disposer 幂等语义对齐宿主 unregister：记账 + 从 active 集摘除——T12 用完即注
 *  的全链断言面。registered 保留为「曾注册历史」，active 为「当前存活定义」）。 */
const presetActivationHost = ({ providerContinuable = true, caps } = {}) => {
  const host = activationHost({ providerContinuable })
  host.provider.capabilities = caps ?? { agentOptions: true, agentPreset: true, outputSchema: true, depthLimit: true }
  const registry = { registered: [], active: new Set(), unregisterCalls: [], resolveCalls: 0, brokenById: new Map(), failRegister: null, effectDisposers: [] }
  host.ctx.agentPresets = {
    register: async (definition) => {
      if (registry.failRegister) throw registry.failRegister
      if (registry.active.has(definition.id)) throw new Error(`Duplicate agent preset: ${definition.id}`)
      registry.registered.push(definition)
      registry.active.add(definition.id)
      let disposed = false
      return async () => {
        if (disposed) return
        disposed = true
        registry.unregisterCalls.push(definition.id)
        registry.active.delete(definition.id)
      }
    },
    resolve: async (id) => {
      registry.resolveCalls += 1
      return registry.brokenById.has(id) ? { id, broken: registry.brokenById.get(id) } : { id }
    },
  }
  host.ctx.effect = (fn) => { host.registry.effectDisposers.push(fn) }
  host.registry = registry
  return host
}

test('T3 ③ summonPresetKey：内容键确定性 + 区分 persona/toolFilter 变化', () => {
  const a = summonPresetKey({ persona: '正文A', toolFilter: { deny: ['x'] } })
  assert.equal(a, summonPresetKey({ persona: '正文A', toolFilter: { deny: ['x'] } }), '同内容同键（幂等前提）')
  assert.notEqual(a, summonPresetKey({ persona: '正文B', toolFilter: { deny: ['x'] } }), 'persona 变化 → 新键')
  assert.notEqual(a, summonPresetKey({ persona: '正文A', toolFilter: { deny: ['y'] } }), 'toolFilter 变化 → 新键（冷恢复 id 稳定性由内容键保证）')
  assert.notEqual(a, summonPresetKey({ persona: '正文A', toolFilter: null }), 'null 与 undefined 同形（都归一空收窄）')
  assert.equal(summonPresetKey({ persona: '正文A', toolFilter: undefined }), summonPresetKey({ persona: '正文A', toolFilter: null }))
  assert.match(a, /^[0-9a-f]{16}$/)
})

test('T3 ③ buildSummonPresetDefinition：persona 首行 + 副本组合 + 收窄行末行 + 组合级递归省略', () => {
  const def = buildSummonPresetDefinition({ id: `${SUMMON_PRESET_ID_PREFIX}abc`, persona: '专家 persona 全文', toolFilter: { deny: ['summon_expert'] } })
  assert.equal(def.id, `${SUMMON_PRESET_ID_PREFIX}abc`)
  assert.ok(Array.isArray(def.plugins) && def.plugins.length >= 3)
  const [persona, ...rest] = def.plugins
  assert.equal(persona.id, 'persona')
  assert.equal(persona.name, '@deepseek-ai/dsh-persona')
  assert.equal(persona.config.prefix, '专家 persona 全文')
  // 收窄行恒末行：file URL 行名指向 summon-preset-restrict 模块，config 原样透传
  const restrict = def.plugins[def.plugins.length - 1]
  assert.equal(restrict.id, 'summon-restrict')
  assert.equal(restrict.name, SUMMON_RESTRICT_ROW_URL)
  assert.ok(restrict.name.endsWith('summon-preset-restrict.js'))
  assert.deepEqual(restrict.config, { deny: ['summon_expert'] })
  // 副本组合 = base 行原样嵌入（persona 与 restrict 之间）
  assert.deepEqual(rest.slice(0, -1), summonPresetBasePlugins())
  // 组合级递归省略：delegation 系名字在整棵定义里零出现
  const dump = JSON.stringify(def)
  for (const n of ['tool-subagent', 'subagent_fork', 'workflow-ptc', 'tool-workflow', 'tool-ralph', 'tool-subagent-control']) {
    assert.ok(!dump.includes(`"${n}"`), `per-summon 组合不得含派生面行：${n}`)
  }
  // 无收窄 → 不携带 restrict 行（空过滤器宿主 restrict no-op throw，绝不发）
  const bare = buildSummonPresetDefinition({ id: 'x', persona: '', toolFilter: null })
  assert.equal(bare.plugins[bare.plugins.length - 1].id, 'tool-web')
  assert.equal(bare.plugins[0].config.prefix, '')
})

test('T3 ③ summonPresetBasePlugins：平台条件行按 !!js 语义直算 + skill 目录同源', () => {
  const rows = summonPresetBasePlugins()
  const byId = new Map(rows.map((r) => [r.id, r]))
  assert.equal(byId.get('tool-bash').disabled, process.platform === 'win32')
  assert.equal(byId.get('tool-pwsh').disabled, process.platform !== 'win32')
  const dirs = byId.get('skill-filesystem').config.customSkillDirs
  assert.equal(dirs.length, 2)
  assert.ok(dirs[0].endsWith(join('.agent-presets', 'expert-orchestrator', 'skills')))
  assert.ok(dirs[1].endsWith(join('skills', 'expert-gestures')))
  // DSH_HOME 优先（!!js 表达式同语义）
  const envDirs = summonCustomSkillDirs({ DSH_HOME: '/custom-dsh' })
  assert.equal(envDirs[0], join('/custom-dsh', '.agent-presets', 'expert-orchestrator', 'skills'))
})

test('T3 ③ buildPresetChannelToolFilter：deny-only 同源 + allow 降级可见 + 空名单不携带', () => {
  const legacy = { deny: ['summon_expert', 'list_experts'] }
  // 无档案：deny 取自既有直传 toolFilter（同源语义）
  assert.deepEqual(buildPresetChannelToolFilter(null, legacy), { deny: ['summon_expert', 'list_experts'] })
  // 档案 deny-only：取档案 deny（已含递归防护清单 ∪ 档案 deny ∪ MCP 展开）
  assert.deepEqual(buildPresetChannelToolFilter({ toolFilter: { deny: ['a', 'b'] } }, legacy), { deny: ['a', 'b'] })
  // 档案 allow：降级可见（warn），deny-only 执法，绝不复用 allow
  const warns = []
  const origWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  let r
  try {
    r = buildPresetChannelToolFilter({ toolFilter: { allow: ['read'], deny: ['summon_expert'] } }, legacy)
  } finally {
    console.warn = origWarn
  }
  assert.deepEqual(r, { deny: ['summon_expert'] })
  assert.equal(warns.length, 1)
  assert.ok(warns[0].includes('tools.allow') && warns[0].includes('暂不执法'))
  // 空 deny → null（不携带 restrict 行）
  assert.equal(buildPresetChannelToolFilter(null, { deny: [] }), null)
})

test('T3 ③ ensureSummonPreset：幂等缓存 / duplicate 复用 / broken 与注册失败 fail-fast / 服务缺失 fail-fast', async () => {
  // 服务缺失：preset 通道无 persona 替代交付缝，fail-fast（不静默丢 persona）
  await assert.rejects(
    () => ensureSummonPreset({}, createSummonPresetCache(), { persona: 'p', toolFilter: null, expertName: 'E' }),
    /agent-presets 服务不可用/,
  )
  // agentPresetsService 两式访问面
  assert.equal(agentPresetsService({ agentPresets: 'A' }), 'A')
  assert.equal(agentPresetsService({ get: (k) => (k === 'agentPresets' ? 'B' : undefined) }), 'B')
  assert.equal(agentPresetsService({}), undefined)

  const mk = () => {
    const cache = createSummonPresetCache()
    const reg = { registered: [], broken: new Map(), fail: null }
    const ctx = {
      agentPresets: {
        register: async (def) => {
          if (reg.fail) throw reg.fail
          if (reg.registered.some((d) => d.id === def.id)) throw new Error(`Duplicate agent preset: ${def.id}`)
          reg.registered.push(def)
          return async () => {}
        },
        resolve: async (id) => (reg.broken.has(id) ? { id, broken: reg.broken.get(id) } : { id }),
      },
    }
    return { cache, reg, ctx }
  }

  // happy：注册 + resolve 预检 + id 返回；同内容幂等（第二次不再 register）
  {
    const { cache, reg, ctx } = mk()
    const id1 = await ensureSummonPreset(ctx, cache, { persona: 'p', toolFilter: { deny: ['x'] }, expertName: 'E' })
    assert.ok(id1.startsWith(SUMMON_PRESET_ID_PREFIX))
    assert.equal(reg.registered.length, 1)
    const id2 = await ensureSummonPreset(ctx, cache, { persona: 'p', toolFilter: { deny: ['x'] }, expertName: 'E' })
    assert.equal(id2, id1)
    assert.equal(reg.registered.length, 1, '同内容键幂等：不重复注册（冷恢复 id 稳定前提）')
    // 不同 persona → 新定义
    await ensureSummonPreset(ctx, cache, { persona: 'p2', toolFilter: { deny: ['x'] }, expertName: 'E' })
    assert.equal(reg.registered.length, 2)
    assert.ok(reg.registered[0].plugins[0].config.prefix === 'p')
    assert.ok(reg.registered[0].plugins[0].name === '@deepseek-ai/dsh-persona')
  }
  // duplicate（插件热重载残留竞态）：复用既有定义，不炸
  {
    const { cache, reg, ctx } = mk()
    reg.registered.push(buildSummonPresetDefinition({ id: `${SUMMON_PRESET_ID_PREFIX}${summonPresetKey({ persona: 'p', toolFilter: null })}`, persona: 'p', toolFilter: null }))
    const id = await ensureSummonPreset(ctx, cache, { persona: 'p', toolFilter: null, expertName: 'E' })
    assert.ok(id.startsWith(SUMMON_PRESET_ID_PREFIX))
    assert.equal(reg.registered.length, 1, 'duplicate 路径复用既有定义')
  }
  // broken 诊断（挂载失败）：fail-fast，绝不带病派发
  {
    const { cache, reg, ctx } = mk()
    const id = `${SUMMON_PRESET_ID_PREFIX}${summonPresetKey({ persona: 'p', toolFilter: null })}`
    reg.broken.set(id, 'row summon-restrict: tools.restrict() names unknown global tool "nope"')
    await assert.rejects(
      () => ensureSummonPreset(ctx, cache, { persona: 'p', toolFilter: null, expertName: 'E' }),
      (err) => err.message.includes('挂载失败')
        && err.message.includes('unknown global tool')
        // T6 评审收口：broken 定义永驻 definitions（同内容键后续召唤持续 fail-fast），
        // 错误文案必须附「热重载/重启宿主可清理」运维提示
        && err.message.includes('热重载')
        && err.message.includes('重启宿主'),
    )
  }
  // 注册非 duplicate 异常：fail-fast 且错误信息含 preset id
  {
    const { cache, reg, ctx } = mk()
    reg.fail = new Error('preset activation exploded')
    await assert.rejects(
      () => ensureSummonPreset(ctx, cache, { persona: 'p', toolFilter: null, expertName: 'E' }),
      (err) => err.message.includes('注册失败') && err.message.includes(summonPresetKey({ persona: 'p', toolFilter: null })),
    )
  }
})

test('T11 per-summon preset 展示名可区分化：name 含专家名+内容键短哈希 + name 不入内容键 + 同内容键二次召唤 id 稳定（Duplicate 复用）', async () => {
  const persona = 'T11 专家 persona 全文'
  const toolFilter = { deny: ['summon_expert'] }
  const key = summonPresetKey({ persona, toolFilter })
  const expertName = '后端工程师'

  // ① 展示名可区分：含专家名与内容键前 8 位；id 仍 = 前缀 + 完整内容键
  const def = buildSummonPresetDefinition({ id: `${SUMMON_PRESET_ID_PREFIX}${key}`, persona, toolFilter, expertName, contentKey: key })
  assert.equal(def.name, `dsh-expert-orchestrator · 召唤：${expertName} · ${key.slice(0, 8)}`, '展示名含专家名+短哈希（UI 可区分）')
  assert.ok(def.name !== 'dsh-expert-orchestrator 专家召唤组合', '不再使用固定同名展示名')
  assert.ok(def.description.includes(expertName) && def.description.includes(key.slice(0, 8)), 'description 同步携带专家名与短哈希')
  assert.equal(def.id, `${SUMMON_PRESET_ID_PREFIX}${key}`, 'id 语义不变：前缀 + 完整内容键')
  // 不同专家（不同 persona）→ 不同内容键 → 展示名可区分
  const def2 = buildSummonPresetDefinition({ id: `${SUMMON_PRESET_ID_PREFIX}${summonPresetKey({ persona: '另一位', toolFilter })}`, persona: '另一位', toolFilter, expertName: '前端开发者', contentKey: summonPresetKey({ persona: '另一位', toolFilter }) })
  assert.notEqual(def.name, def2.name, '不同专家的展示名互不相同')

  // ② name 不参与 summonPresetKey 内容键：同一 persona+toolFilter 键恒定
  assert.equal(summonPresetKey({ persona, toolFilter }), key, '内容键只覆盖 {persona, toolFilter}，展示名变化不改变键')

  // ③ 同内容键二次召唤（fresh cache、既有定义 name 为旧展示名）：Duplicate 复用，
  //    id 稳定、不重注册——name 变化不得导致已注册定义重注册（约束②）
  {
    const stale = buildSummonPresetDefinition({ id: `${SUMMON_PRESET_ID_PREFIX}${key}`, persona, toolFilter, expertName: '占位', contentKey: key })
    const reg = { registered: [stale], registerCalls: 0 }
    const ctx = {
      agentPresets: {
        register: async (d) => {
          reg.registerCalls += 1
          if (reg.registered.some((x) => x.id === d.id)) throw new Error(`Duplicate agent preset: ${d.id}`)
          reg.registered.push(d)
          return async () => {}
        },
        resolve: async (id) => ({ id }),
      },
    }
    const id = await ensureSummonPreset(ctx, createSummonPresetCache(), { persona, toolFilter, expertName })
    assert.equal(id, `${SUMMON_PRESET_ID_PREFIX}${key}`, '同内容键二次召唤 id 稳定')
    assert.equal(reg.registerCalls, 1, 'duplicate 命中后未发起第二次注册（仅 1 次调用且被拒）')
    assert.equal(reg.registered.length, 1, '既有定义被复用，未重注册')
    assert.equal(reg.registered[0].name, stale.name, '复用的是既有定义（name 差异不触发重注册）')
  }
})

// ── T12 用完即注（方案 A）：引用计数 + 收尾边沿注销 ────────────────────────────

test('T12 用完即注 ①：并发同内容键两召唤引用计数——其一收尾定义仍存活、双双收尾注销被调、缓存项清除', async () => {
  const cache = createSummonPresetCache()
  const refs = createSummonPresetRefs()
  // 真实 Duplicate 语义的注册台（并发同键第二路命中 Duplicate → 复用且计数 +1）
  const reg = { registerCalls: 0, unregisterCalls: [] }
  const active = new Set()
  const ctx = {
    agentPresets: {
      register: async (def) => {
        reg.registerCalls += 1
        if (active.has(def.id)) throw new Error(`Duplicate agent preset: ${def.id}`)
        active.add(def.id)
        let disposed = false
        return async () => {
          if (disposed) return
          disposed = true
          reg.unregisterCalls.push(def.id)
          active.delete(def.id)
        }
      },
      resolve: async (id) => ({ id }),
    },
  }
  const param = { persona: 'p', toolFilter: { deny: ['x'] }, expertName: 'E' }
  const key = summonPresetKey({ persona: 'p', toolFilter: { deny: ['x'] } })
  const id = `${SUMMON_PRESET_ID_PREFIX}${key}`
  // 并发两召唤（fresh cache：两路同落注册竞态，第二路 Duplicate 复用且计数 +1）
  const [id1, id2] = await Promise.all([ensureSummonPreset(ctx, cache, param, refs), ensureSummonPreset(ctx, cache, param, refs)])
  assert.equal(id1, id2)
  assert.equal(id1, id)
  assert.equal(reg.registerCalls, 2, '并发两路都发起注册（fresh cache 竞态），第二路被 Duplicate 拒')
  assert.equal(active.size, 1, '注册台只有一份定义（幂等语义不变）')
  // 其一收尾：另一在途召唤仍持引用——warm 期间（计数>0）unregister 不被调用
  await releaseSummonPreset(refs, cache, id1, 'E')
  assert.deepEqual(reg.unregisterCalls, [], '其一收尾后定义仍存活（warm 保护）')
  assert.equal(cache.get(key), id, 'warm 期间缓存项仍在')
  // warm 期间再召唤：缓存命中，不重注册
  const id3 = await ensureSummonPreset(ctx, cache, param, refs)
  assert.equal(id3, id)
  assert.equal(reg.registerCalls, 2, '缓存命中不重注册（冷恢复 id 稳定前提不变）')
  // 双双收尾：注销被调恰好一次，缓存项清除（防下次缓存命中悬空 id）
  await releaseSummonPreset(refs, cache, id1)
  await releaseSummonPreset(refs, cache, id3)
  assert.deepEqual(reg.unregisterCalls, [id], '双双收尾后注销被调恰好一次（宿主 disposer 幂等）')
  assert.equal(active.has(id), false, '注册台定义已摘除')
  assert.ok(!cache.has(key), '缓存项清除')
  // 注销后同内容键再召唤：重新注册、id 稳定同键（引用计数重新起步）
  const id4 = await ensureSummonPreset(ctx, cache, param, refs)
  assert.equal(id4, id)
  assert.equal(reg.registerCalls, 3, '注销后重新注册（方案 A 预期：定义随召唤生命周期进出）')
  await releaseSummonPreset(refs, cache, id4)
  assert.deepEqual(reg.unregisterCalls, [id, id], '新引用归零再次注销')
})

test('T12 用完即注 ②：未知键/负数/无句柄 fail-open 不注销 + 非法入参静默返回', async () => {
  const warns = []
  const origWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  try {
    // 未知键：fail-open，warn 可见，不注销
    await releaseSummonPreset(createSummonPresetRefs(), createSummonPresetCache(), `${SUMMON_PRESET_ID_PREFIX}unknown`, 'E')
    assert.ok(warns.some((m) => m.includes('未知键') && m.includes('unknown')), JSON.stringify(warns))
    // 负数：钳回 0，不注销（fail-open）
    const refs = createSummonPresetRefs()
    const cache = createSummonPresetCache()
    let unregisterCalls = 0
    refs.set('id-neg', { refs: 0, unregister: async () => { unregisterCalls += 1 } })
    await releaseSummonPreset(refs, cache, 'id-neg')
    assert.equal(unregisterCalls, 0, '负数不注销')
    assert.equal(refs.get('id-neg').refs, 0, '计数钳回 0')
    assert.ok(warns.some((m) => m.includes('引用计数为负')), JSON.stringify(warns))
    // Duplicate 复用（无注销句柄）：归零 warn 保留，不尝试注销
    refs.set('id-nohandle', { refs: 1, unregister: null })
    await releaseSummonPreset(refs, cache, 'id-nohandle')
    assert.ok(warns.some((m) => m.includes('无注销句柄')), JSON.stringify(warns))
    assert.equal(refs.has('id-nohandle'), false, '无句柄 entry 同样出清（后续召唤走 Duplicate 重入）')
    // 非法入参：静默返回，零异常零 warn 增量
    const warnCount = warns.length
    await releaseSummonPreset(null, cache, 'id')
    await releaseSummonPreset(refs, null, 'id')
    await releaseSummonPreset(refs, cache, '')
    assert.equal(warns.length, warnCount, '非法入参静默返回')
  } finally {
    console.warn = origWarn
  }
})

test('T12 用完即注 ③：全链成功收尾注销——one-shot answer 返回后定义被注销（缓存项同步清除）', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't12-preset-ok-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
    assert.equal(r.answer, 'one-shot')
    const id = state.startSpecs[0].agentPreset
    assert.deepEqual(registry.unregisterCalls, [id], 'run 收尾（成功边沿）注销被调恰好一次')
    assert.equal(registry.active.has(id), false, '定义已从注册台摘除（preset 列表只保留主 expert 入口）')
    assert.equal(registry.registered.length, 1, 'registered 保留为曾注册历史（对账面）')
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T12 用完即注 ④：全链失败边沿计数回收——one-shot stopReason=error 抛出后注销被调', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't12-preset-fail-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
    ctx.subagents.startActivation = async (spec) => {
      state.startCalls += 1
      state.startSpecs.push(spec)
      return { childId: 'child-1', messageId: 'm1', result: Promise.resolve({ stopReason: 'error', output: [{ type: 'text', text: '炸了' }] }), dispose: async () => {} }
    }
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    await assert.rejects(() => summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} }), /专家执行未正常完成/)
    const id = state.startSpecs[0].agentPreset
    assert.deepEqual(registry.unregisterCalls, [id], '失败边沿同样归还引用并注销（成功与失败皆算收尾，兜底幂等）')
    assert.equal(registry.active.has(id), false)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T12 用完即注 ⑤：全链并发同键两召唤——先收尾者不注销（warm 保护），全部收尾后注销恰好一次', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't12-preset-concurrent-'))
  t.after(() => rmSync(dst, { recursive: true, force: true }))
  rosterFixture(dst, ['后端工程师'])
  const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
  // 受控发射：两次 startActivation 挂起，由测试逐个放行（放大在途窗口）
  const gates = []
  let n = 0
  ctx.subagents.startActivation = async (spec) => {
    state.startCalls += 1
    state.startSpecs.push(spec)
    const i = n++
    return { childId: `child-${i + 1}`, messageId: `m${i + 1}`, result: new Promise((resolve) => { gates[i] = resolve }), dispose: async () => {} }
  }
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p1 = summon.execute({ expert: '后端工程师', task: '任务A' }, { agent: {} })
  const p2 = summon.execute({ expert: '后端工程师', task: '任务B' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls < 2; i++) await tick()
  assert.equal(state.startCalls, 2)
  const ids = state.startSpecs.map((s) => s.agentPreset)
  assert.equal(ids[0], ids[1], '同专家同内容 → 同 preset id（并发共享同一引用计数）')
  assert.deepEqual(registry.unregisterCalls, [], '两召唤在途：定义必存活')
  gates[1]({ stopReason: 'completed', output: [{ type: 'text', text: 'B 完成' }] })
  const r2 = await p2
  assert.ok(r2.answer.includes('B 完成'))
  assert.deepEqual(registry.unregisterCalls, [], '其一收尾后另一在途召唤仍持引用——warm 期间 unregister 不被调用')
  gates[0]({ stopReason: 'completed', output: [{ type: 'text', text: 'A 完成' }] })
  const r1 = await p1
  assert.ok(r1.answer.includes('A 完成'))
  assert.deepEqual(registry.unregisterCalls, [ids[0]], '双双收尾后注销被调恰好一次')
  assert.equal(registry.active.has(ids[0]), false)
})

test('T10 agentPresetsService：cordis Proxy 形态（未声明 inject 的属性访问 throw）经 ctx.get 注入式面取服务', () => {
  // 真机形态复现（0.2.1-alpha.4）：ctx 是 cordis Proxy，未声明 inject 的服务
  // 属性访问直接 throw（ReflectService get trap，cordis lib/index.js:665-690），
  // 而 ctx.get 访问器（reflect.get mixin，无 inject 要求）可用——注入式读取
  // 必须优先，属性面首查在真机上即抛（旧实现缺陷）。
  const service = { register: async () => async () => {} }
  const throwingProp = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'get') return (name) => (name === 'agentPresets' ? service : undefined)
      throw new Error(`cannot get property "${String(prop)}" without inject`)
    },
  })
  assert.equal(agentPresetsService(throwingProp), service, '属性面 throw 的 ctx 经 get 访问器取到服务')
  // get 面优先于属性面（cordis ctx 上属性面对未注入服务是抛点，不是可用路径）
  assert.equal(agentPresetsService({ get: () => 'G', agentPresets: 'P' }), 'G')
  // 访问器与属性面皆不可用（宿主异常降级形态）→ undefined，由调用方 fail-fast 接管
  const allThrow = new Proxy({}, { get() { throw new Error('cannot get property "agentPresets" without inject') } })
  assert.equal(agentPresetsService(allThrow), undefined)
})

test('T10 真机回归：执行期 ctx 属性面抛错形态下 summon preset 通道全链成功（agentPresets 经 ctx.get 注入式面获取）', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't10-preset-proxy-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    const host = presetActivationHost({ providerContinuable: false })
    // 把注册台从属性面迁到 get 访问器面，并把属性面复刻成真机抛错形态：
    // cordis Proxy 对未声明 inject 的 agentPresets 属性访问 throw，get 可用。
    const registryApi = host.ctx.agentPresets
    delete host.ctx.agentPresets
    host.ctx.get = (name) => (name === 'agentPresets' ? registryApi : undefined)
    const cordisCtx = new Proxy(host.ctx, {
      get(target, prop, receiver) {
        if (prop === 'agentPresets') throw new Error('cannot get property "agentPresets" without inject')
        return Reflect.get(target, prop, receiver)
      },
    })
    // 属性面确认会抛（钉死 mock 形态本身，防回归时 mock 静默失真）
    assert.throws(() => cordisCtx.agentPresets, /without inject/)
    const descriptors = []
    cordisCtx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(cordisCtx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
    assert.equal(r.answer, 'one-shot')
    assert.equal(host.state.startCalls, 1)
    const spec = host.state.startSpecs[0]
    assert.ok(typeof spec.agentPreset === 'string' && spec.agentPreset.startsWith(SUMMON_PRESET_ID_PREFIX))
    // 注册台确经 get 注入式面走到：定义已注册（属性面在 mock 里只会 throw）
    assert.equal(host.registry.registered.length, 1)
    assert.equal(host.registry.registered[0].id, spec.agentPreset)
    assert.equal(host.registry.registered[0].plugins[0].config.prefix, 'persona 正文')
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T3 ②③ alpha.3/4 面 one-shot：summon 经 agentPreset 发射（request 零 persona/toolFilter，persona 经 preset 交付）', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't3-preset-oneshot-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    const r = await summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} })
    assert.equal(r.answer, 'one-shot')
    assert.equal(state.startCalls, 1)
    const spec = state.startSpecs[0]
    assert.equal(spec.provider, 'spawn')
    // request：agentPreset 键在、persona/toolFilter 死键绝不发送（宿主 manager 只读 agentPreset）
    assert.ok(typeof spec.agentPreset === 'string' && spec.agentPreset.startsWith(SUMMON_PRESET_ID_PREFIX))
    assert.ok(!('persona' in spec) && !('toolFilter' in spec))
    assert.ok(!('agentOptions' in spec)) // 无档案 → 键不存在（#19 语义不变）
    // per-summon preset 定义：persona 行携带专家 persona，收窄行 deny 全局层确证名
    assert.equal(registry.registered.length, 1)
    const def = registry.registered[0]
    assert.equal(def.id, spec.agentPreset)
    assert.equal(def.plugins[0].name, '@deepseek-ai/dsh-persona')
    assert.equal(def.plugins[0].config.prefix, 'persona 正文')
    const restrict = def.plugins[def.plugins.length - 1]
    assert.equal(restrict.id, 'summon-restrict')
    assert.ok(restrict.config.deny.includes('summon_expert'))
    assert.ok(restrict.config.deny.includes('list_experts'))
    // 组合级递归省略照常成立
    assert.ok(!JSON.stringify(def).includes('"tool-subagent"'))
    // T12 用完即注：run 收尾（成功边沿）后定义被注销（方案 A 裁决语义）
    assert.deepEqual(registry.unregisterCalls, [spec.agentPreset])
    assert.equal(registry.active.has(spec.agentPreset), false)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T3 ③/T6 preset 通道 agentOptions 键位：档案 model 经 request.agentOptions 直传（与 agentPreset 并存，preset 组合不携带 model）', async (t) => {
  guardResumeEnv(t)
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 't3-preset-model')
  const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { model: 'model-A' } })
  const r = await summonProfileExpert(descriptors)
  assert.equal(r.answer, 'one-shot')
  const spec = state.startSpecs[0]
  // 键位断言：agentPreset 与 agentOptions 两键并存于 request 顶层（宿主 manager
  // composition 只读 agentPreset 交付 persona；model 解析走 request.agentOptions，
  // T2 报告③两通道一致的实证钉子）
  assert.ok(typeof spec.agentPreset === 'string' && spec.agentPreset.startsWith(SUMMON_PRESET_ID_PREFIX))
  assert.equal(spec.agentOptions?.model, 'model-A', 'preset 通道 model 仍走 request.agentOptions 直传')
  assert.ok(!('persona' in spec) && !('toolFilter' in spec))
  // preset 组合面不携带 model：定义里无该值（persona 经 preset 行，model 经 request）
  assert.equal(registry.registered.length, 1)
  assert.ok(!JSON.stringify(registry.registered[0]).includes('model-A'), 'per-summon preset 定义不得内嵌档案 model')
  assert.equal(registry.registered[0].plugins[0].config.prefix, 'persona 正文')
})

test('T3 ③/T6 profile-allow 端到端 warn：preset 通道 summon 档案 tools.allow 触发降级 warn 且 deny-only 执法（组合行零 allow）', async (t) => {
  guardResumeEnv(t)
  guardProfilesEnv(t)
  const f = makeProfileFixture(t, 't3-preset-allow')
  const { ctx, state, registry } = presetActivationHost({ providerContinuable: false })
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst: f.dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: f.root, profilesPaths: { homePath: f.homePath, projectPath: f.projectPath } })
  f.writeProfiles({ 测试专家: { tools: { allow: ['bash', 'read'] } } })
  const warns = []
  const origWarn = console.warn
  console.warn = (m) => warns.push(String(m))
  let r
  try {
    r = await summonProfileExpert(descriptors)
  } finally {
    console.warn = origWarn
  }
  assert.equal(r.answer, 'one-shot')
  // 端到端 warn：单测只钉了 buildPresetChannelToolFilter 纯函数，这里钉召唤全链
  // 恰好一次降级提示（既有 allow 降级文案，tools.allow + 暂不执法 关键词）
  const allowWarns = warns.filter((m) => m.includes('tools.allow') && m.includes('暂不执法'))
  assert.equal(allowWarns.length, 1, `全链恰一次 allow 降级 warn：${JSON.stringify(warns)}`)
  const spec = state.startSpecs[0]
  assert.ok(typeof spec.agentPreset === 'string' && spec.agentPreset.startsWith(SUMMON_PRESET_ID_PREFIX))
  assert.ok(!('persona' in spec) && !('toolFilter' in spec))
  // 降级执法面：restrict 行 deny-only（递归防护 deny 求交结果），allow 绝不进组合
  assert.equal(registry.registered.length, 1)
  const def = registry.registered[0]
  const restrict = def.plugins[def.plugins.length - 1]
  assert.equal(restrict.id, 'summon-restrict')
  assert.ok(Array.isArray(restrict.config.deny) && restrict.config.deny.includes('summon_expert') && restrict.config.deny.includes('list_experts'), 'deny-only 执法保留递归防护名单')
  assert.ok(!('allow' in restrict.config) && !JSON.stringify(def).includes('"allow"'), 'allow 白名单绝不进 preset 组合行')
})

test('T3 ② 门禁能力分支：无 agentPreset 能力且缺 persona/toolFilter → 既有硬门禁原样 fail-fast；fork 形态语义不变', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't3-gate-'))
  try {
    rosterFixture(dst, ['后端工程师'])
    // alpha.4 fork 形态（capabilities 无 persona/toolFilter/agentPreset）：
    // 直传分支硬门禁原样保留——fail-fast 语义与改动前一致（无回归）
    const { ctx, provider } = activationHost({ providerContinuable: false })
    provider.capabilities = { agentOptions: true, outputSchema: true, depthLimit: true }
    const descriptors = []
    ctx.tools.register = (d) => descriptors.push(d)
    registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }) })
    const summon = descriptors.find((d) => d.name === 'summon_expert')
    await assert.rejects(() => summon.execute({ expert: '后端工程师', task: '任务' }, { agent: {} }), /不支持 persona 注入/)
  } finally {
    rmSync(dst, { recursive: true, force: true })
  }
})

test('T3 ③ alpha.3/4 面 continuable：startContinuable spec 顶层携带 agentPreset（rc.2 平铺）；续跑链路行为保持', async (t) => {
  guardResumeEnv(t)
  const dst = mkdtempSync(join(tmpdir(), 't3-preset-resume-'))
  t.after(() => rmSync(dst, { recursive: true, force: true }))
  rosterFixture(dst, ['后端工程师'])
  const { ctx, state, registry, emitEnd } = presetActivationHost()
  const descriptors = []
  ctx.tools.register = (d) => descriptors.push(d)
  registerExpertTools(ctx, { dst, getExpertContentImpl: () => ({ content: 'persona 正文' }), autoClaimCwd: dst })
  const summon = descriptors.find((d) => d.name === 'summon_expert')
  const p = summon.execute({ expert: '后端工程师', task: '实现 T3 的接口层' }, { agent: {} })
  for (let i = 0; i < 200 && state.startCalls === 0; i++) await tick()
  assert.equal(state.startCalls, 1)
  const spec = state.startSpecs[0]
  assert.ok(typeof spec.agentPreset === 'string' && spec.agentPreset.startsWith(SUMMON_PRESET_ID_PREFIX))
  assert.ok(!('persona' in spec) && !('toolFilter' in spec))
  assert.equal(registry.registered.length, 1)
  assert.equal(registry.registered[0].id, spec.agentPreset)
  await tick()
  // 首轮中断 → 恰好一续跑 turn → 完成（断点续跑行为与直传通道一致）
  emitEnd({ id: 'child-1', stopReason: 'error', lastAssistantMessage: [{ type: 'text', text: '（中断）' }] })
  for (let i = 0; i < 200 && state.sendMessageCalls.length === 0; i++) await tick()
  assert.equal(state.sendMessageCalls.length, 1)
  emitEnd({ id: 'child-1', stopReason: 'completed', lastAssistantMessage: [{ type: 'text', text: '接口层完成' }] })
  const r = await p
  assert.ok(r.answer.includes('接口层完成'))
  assert.ok(r.answer.includes('断点续跑'))
  // T12 用完即注：续跑完成收尾后注销（在途窗口——首轮中断+续跑——定义始终存活，
  // 中断自动续跑发生在 settle 前，计数>0 保护不变）
  assert.deepEqual(registry.unregisterCalls, [spec.agentPreset])
})

// T3 ③ 副本漂移对账：cordis.patch.yml preset 行（权威源=agent.cordis.yml，生成器
// 产出）的插件行结构 − persona 行 − delegation 组 ≡ summonPresetBasePlugins()
// （行序+id+name）。改 standing 组合不改副本 → 此用例红（评审时人工核对
// section 等长文本的字节等值——结构性对账之外的已知残余）。
const parsePatchPresetRows = (patchText) => {
  const lines = patchText.split('\n')
  const presetIdx = lines.findIndex((l) => l.trim() === '- id: preset-expert-orchestrator')
  assert.ok(presetIdx >= 0, 'preset-expert-orchestrator 行存在')
  const pluginsIdx = lines.findIndex((l, i) => i > presetIdx && l.trim() === 'plugins:')
  assert.ok(pluginsIdx > presetIdx, 'preset 行 config.plugins 存在')
  const rows = []
  for (let i = pluginsIdx + 1; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)- id: (.+)$/)
    if (!m) continue
    const level = m[1].length === 8 ? 0 : m[1].length === 12 ? 1 : -1
    if (level < 0) continue
    let name = null
    for (let j = i + 1; j < lines.length; j++) {
      const nm = lines[j].match(/^(\s*)name: (.+)$/)
      if (nm && nm[1].length === m[1].length + 2) { name = nm[2]; break }
      if (lines[j].match(/^(\s*)- id: /)) break
    }
    rows.push({ level, id: m[2], name })
  }
  return rows
}
const flattenRows = (list) =>
  list.flatMap((row) => {
    if (row.name?.replaceAll("'", '') === 'cordis:group') return row.config.map((c) => ({ id: c.id, name: c.name }))
    return [{ id: row.id, name: row.name }]
  })
test('T3 ③ 副本漂移对账：patch preset 组合 − persona − delegation ≡ summonPresetBasePlugins（结构）', () => {
  const rows = parsePatchPresetRows(T14_PATCH)
  const top = rows.filter((r) => r.level === 0)
  // persona 行（被专家 persona 替换）与 delegation 组（组合级递归省略）为刻意差异面
  assert.equal(top[0].id, 'persona')
  const delegation = top.find((r) => r.id === 'delegation')
  assert.ok(delegation, 'standing preset 保留 delegation 组（编排者自己需要派生面）')
  const kept = top.filter((r) => r.id !== 'persona' && r.id !== 'delegation')
  const patchFlatten = flattenRows(kept.map((row) => {
    if (row.name?.replaceAll("'", '') !== 'cordis:group') return row
    // 组内孩子 = delegation 之后、下一 top 行之前的 level-1 行
    const start = rows.indexOf(row) + 1
    const end = rows.findIndex((x, i) => i >= start && x.level === 0)
    return { id: row.id, name: row.name, config: rows.slice(start, end === -1 ? rows.length : end).map((c) => ({ id: c.id, name: c.name?.replaceAll("'", '') })) }
  }))
  assert.deepEqual(patchFlatten.map((r) => ({ id: r.id, name: r.name?.replaceAll("'", '') ?? r.name })), summonPresetBasePlugins().flatMap((row) => row.group ? row.config.map((c) => ({ id: c.id, name: c.name })) : [{ id: row.id, name: row.name }]))
  // delegation 组子行被刻意省略的钉子：派生面名字全部只存在于 standing patch
  const delegationIds = rows.filter((r) => r.level === 1).map((r) => r.id)
  for (const n of ['tool-subagent', 'tool-subagent-fork', 'tool-subagent-control']) {
    assert.ok(delegationIds.includes(n), `delegation 组应含 ${n}（省略钉子）`)
    assert.ok(!summonPresetBasePlugins().some((r) => JSON.stringify(r).includes(`"${n}"`)), `副本不得含 ${n}`)
  }
  // DSH 0.4 移除 workflow 系列包：standing preset 不得再引用这三行
  for (const n of ['workflow-ptc', 'tool-workflow', 'tool-ralph']) {
    assert.ok(!delegationIds.includes(n), `delegation 组不得再含 ${n}（DSH 0.4 已移除该包）`)
  }
  // DSH 0.3/0.4 的 tool-subagent 配置键：旧键保留给 0.2 及更早宿主，新键必须同时在场
  assert.match(T14_PATCH, /modelSelection: true/)
  assert.match(T14_PATCH, /modelDiscovery: true/)
})
