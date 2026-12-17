# T42（v3.0.3）宿主版本声明 0.2.2/0.2.3 元组分支静态 semver 矩阵验证记录

- 任务：v3.0.3 发布收口——宿主版本声明覆盖更新后的静态复验；沿 T41（v2.8 M8-3）先例。基线 origin/main be7cfc2（3.0.2，已含上游 `>=0.3.0-alpha.1 <0.4.0-0` 分支与 0.3.0 seam 运行时适配）；此前按陈旧基线做、已被裁决放弃的 3.0.2 本地增量按裁决重做为 3.0.3（裁决链：用户 m00167 暂停 → m00251 按推荐 3.0.3 重做）。
- 范围：`package.json` 的 `engines.dsh` 与 `peerDependencies["@deepseek-ai/dsh-tools"]` 两条声明在 0.1.x / 0.2.x / 0.3.x 三代宿主线上的区间覆盖核验——**静态矩阵法**。本轮区间**有变更**（3.0.3 各追加两分支，见 §二），与 T41 的「区间未变复验」性质不同。
- 方法：零依赖自实现 npm semver 区间成员判定（严格预发布比较序 + npm「候选带预发布时，区间内须存在同 `[major,minor,patch]` 元组且带预发布的比较器」规则），对每行断言 engines/peer 双列期望值；脚本 `scripts/semver-matrix.mjs`（区间从 `package.json` 现值读取，不自拷字面；退出码非 0 即失败）。同元组拆分结论已在留档轮与真实 npm semver **7.8.4** 交叉验证一致；本轮 14 行期望值逐行按 npm 语义推演核对（未照抄旧档）。
- 验证日期：2026-12-17。

## 一、结论

**14/14 行全过（exit 0）：0.1.6-alpha 线（peer-only）、0.1.7-alpha.2、0.2.0-rc.1、0.2.1-alpha.1、0.2.1、0.2.2-alpha.1/0.2.2-rc.2、0.2.3-alpha.3 在 engines/peer 双列命中；0.3.0-rc.1/0.3.0-rc.2/0.3.0 在 engines 命中（上游 3.0.2 已声明 `>=0.3.0-alpha.1`，本轮不越权改动）、peer 落选（上游 peer 未声明任何 0.3.x 线，本轮仅补 0.2.2/0.2.3 分支）；0.1.7-alpha.1、0.3.1-alpha.x、0.4.0-rc.1 正确落选。**

## 二、区间原文（本轮变更后，3.0.3）

```
engines.dsh          = ">=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0"
peer dsh-tools       = ">=0.1.6-alpha.1 <0.1.7-0 || >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0"
```

变更内容：相对 3.0.2 基线，engines/peer 各追加 `>=0.2.2-0 <0.2.3-0`（0.2.2 patch 预发布线）与 `>=0.2.3-0 <0.3.0-0`（0.2.3 patch 预发布线）两分支；上游 3.0.2 的 engines `>=0.3.0-alpha.1 <0.4.0-0` 分支保留不动，0.3.0 线上游已声明、本轮不重复添加。

## 三、矩阵实测输出（2026-12-17，exit 0）

```
engines.dsh      = ">=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0"
peer dsh-tools   = ">=0.1.6-alpha.1 <0.1.7-0 || >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0"

version          engines  peer    note
0.1.6-alpha.1    false   true    PASS  peer-only 0.1.6-alpha line (kept since 2.5.1)
0.1.7-alpha.1    false   false   PASS  negative: alpha.1 < alpha.2 on the same tuple
0.1.7-alpha.2    true    true    PASS  old-generation host (verified generation)
0.2.0-rc.1       true    true    PASS  rc branch appended in 2.5.4
0.2.1-alpha.1    true    true    PASS  long-running host line
0.2.1            true    true    PASS  stable within >=0.2.1-0
0.2.2-alpha.1    true    true    PASS  0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3 (was supported but undeclared)
0.2.2-rc.2       true    true    PASS  0.2.2 tuple branch >=0.2.2-0 <0.2.3-0 — newly declared in 3.0.3
0.2.3-alpha.3    true    true    PASS  0.2.3 tuple branch >=0.2.3-0 <0.3.0-0 — newly declared in 3.0.3; one branch per 0.2.x patch tuple
0.3.0-rc.1       true    false   PASS  engines: >=0.3.0-alpha.1 floor (upstream 3.0.2) admits rc.1; peer: no 0.3.x branch
0.3.0-rc.2       true    false   PASS  engines: within >=0.3.0-alpha.1 <0.4.0-0 (upstream 3.0.2); peer unchanged
0.3.0            true    false   PASS  engines: stable within >=0.3.0-alpha.1 <0.4.0-0; peer: 0.3.x undeclared (upstream)
0.3.1-alpha.1    false   false   PASS  negative (known limitation): same-tuple prerelease comparator sits on (0,3,0), candidate on (0,3,1)
0.4.0-rc.1       false   false   PASS  negative: excluded by the <0.4.0-0 upper bound (numeric-0 sorts before rc)
MATRIX: 14/14
```

## 四、判定细节（避免后世误读；机制均溯源 T41 记录 §四）

1. **0.2.x patch 预发布线每元组需自分支（本轮拆分缘由）**：候选带预发布须被同 `[major,minor,patch]` 元组带预发布比较器接纳（T41 §四.1）。单条 `>=0.2.2-0 <0.3.0-0` 的比较器元组是 `(0,2,2)`，对 `(0,2,3)` 元组的 `0.2.3-alpha.x` 不生效；遂拆为 `>=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0` 两个元组分支（拆分结论留档轮已经 npm semver 7.8.4 交叉验证坐实：`satisfies('0.2.3-alpha.3', '>=0.2.2-0 <0.3.0-0')` = false、`satisfies('0.2.3-alpha.3', '>=0.2.3-0 <0.3.0-0')` = true）。上界 `-0` 反挡同元组预发布：`-0` 的数字标识先于字母数字标识（`0.3.0-0 < 0.3.0-alpha.1`），故 alpha 预发布被拒。
2. **0.3.x 双列期望不对称（本轮与留档轮差异点）**：engines 侧上游 3.0.2 已把 0.3.0 线下界放到 `alpha.1`，故 `0.3.0-rc.1`（同元组预发布序 alpha.1 < rc.1）、`0.3.0-rc.2` 与 `0.3.0` 稳定线均命中；peer 侧上游保持历史区间、未声明任何 0.3.x 线，`(0,3,0)` 元组无预发布比较器，`0.3.0-rc.1/0.3.0-rc.2`（同元组规则拒收）与 `0.3.0` 稳定版（区间不含）均落选——**peer 0.3.x 空缺是上游现状，本轮不越权补齐**。
3. **0.3.1-alpha.x 落选（已知局限）**：唯一带预发布比较器落在 `(0,3,0)` 元组、候选在 `(0,3,1)` 元组，同元组规则拒收（方向与机制 1 相同）。`0.4.0-rc.1` 落选——上界 `<0.4.0-0` 自带预发布且 `-0` 排序先于 `rc`（同 T41 §四.2 的不对称机制反向适用）。

## 五、验证边界（用户裁决 1B，沿 T41/2.6.0–2.9.1 立场）

本记录为**静态声明面**验证（本轮 3.0.3 区间扩展面）。活证据=本插件当前会话运行于 3.0.2 基线宿主（preset 激活 + summon 工具注册成功）。0.2.2/0.2.3 行的宿主侧依据=CHANGELOG 2.14.2 / 2.14.3 / 3.0.1 的宿主兼容修复记录（静态+历史证据，无新活测）。待补测项=客户端三贡献（inject 通道）、重启级实测，沿用「待用户重启后补测」标注。
