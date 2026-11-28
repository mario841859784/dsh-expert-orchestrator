# 发版留痕：2.14.3（2026-11-28）

- **版本三点 bump**：package.json:4 / dsh.plugin.json:4 / lib/index.js:95（2.14.2 → 2.14.3）；CHANGELOG 新增 `[2.14.3] — 2026-11-28`（Fixed）。
- **内容面**：issue #3 GUI 修复（wrapper 变体）——cordis.patch.yml row2 `./lib/remote.js` → `./lib/remote-host/index.mjs`（id=expert-sources-remote 不动），新增随包发布内嵌子 manifest `lib/remote-host/package.json`（name=`dsh-expert-orchestrator-remote-host`、无任何 `dsh.*` 段）+ 一行 ESM re-export `lib/remote-host/index.mjs`（保类身份）；生成器模板 lib/expert-gestures.js `buildDeclarationPatch` 同步（T14「build 产物一致」cordis.patch.yml 字节可复现保持）。根因与机制详见 CHANGELOG [2.14.3]。
- **修复验证（宿主 0.2.3-alpha.2 真实 ClientModuleRegistry 探针）**：row2 锚定 file URL → resolveMeta=null（不再贡献 client source）；reconcilePackage 无 throw、table 建立；wrapper import 的 default/named 与 lib/remote.js 三向一致。agent 侧只读核实：`anchorInsertedPluginNames`（dsh-app-boot lib/index.js:11663-11671）把 `./` 行锚定为 patch 旁 file URL 后直接 import 加载服务，不依赖包根 manifest 推断。
- **门禁复跑（发版提交时点）**：npm test 632 tests / 630 pass / 0 fail / 2 skipped；mutation gate（`DSH_EXPERT_MUTANTS=1 npm test`）664 tests / 663 pass / 0 fail / 1 skipped（31 变异点全捕获零逃逸）。`npm pack --dry-run` 实证 `lib/remote-host/index.mjs` + `lib/remote-host/package.json` 两文件入 tarball（dsh-expert-orchestrator-2.14.3.tgz）。
- **宿主影响面（如实）**：修复宿主 0.2.1-rc.2 / 0.2.2-rc.2 / 0.2.3-alpha.2 上 client-modules registry 同包双 Loader source throw 导致的三个 GUI 客户端贡献缺失（plugins.bundle.config / sidebar.right.pane.tab / conversation.session.header.actions）。
- **npm publish**：`npm publish`（本机 ~/.npmrc 凭据）→ registry dist-tags 实证 latest=2.14.3。
