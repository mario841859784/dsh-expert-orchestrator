# 发版留痕：3.0.3（2026-12-18）

- **版本三点 bump**：package.json:4 / dsh.plugin.json:4 / lib/index.js:95（3.0.2 → 3.0.3）；CHANGELOG 新增 `[3.0.3]` 条目（[3.0.2] 条目与上游 seam 代码零触碰）。
- **内容面**：engines.dsh 与 peer dsh-tools 补 0.2.2/0.2.3 宿主 tuple 分支；`scripts/semver-matrix.mjs` 与 `docs/internal/verification/T42-v303-host-semver-matrix.md` 入库；README.md / README.zh.md 补说明；CHANGELOG `[3.0.3]`。
- **git 提交**：`9b7ba60 fix: declare 0.2.2/0.2.3 host tuple branches in engines & peer; matrix script + T42 record (3.0.3)`（仅 6 M + 2 untracked 共 8 项，工作树随后干净）。push：`be7cfc2..9b7ba60 main -> main`（普通 push，无 force/lease 外参数）。git 提示 `.git/hooks/commit-msg` 因未设可执行位被忽略（git 原生提示，不影响提交内容，如实记录）。
- **门禁复跑（发版提交时点，编排者验收数据引用）**：semver matrix 14/14 exit 0；npm test 305 tests / 303 pass / 0 fail / 2 skipped（环境性 skip）。T42 验证记录已入库（docs/internal/verification/T42-v303-host-semver-matrix.md）。
- **files 白名单（惯例维持，未改动）**：`scripts/` 历来不入 npm 包（sync-deploy.mjs 头注释自证：「scripts/ 从不在 files 白名单，惯例同 scan-persona-vars 等三个门禁 CLI」）。本次不改动 files 白名单，`npm pack dsh-expert-orchestrator@3.0.3 --dry-run` 抽查实证：scripts/ 命中 0，总 64 files（lib / skills / expert-lessons / expert-methods / 各 yml / README×2 / CHANGELOG 等，与白名单一致）。
- **npm publish 实证**：2026-12-18 01:44 本机 `npm publish`（~/.npmrc 凭据，无 OTP/2FA 拦截、无拒绝）→ `+ dsh-expert-orchestrator@3.0.3`；tarball `dsh-expert-orchestrator-3.0.3.tgz`，package size 323.3 kB / unpacked 927.9 kB，shasum `6c2610dd94057f74f14516edcc4a0b483e7796cf`。registry 传播约 1 分钟后 `npm view dsh-expert-orchestrator dist-tags.latest` 实证 **3.0.3**（轮询第 5 次，前 4 次为 CDN 缓存残留 3.0.2）。
- **部署对账（sync-deploy status，2026-12-18 02:17 实测）**：
  - npm latest：3.0.3。
  - 本地工作区：3.0.3 @ 9b7ba60。
  - **NAS web profile：3.0.3 —— 已最新**（`node scripts/sync-deploy.mjs nas` 升级；远端实测 profile package.json dependencies 已指向 `^3.0.3`，node_modules 内 dsh-expert-orchestrator/package.json version=3.0.3）。如实注记：脚本远端 pnpm install 收尾进程在留痕时点仍在运行（33 分钟、~0.6% CPU，疑似经 7890 代理网络缓滞），目标包已实装、status 判已最新；收尾进程不做人工干预。
  - **Mac desktop：实装 3.0.2 —— 脚本能力现状如实报告，未强造**。实测 `~/.dsh/profiles/desktop/node_modules/dsh-expert-orchestrator` 为 2026-12-15 装入的**真实 npm 副本**（目录形态，非 symlink，指向工作树的假设不成立）；而 sync-deploy 的 mac 流语义为「git fetch + 与 origin/main 对比（工作树已 9b7ba60 一致）+ 重启宿主提醒」，**没有重装 desktop 副本的子命令**。按任务约束（脚本缺对应子命令则报告、不强造），desktop 副本升级需后续补脚本能力或人工 `npm i -g/-P` 该 profile，本次未动。
  - **NAS web 宿主重启不做**：属 fnOS 应用用户 Harness，ssh 用户 kill 必 EPERM，**须用户在 fnOS appcenter UI 操作**（脚本既有结论）。
- **tag 惯例**：3.0.x 系列各版（3.0.1 / 3.0.2）均未打 tag；本次同样**不打 tag**。佐证：sync-deploy status 输出「最近 tag v2.14.2」（2.x 时代最后打 tag 的版本）。
- **待补测项**：客户端三贡献（desktop 宿主 / NAS web 宿主重启后 / 新会话实际发射链）与重启级实测——**宿主重启后验证**（NAS 须用户 appcenter UI 重启；desktop 副本升级完成后重启）。
