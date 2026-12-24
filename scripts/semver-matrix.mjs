#!/usr/bin/env node
// scripts/semver-matrix.mjs — T42（v3.0.3）起、T43（v3.1.0）扩展的 engines/peer 双列静态 semver 矩阵。
// 零依赖自实现 npm semver 区间成员判定（严格预发布比较序 + 同 [major,minor,patch] 元组预发布比较器规则），
// 区间从 package.json 现值读取（不自拷字面）。退出码非 0 即失败。
// 机制依据：docs/internal/verification/T41-peer-semver-matrix.md §四。
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const ENGINES = pkg.engines.dsh;
const PEER = pkg.peerDependencies['@deepseek-ai/dsh-tools'];

// ---- semver 解析与比较 ----
function parseVersion(v) {
  const m = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/.exec(v);
  if (!m) throw new Error(`invalid semver: ${v}`);
  const prerelease = m[4] ? m[4].split('.').map(p => /^\d+$/.test(p) ? Number(p) : p) : null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease };
}

function comparePrerelease(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;   // 有预发布 > 无预发布
  if (!b) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i], y = b[i];
    if (x === undefined) return -1; // 前缀相等时，字段更多者更大
    if (y === undefined) return 1;
    if (typeof x === 'number' && typeof y === 'number') { if (x !== y) return x < y ? -1 : 1; }
    else if (typeof x === 'string' && typeof y === 'string') { if (x !== y) return x < y ? -1 : 1; }
    else return typeof x === 'number' ? -1 : 1; // 数字标识先于字母数字标识
  }
  return 0;
}

function cmp(a, b) {
  const d = [a.major - b.major, a.minor - b.minor, a.patch - b.patch].find(d => d !== 0);
  return d !== undefined ? Math.sign(d) : comparePrerelease(a.prerelease, b.prerelease);
}

// ---- 区间解析与成员判定 ----
const RE = /^(>=|<=|>|<|=)\s*v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/;

function parseRange(range) {
  return range.split('||').map(set =>
    set.trim().split(/\s+/).map(token => {
      const m = RE.exec(token);
      if (!m) throw new Error(`unsupported comparator: ${token}`);
      const ver = { major: Number(m[2]), minor: Number(m[3]), patch: Number(m[4]), prerelease: m[5] ? m[5].split('.').map(p => /^\d+$/.test(p) ? Number(p) : p) : null };
      return { op: m[1], ver };
    })
  );
}

function matchesComparator(c, v) {
  const d = cmp(v, c.ver);
  switch (c.op) {
    case '>':  return d > 0;
    case '>=': return d >= 0;
    case '<':  return d < 0;
    case '<=': return d <= 0;
    case '=':  return d === 0;
  }
}

function satisfies(v, range) {
  const sets = parseRange(range);
  return sets.some(set => {
    // npm 规则：候选带预发布时，须存在同 [major,minor,patch] 元组且带预发布的比较器
    if (v.prerelease) {
      const ok = set.some(c => c.ver.prerelease && c.ver.major === v.major && c.ver.minor === v.minor && c.ver.patch === v.patch);
      if (!ok) return false;
    }
    return set.every(c => matchesComparator(c, v));
  });
}

// ---- 矩阵断言 ----
// 期望值逐行按 npm 严格 semver 语义推演（禁止照抄旧档）：0.3.0 系行 engines 命中
// （上游 3.0.2 下界=alpha.1）、peer 落选（上游 peer 未声明任何 0.3.x 线）。
const CASES = [
  ['0.1.6-alpha.1', false, true,  'peer-only 0.1.6-alpha line (kept since 2.5.1)'],
  ['0.1.7-alpha.1', false, false, 'negative: alpha.1 < alpha.2 on the same tuple'],
  ['0.1.7-alpha.2', true,  true,  'old-generation host (verified generation)'],
  ['0.2.0-rc.1',    true,  true,  'rc branch appended in 2.5.4'],
  ['0.2.1-alpha.1', true,  true,  'long-running host line'],
  ['0.2.1',         true,  true,  'stable within >=0.2.1-0'],
  ['0.2.2-alpha.1', true,  true,  '0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3 (was supported but undeclared)'],
  ['0.2.2-rc.2',    true,  true,  '0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3'],
  ['0.2.3-alpha.3', true,  true,  '0.2.3 tuple branch >=0.2.3-0 <0.3.0-0 — newly declared in 3.0.3; one branch per 0.2.x patch tuple'],
  ['0.3.0-rc.1',    true,  false, 'engines: >=0.3.0-alpha.1 floor (upstream 3.0.2) admits rc.1; peer: no 0.3.x branch'],
  ['0.3.0-rc.2',    true,  false, 'engines: within >=0.3.0-alpha.1 <0.4.0-0 (upstream 3.0.2); peer unchanged'],
  ['0.3.0',         true,  false, 'engines: stable within >=0.3.0-alpha.1 <0.4.0-0; peer: 0.3.x undeclared (upstream)'],
  ['0.3.1-alpha.1', false, false, 'negative (known limitation): same-tuple prerelease comparator sits on (0,3,0), candidate on (0,3,1)'],
  ['0.4.0-alpha.0', false, false, 'negative: alpha.0 < alpha.1 on the same tuple (range floor is >=0.4.0-alpha.1)'],
  ['0.4.0-alpha.1', true,  true,  '0.4.0-alpha.1 tuple branch appended in 3.1.0 — running host'],
  ['0.4.0-rc.1',    true,  true,  '0.4.0 tuple branch appended in 3.1.0 — includes rc prereleases'],
  ['0.4.0',         true,  true,  '0.4.0 stable within >=0.4.0-alpha.1 <0.5.0-0'],
  ['0.4.1-alpha.1', false, false, 'negative (known limitation): same-tuple prerelease comparator sits on (0,4,0), candidate on (0,4,1)'],
  ['0.5.0-alpha.1', false, false, 'negative: excluded by the <0.5.0-0 upper bound'],
];

let pass = 0, fail = 0;
console.log('engines.dsh      = ' + JSON.stringify(ENGINES));
console.log('peer dsh-tools   = ' + JSON.stringify(PEER));
console.log('');
console.log('version          engines  peer    note');
for (const [version, eExp, pExp, note] of CASES) {
  const v = parseVersion(version);
  const e = satisfies(v, ENGINES), p = satisfies(v, PEER);
  const ok = e === eExp && p === pExp;
  ok ? pass++ : fail++;
  console.log(`${version.padEnd(16)} ${String(e).padEnd(7)} ${String(p).padEnd(7)} ${ok ? 'PASS' : 'FAIL'}  ${note}`);
}
console.log(`MATRIX: ${pass}/${CASES.length}`);
process.exitCode = fail > 0 ? 1 : 0;
