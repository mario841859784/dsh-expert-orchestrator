/**
 * dsh-expert-orchestrator — client bundle（专家来源设置面板）
 *
 * 宿主装载契约（对照 dsh-client-modules 校验与 MichengAI/dsh-agency-agents 先例）：
 *   - CJS 包裹：banner `window.__ModuleLoader__.load({ id, factory: (require) => {`，
 *     footer `return module.exports; } });`；externals 限平台冻结 seed 表
 *     （react 与 @deepseek-ai/dsh-client-ui-primitives，后者 v2.13.9 起消费——
 *     宿主 web shell staticModules 与 react 同级注入的组件 kit，原生网页搜索设置页同款；
 *     0.1.x 代宿主 seed 表用无 scope 名，require 做两形态探测）。
 *   - v2.13.9 设置页换皮：控件/弹窗/徽标/披露全部换 kit 原子组件
 *     （Switch/Button/Input/Modal/StateDot/Tag/Pill/DisclosureRow），组件 CSS 与
 *     明暗主题跟随宿主（kit 样式由 shell 样式表供给）；本文件残余 CSS 仅布局层，
 *     仍全量 token 化零 hex。数据通道/Remote 契约/交互流不变（换皮不换骨）。
 *   - 入口导出 `inject`（宿主客户端服务名数组）与 `apply(ctx) => disposer`。
 *   - 面板注册：`ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({name, key, locale}, render))`（keyed，key = 组合包 npm 包名）。
 *   - 数据通道：Typert Remote（`ctx.remote.$mount(TYPERT_REMOTE)` 后 `ctx.get('remote.expertSources')`）；
 *     所有写操作经 Remote 调 host 侧，host 落 profile settings.yaml 顶层 `expert-sources` 键
 *     （ctx.settings.installSection/mutate，乐观锁 revision 随快照返回）。
 *   - 严格 descriptor 与 host 共用本文件导出的 EXPERT_SOURCES_DESCRIPTORS，避免两侧契约漂移；
 *     codec 同时带 `create()`（alpha.2）与 `schema`（alpha.1）两种形态（本机宿主 0.1.6-alpha.1）。
 *
 * Remote 契约（与 docs/source-management-design.md 最小接口清单及 host lib/remote.js 方法集对应）：
 *   namespace/service 均为 `expertSources`；descriptor id 形如
 *   `dsh-expert-orchestrator#expertSources/<method>`。方法集：
 *     getSources()                                        → SourcesSnapshot
 *     addSource(input{url,name}, expectedRevision)        → SourcesSnapshot
 *     removeSource(id, expectedRevision)                  → SourcesSnapshot
 *     setSourceEnabled(id, enabled, expectedRevision, ackRisks)  → SourcesSnapshot
 *       （M3 安全确认门：非注册表来源首次启用，未携带 ackRisks:true 时 host 返回
 *        需确认标记且不生效；客户端弹确认对话框（告知：第三方来源 persona 将进入
 *        模型上下文，已过自动扫描但非安全审查），用户确认后带 ackRisks:true 重发，
 *        拒绝则保持停用。停用与注册表来源不受影响。最终签名以 host 侧投递说明为准。）
 *     downloadSource(id, channel<'github'|'cdn'>, rev, ackScan)  → SourcesSnapshot
 *       （下载扫描确认门：sha256 验签通过但内容扫描命中时，host 返回 scanFindings +
 *        confirmRequired 标记且不落地安装；客户端弹双语警告对话框（列命中明细，明示
 *        「已过 sha256 验签；内容为第三方 persona，自动扫描非安全审查」），确认后带
 *        ackScan:true 重发，取消则中止。skippedSymlinks 清单随快照返回，来源行内展示。
 *        标记/字段命名以 host 侧投递说明为准，客户端按宽松形态兼容。）
 *     updateSource(id, channel<'github'|'cdn'>, rev, ackScan)    → SourcesSnapshot（同上扫描确认门）
 *     setMirrorPrefixes(prefixes: string[], rev)          → SourcesSnapshot
 *     setDedupChoice(key, sourceId, rev)                  → SourcesSnapshot
 *       （T4 智能去重：pin 某去重组的代表来源；key 为快照 dedupGroups[].key
 *        不透明字符串原样回传，sourceId 必须为组内成员；host 乐观锁拒绝过期 rev。）
 *     clearDedupChoice(key, rev)                          → SourcesSnapshot（恢复默认代表规则）
 *   快照新增顶层 `dedupGroups[]`（仅含启用来源中 >1 成员的组：
 *     {key, members:[{sourceId,file,name,title}], representative:{sourceId,file}, rule}，
 *     rule ∈ agency-path-pair(中英对照) | mixed | name-match(同名)；非代表成员在
 *     merged 花名册标注 shadowed，仅展示降级、不动文件）与 `recommendedNote`
 *     （registry 顶层双语推荐说明透传）；registry 来源行新增 `recommended` 标记。
 *   下载/验签/安全扫描均在 host 侧执行（UI 不直接发起 GitHub 请求，规避浏览器 CORS）。
 *   cordis.patch.yml 需由 host 侧插入根服务 `expert-sources-remote → dsh-expert-orchestrator/remote`。
 */

window.__ModuleLoader__.load({
	id: "dsh-expert-orchestrator",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

		//#region 外部模块（平台冻结 seed 表内：react / dsh-client-ui-primitives）
		var reactModule = require("react");
		var React = reactModule != null && typeof reactModule.createElement === "function"
			? reactModule
			: reactModule.default;
		if (React == null || typeof React.createElement !== "function") {
			throw new Error("dsh-expert-orchestrator client: react 不可用");
		}
		// v2.13.9 组件 kit：@deepseek-ai/dsh-client-ui-primitives 为宿主 web shell 静态
		// seed 模块（与 react 同级，原生网页搜索设置页同款）。0.2.x 代宿主用 @deepseek-ai/
		// 前缀名，0.1.x 代（docs/source-management-design.md §契约，0.1.6-alpha.1 实测表）
		// 用无 scope 名——两形态依次探测；kit 缺席或成员不合预期时**不抛错**：设置面板
		// 降级为错误占位（占位比面板消失可诊断，见 KIT_DEGRADED）。
		var Primitives = (function () {
			try {
				var scoped = require("@deepseek-ai/dsh-client-ui-primitives");
				if (scoped != null && typeof scoped === "object") {
					return scoped.default != null && typeof scoped.default === "object" ? scoped.default : scoped;
				}
			} catch (_scopedMissing) { /* 旧代宿主走无 scope 名 */ }
			try {
				var unscoped = require("dsh-client-ui-primitives");
				if (unscoped != null && typeof unscoped === "object") {
					return unscoped.default != null && typeof unscoped.default === "object" ? unscoped.default : unscoped;
				}
			} catch (_unscopedMissing) { /* 两形态皆缺 */ }
			return null;
		})();
		// 成员哨兵：本次换皮消费的全部 kit 原子组件。React 组件除普通函数外还有
		// forwardRef / memo 等包装形态——typeof 为 "object" 且带 $$typeof symbol
		// （宿主 0.2.2-rc.1 实测：Button/Input=forwardRef、DisclosureRow=memo）。
		// 2.13.9 首版误写 `typeof !== "function"` 单一判定，装载期第一轮（Button）即
		// 抛错拖垮整个 web boot（desktop 4 次崩溃实证）——已修正为双形态判定，失败
		// 一律降级不抛错。
		var KIT_REQUIRED = ["Button", "Input", "Modal", "Switch", "StateDot", "Tag", "Pill", "DisclosureRow"];
		var KIT_DEGRADED = false;
		var KIT_DEGRADED_REASON = "";
		if (Primitives == null) {
			KIT_DEGRADED = true;
			KIT_DEGRADED_REASON = "dsh-client-ui-primitives 不可用（宿主 seed 表缺失）";
		} else {
			for (var kitRequiredIndex = 0; kitRequiredIndex < KIT_REQUIRED.length; kitRequiredIndex++) {
				var kitMember = Primitives[KIT_REQUIRED[kitRequiredIndex]];
				var kitMemberOk = typeof kitMember === "function"
					|| (kitMember != null && typeof kitMember === "object" && typeof kitMember.$$typeof === "symbol");
				if (!kitMemberOk) {
					KIT_DEGRADED = true;
					KIT_DEGRADED_REASON = "dsh-client-ui-primitives." + KIT_REQUIRED[kitRequiredIndex] + " 不可用（宿主 kit 版本过旧或 seed 表漂移）";
					break;
				}
			}
		}
		if (KIT_DEGRADED) {
			console.error("[dsh-expert-orchestrator] " + KIT_DEGRADED_REASON + "——设置面板降级为错误占位 (degraded)");
		}
		//#endregion

		//#region 常量
		var PLUGIN_ID = "dsh-expert-orchestrator";
		var NS = "expertSources";
		var REMOTE_NS = "expertSources";
		// BUILTIN_SOURCE_ID / LEGACY_SOURCE_ID 移至下方「纯函数区」（SET-PURE，与
		// computeRecommendedPlan 同源自包含，供 test/client-settings.selftest.mjs 提取）。
		/**
		 * 默认镜像前缀（与 host 侧 source-registry.json defaults 对齐）：
		 * host 实际链为 GitHub 直连优先 → 此处镜像前缀按序回退 → release pack 兜底，
		 * 下载后 sha256 验签；jsDelivr 不支持 archive，不在回退链内。
		 */
		var DEFAULT_MIRROR_PREFIXES = [
			"https://ghproxy.net/",
			"https://gh-proxy.com/",
		];
		/** 来源状态枚举（与 host 侧快照契约一致）。 */
		var SOURCE_STATUSES = ["idle", "downloading", "verifyFailed", "scanRejected", "error", "ok"];
		/** 下载通道枚举：github=直连优先（镜像兜底）；cdn=镜像优先（直连兜底）。 */
		var DOWNLOAD_CHANNELS = ["github", "cdn"];
		//#endregion

		//#region 极简 schema 校验（替代 zod，供 Typert 严格 codec 使用）
		function vString(min, max) {
			return {
				parse(value) {
					if (typeof value !== "string" || value.length < min || value.length > max) {
						throw new TypeError("expected string(" + min + ".." + max + ")");
					}
					return value;
				},
			};
		}
		function vInt(min) {
			return {
				parse(value) {
					if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
						throw new TypeError("expected int>=" + min);
					}
					return value;
				},
			};
		}
		function vBoolean() {
			return {
				parse(value) {
					if (typeof value !== "boolean") throw new TypeError("expected boolean");
					return value;
				},
			};
		}
		function vArray(item) {
			return {
				parse(value) {
					if (!Array.isArray(value)) throw new TypeError("expected array");
					return value.map((entry) => item.parse(entry));
				},
			};
		}
		function vNullable(inner) {
			return {
				parse(value) {
					if (value === null) return null;
					return inner.parse(value);
				},
			};
		}
		/** 可选字段：缺席（undefined/null）时保持缺席，不参与 parse。 */
		function vOptional(inner) {
			return {
				parse(value) {
					if (value === undefined || value === null) return undefined;
					return inner.parse(value);
				},
			};
		}
		/** 与 zod object 默认行为一致：声明外字段剥离，声明内字段逐个 parse。 */
		function vObject(shape) {
			return {
				parse(value) {
					if (value === null || typeof value !== "object" || Array.isArray(value)) {
						throw new TypeError("expected object");
					}
					var out = {};
					for (var key of Object.keys(shape)) out[key] = shape[key].parse(value[key]);
					return out;
				},
			};
		}
		function vEnum(values) {
			return {
				parse(value) {
					if (typeof value !== "string" || values.indexOf(value) < 0) {
						throw new TypeError("expected one of " + values.join("|"));
					}
					return value;
				},
			};
		}
		//#endregion

		//#region Remote 契约 schema（与 host 侧共用真相）
		var sourceInputSchema = vObject({
			url: vString(1, 512),
			name: vString(0, 80),
		});
		/**
		 * 宽松 finding 记录：host 侧命中明细字段名未冻结（file/rule/detail 等以投递为准），
		 * 逐 key 字符串化并截断，未知字段不拒收（快照解析不得因明细形态漂移而失败）。
		 */
		function vLooseRecord() {
			return {
				parse(value) {
					if (value === null || typeof value !== "object" || Array.isArray(value)) {
						throw new TypeError("expected object");
					}
					var out = {};
					for (var key of Object.keys(value)) {
						var item = value[key];
						if (item == null) continue;
						var text = typeof item === "string" ? item
							: typeof item === "number" || typeof item === "boolean" ? String(item)
							: null;
						if (text !== null) out[key] = text.length > 200 ? text.slice(0, 200) + "…" : text;
					}
					return out;
				},
			};
		}
		/**
		 * T6 专家档案文档映射面：动态 string 键 → 内层 schema（专家名/组名为键的
		 * 记录，与 vLooseRecord 不同——值不字符串化、逐键 parse，未知键保留）。
		 */
		function vRecord(inner) {
			return {
				parse(value) {
					if (value === null || typeof value !== "object" || Array.isArray(value)) {
						throw new TypeError("expected object");
					}
					var out = {};
					for (var key of Object.keys(value)) out[key] = inner.parse(value[key]);
					return out;
				},
			};
		}
		var scanFindingSchema = vLooseRecord();
		var sourceEntrySchema = vObject({
			id: vString(1, 128),
			name: vString(1, 128),
			upstream: vString(0, 512),
			license: vString(0, 128),
			installedVersion: vNullable(vString(1, 64)),
			enabled: vBoolean(),
			builtin: vBoolean(),
			status: vEnum(SOURCE_STATUSES),
			statusDetail: vNullable(vString(0, 512)),
			lastUpdated: vNullable(vString(0, 64)),
			// 扫描命中明细/跳过符号链接：host 随快照按行携带（可选，缺席=无）。
			scanFindings: vOptional(vArray(scanFindingSchema)),
			skippedSymlinks: vOptional(vArray(vString(0, 512))),
			// T4 推荐配置：registry 来源行推荐标记（bundled-core 不设；缺席=false）。
			recommended: vOptional(vBoolean()),
			// v2.2 行级专家清单与 custom 伪来源标记（宽松可选，旧 host 不投递）。
			files: vOptional(vArray(fileEntrySchema)),
			custom: vOptional(vBoolean()),
		});
		var conflictEntrySchema = vObject({
			expert: vString(1, 128),
			sources: vArray(vString(1, 128)),
		});
		/** M3/下载扫描确认门标记（快照内 `confirmRequired` 对象；字段宽松可选，兼容 host 投递形态漂移）。 */
		var ackMarkerSchema = vObject({
			id: vOptional(vString(1, 128)),
			method: vOptional(vString(0, 64)),
			ackField: vOptional(vString(0, 64)),
			reason: vOptional(vString(0, 256)),
		});
		/** T4 去重组成员：merged 花名册行级身份（name/title 可缺省，仅透出供 UI 参考）。 */
		var dedupMemberSchema = vObject({
			sourceId: vString(1, 128),
			file: vString(1, 512),
			name: vNullable(vString(0, 256)),
			title: vNullable(vString(0, 512)),
		});
		/**
		 * T4 去重组：仅含启用来源中 >1 成员的组。key 为不透明字符串
		 * （pair:<rel> / name:<norm>），client 原样回传 setDedupChoice；
		 * representative 为默认或用户手动（dedup.choice）选出的代表。
		 */
		var dedupGroupSchema = vObject({
			key: vString(1, 256),
			members: vArray(dedupMemberSchema),
			representative: vObject({ sourceId: vString(1, 128), file: vString(1, 512) }),
			rule: vString(0, 64),
		});
		/** v2.2 行级专家（来源行展开清单 + per-expert 启停）：enabled 为 roster 布尔，
		 *  disabled 为显式停用（host expertEnabled 缺省=启用、只存停用项）。 */
		var fileEntrySchema = vObject({
			file: vString(1, 512),
			slug: vOptional(vString(1, 128)),
			name: vNullable(vString(0, 256)),
			title: vNullable(vString(0, 512)),
			enabled: vBoolean(),
			shadowed: vOptional(vBoolean()),
			disabled: vOptional(vBoolean()),
			custom: vOptional(vBoolean()),
		});
		/** v2.2 自定义专家摘要（顶层 customExperts[]；prompt 不下发只给长度）。 */
		var customExpertSummarySchema = vObject({
			slug: vString(1, 128),
			name: vString(1, 256),
			description: vString(1, 512),
			division: vNullable(vString(0, 64)),
			emoji: vNullable(vString(0, 32)),
			promptLength: vInt(0),
			enabled: vBoolean(),
		});
		/** v2.2 自定义专家详情（getCustom 结果；prompt 全文随行）。 */
		var customExpertDetailSchema = vObject({
			slug: vString(1, 128),
			name: vString(1, 256),
			description: vString(1, 512),
			prompt: vString(1, 21000),
			division: vNullable(vString(0, 64)),
			emoji: vNullable(vString(0, 32)),
			enabled: vBoolean(),
			createdAt: vNullable(vString(0, 64)),
			updatedAt: vNullable(vString(0, 64)),
		});
		/** v2.2 saveCustom 输入（schema 上限放宽，精确校验由 host 产出 Error.key）。 */
		var customExpertInputSchema = vObject({
			slug: vOptional(vString(1, 128)),
			name: vString(1, 256),
			description: vString(1, 500),
			prompt: vString(1, 21000),
			division: vOptional(vNullable(vString(0, 64))),
			emoji: vOptional(vNullable(vString(0, 32))),
		});
		/** v2.2 收口 getExpertContent 结果：只读 persona 正文访问器。 */
		var expertContentSchema = vObject({
			content: vString(1, 200000),
		});
		// ── T6 专家档案 Remote 存储缝（host 行为真相 lib/index.js remoteGet/SaveExpertProfiles；
		// 档案字段与 lib/expert-profiles.js EXPERT_PROFILE_FIELDS/组字段对齐；宽进：
		// 可选字段缺席=未配置，未知字段由 vObject 剥离——精确校验在 host 写侧）。
		var expertProfileEntrySchema = vObject({
			model: vOptional(vString(1, 256)),
			effort: vOptional(vString(1, 64)),
			tools: vOptional(vObject({
				allow: vOptional(vArray(vString(1, 128))),
				deny: vOptional(vArray(vString(1, 128))),
			})),
			skills: vOptional(vArray(vString(1, 128))),
			mcp: vOptional(vArray(vString(1, 128))),
		});
		var expertGroupEntrySchema = vObject({
			model: vOptional(vString(1, 256)),
			members: vOptional(vArray(vString(1, 128))),
		});
		var expertDefaultsSchema = vObject({
			model: vOptional(vString(1, 256)),
		});
		/** saveExpertProfiles 输入：完整档案文档（整文档替换语义；experts 可为 {}）。 */
		var expertProfilesDocSchema = vObject({
			experts: vRecord(expertProfileEntrySchema),
			groups: vRecord(expertGroupEntrySchema),
			defaults: expertDefaultsSchema,
		});
		/** getExpertProfiles 结果：全局层文档 + 双层合并视图（merged 含增量 groups/defaults）。 */
		var expertProfilesMergedSchema = {
			parse(value) {
				var base = vRecord(expertProfileEntrySchema).parse(value);
				var out = {};
				for (var key of Object.keys(base)) {
					if (key === "groups") out[key] = vRecord(expertGroupEntrySchema).parse(value[key]);
					else if (key === "defaults") out[key] = expertDefaultsSchema.parse(value[key]);
					else out[key] = base[key];
				}
				return out;
			},
		};
		var expertProfilesViewSchema = vObject({
			path: vString(0, 512),
			experts: vRecord(expertProfileEntrySchema),
			groups: vRecord(expertGroupEntrySchema),
			defaults: expertDefaultsSchema,
			merged: expertProfilesMergedSchema,
		});
		/** saveExpertProfiles 结果：落盘后的归一化文档 + 备份文件路径（null=写前无原文件）。 */
		var expertProfilesSaveResultSchema = vObject({
			path: vString(0, 512),
			experts: vRecord(expertProfileEntrySchema),
			groups: vRecord(expertGroupEntrySchema),
			defaults: expertDefaultsSchema,
			backup: vNullable(vString(0, 512)),
		});
		var sourcesSnapshotSchema = vObject({
			revision: vInt(0),
			sources: vArray(sourceEntrySchema),
			mirrorPrefixes: vArray(vString(0, 256)),
			conflicts: vArray(conflictEntrySchema),
			confirmRequired: vOptional(ackMarkerSchema),
			// 下载扫描确认门：最近一次下载/更新的命中明细与跳过符号链接（顶层兜底，行级优先）。
			scanFindings: vOptional(vArray(scanFindingSchema)),
			skippedSymlinks: vOptional(vArray(vString(0, 512))),
			// T4 智能去重：启用来源中 >1 成员的去重组（缺席=旧 host 投递，按无组渲染）。
			dedupGroups: vOptional(vArray(dedupGroupSchema)),
			// T4 推荐配置：registry 顶层双语推荐说明（缺席/null=无说明）。
			recommendedNote: vOptional(vNullable(vString(0, 1024))),
			// v2.2 自定义专家摘要与降级错误（缺席=旧 host 投递，按空列表渲染）。
			customExperts: vOptional(vArray(customExpertSummarySchema)),
			customExpertsError: vOptional(vNullable(vString(0, 512))),
		});
		var channelParameter = vEnum(DOWNLOAD_CHANNELS);
		var revisionParameter = vInt(0);
		//#endregion

		//#region Typert Remote 严格 descriptor（host/client 共用；形态对照 agency-agents remote-contract）
		function strictCodec(typeSymbol, schema) {
			return { mode: "strict", typeSymbol: typeSymbol, create: () => schema, schema: schema };
		}
		function jsonParameter(name, typeSymbol, schema) {
			return { name: name, wire: name, source: "json", codec: strictCodec(typeSymbol, schema) };
		}
		function sourceMethod(method, parameters, resultSchema) {
			return {
				id: PLUGIN_ID + "#" + REMOTE_NS + "/" + method,
				service: REMOTE_NS,
				namespace: REMOTE_NS,
				method: method,
				invocation: { kind: "direct" },
				parameters: parameters,
				result: strictCodec("ExpertSourcesState", resultSchema || sourcesSnapshotSchema),
			};
		}
		var EXPERT_SOURCES_DESCRIPTORS = [
			sourceMethod("getSources", []),
			sourceMethod("addSource", [jsonParameter("input", "ExpertSourceInput", sourceInputSchema), jsonParameter("expectedRevision", "number", revisionParameter)]),
			sourceMethod("removeSource", [jsonParameter("id", "string", vString(1, 128)), jsonParameter("expectedRevision", "number", revisionParameter)]),
			sourceMethod("setSourceEnabled", [jsonParameter("id", "string", vString(1, 128)), jsonParameter("enabled", "boolean", vBoolean()), jsonParameter("expectedRevision", "number", revisionParameter), jsonParameter("ackRisks", "boolean", vBoolean())]),
			sourceMethod("downloadSource", [jsonParameter("id", "string", vString(1, 128)), jsonParameter("channel", "string", channelParameter), jsonParameter("expectedRevision", "number", revisionParameter), jsonParameter("ackScan", "boolean", vBoolean())]),
			sourceMethod("updateSource", [jsonParameter("id", "string", vString(1, 128)), jsonParameter("channel", "string", channelParameter), jsonParameter("expectedRevision", "number", revisionParameter), jsonParameter("ackScan", "boolean", vBoolean())]),
			sourceMethod("setMirrorPrefixes", [jsonParameter("prefixes", "string[]", vArray(vString(0, 256))), jsonParameter("expectedRevision", "number", revisionParameter)]),
			// T4 智能去重：key 为快照 dedupGroups[].key（不透明字符串，≤256 与 host assertDedupKey 对齐），
			// sourceId 必须为组内成员（host 侧拒绝非成员）；与既有变更方法同型乐观锁。
			sourceMethod("setDedupChoice", [jsonParameter("key", "string", vString(1, 256)), jsonParameter("sourceId", "string", vString(1, 128)), jsonParameter("expectedRevision", "number", revisionParameter)]),
			sourceMethod("clearDedupChoice", [jsonParameter("key", "string", vString(1, 256)), jsonParameter("expectedRevision", "number", revisionParameter)]),
			// v2.2 自定义专家 CRUD 与 per-expert 启停（Agency expert-library 语义；
			// 错误按 host Error.key（invalid/duplicate/limit/readonly/conflict/missing）双语分支渲染。
			// custom 伪来源的启停走 saveCustom 的 enabled 参数（setExpertEnabled 对其 readonly 拒绝）。
			sourceMethod("saveCustom", [jsonParameter("input", "CustomExpertInput", customExpertInputSchema), jsonParameter("enabled", "boolean", vBoolean()), jsonParameter("expectedRevision", "number", revisionParameter)]),
			sourceMethod("deleteCustom", [jsonParameter("slug", "string", vString(1, 128)), jsonParameter("expectedRevision", "number", revisionParameter)]),
			// P7：清空软删除记录（无实变不 bump revision）。RPC 契约先到位；
			// 设置面板「清空已删除」按钮 UI 接线为移交项（T7/后续）。
			sourceMethod("cleanupCustomDeleted", [jsonParameter("expectedRevision", "number", revisionParameter)]),
			sourceMethod("getCustom", [jsonParameter("slug", "string", vString(1, 128))], customExpertDetailSchema),
			sourceMethod("setExpertEnabled", [jsonParameter("ref", "ExpertEnableRef", vObject({ sourceId: vString(1, 128), file: vString(1, 512) })), jsonParameter("enabled", "boolean", vBoolean()), jsonParameter("expectedRevision", "number", revisionParameter)]),
			// v2.2 收口 getExpertContent：只读 persona 正文（custom 伪来源 host 拒绝；
			// 路径穿越/缺失由 host seatbelt 按 missing 拒绝）。独立 result codec。
			sourceMethod("getExpertContent", [jsonParameter("ref", "ExpertEnableRef", vObject({ sourceId: vString(1, 128), file: vString(1, 512) }))], expertContentSchema),
			// T6 专家档案 Remote 存储缝（全局层 expert-profiles.json 整文档读写）：
			// wire 侧委托（lib/remote.js expertSources 命名空间）为已知收口项——
			// descriptor 先行（宿主 $mount 不校验 host 方法存在，休眠契约不破坏
			// 既有面板；调用未接线方法以 gateway/method-unavailable 失败）。
			sourceMethod("getExpertProfiles", [], expertProfilesViewSchema),
			sourceMethod("saveExpertProfiles", [jsonParameter("input", "ExpertProfilesDoc", expertProfilesDocSchema)], expertProfilesSaveResultSchema),
		];
		var TYPERT_REMOTE = { package: PLUGIN_ID, descriptors: EXPERT_SOURCES_DESCRIPTORS };
		//#endregion

		//#region 双语词条（zh 为 key 集真相源，en 逐 key 对齐；占位符用平台 {word} 形式）
		var zh = {
			"settings.title": "dsh-expert-orchestrator",
			"settings.subtitle": "专家来源管理",
			"settings.desc": "管理专家来源包：启用、下载、更新与删除。",
			"settings.reload": "重新加载",
			"settings.loading": "正在加载来源…",
			// v2.13.9：kit Modal 关闭按钮文案（zero-cordis 组件经 label props 本地化）。
			"modal.close": "关闭",
			// v2.13.9：kit 哨兵降级占位文案（KIT_DEGRADED 时设置面板换为纯文本占位）。
			"set.kitDegraded": "宿主组件 kit 不可用，设置面板已降级。请升级宿主后重试。",
			"sources.empty": "暂无来源，请在下方添加自定义来源。",
			"sources.builtin": "内置",
			"sources.builtinHint": "内置来源不可停用或删除。",
			"sources.legacyHint": "随包迁移，不可删除。",
			"sources.license": "许可",
			"sources.version": "已装版本",
			"sources.notInstalled": "未安装",
			"sources.toggle": "启用 {name}",
			"sources.enable": "启用",
			"sources.removeToggle": "删除 {name}",
			"sources.downloadGithub": "GitHub 直连下载",
			"sources.downloadCdn": "大陆 CDN 加速",
			"sources.update": "更新",
			"sources.remove": "删除",
			"sources.removeConfirm": "确认删除",
			"sources.removed": "来源已删除。",
			"sources.enabledDone": "来源已启用。",
			"sources.ackTitle": "启用第三方来源「{name}」",
			"sources.ackBody": "第三方来源的 persona 将进入模型上下文。该来源已通过自动扫描，但自动扫描不等于安全审查，请自行确认信任该来源。",
			"sources.ackConfirm": "确认启用",
			"sources.ackCancel": "取消",
			"sources.ackCancelled": "已取消启用，来源保持停用。",
			"sources.disabledDone": "来源已停用。",
			"sources.scanTitle": "安装扫描命中的来源「{name}」",
			"sources.scanBody": "该下载已通过 sha256 验签；内容为第三方 persona，自动扫描非安全审查。命中明细如下，请自行确认是否信任并继续安装。",
			"sources.scanConfirm": "确认安装",
			"sources.scanCancel": "取消",
			"sources.scanCancelled": "已取消，本次下载未安装。",
			"sources.scanFindingsTitle": "扫描命中明细：",
			"sources.scanMore": "…另有 {count} 项命中未列出",
			"sources.scanHits": "扫描命中：{count} 项",
			"sources.skippedSymlinks": "已跳过符号链接：{count} 项",
			"sources.downloadStarted": "下载已开始，状态见来源行。",
			"sources.updateStarted": "更新已开始，状态见来源行。",
			"rec.title": "推荐配置",
			"rec.desc": "一键下载并启用推荐来源，并停用其余非内置来源；bundled-core 内置来源不受影响。",
			"rec.apply": "应用推荐配置",
			"rec.applying": "正在应用推荐配置…",
			"rec.previewTitle": "应用推荐配置（预览）",
			"rec.willDownload": "将下载并启用：",
			"rec.willEnableOnly": "将启用（已下载）：",
			"rec.willDisable": "将停用其余非内置、非推荐来源：",
			"rec.noChanges": "当前配置已符合推荐，无需变更。",
			"rec.noteLabel": "说明：",
			"rec.scanHint": "下载已过 sha256 验签；内容为第三方 persona，自动扫描非安全审查。若下载命中扫描规则将按本次确认继续，明细保留在来源行供查看。",
			"rec.confirm": "确认执行",
			"rec.cancel": "取消",
			"rec.done": "推荐配置已应用。",
			"rec.doneScan": "推荐配置已应用（{count} 项下载携带扫描命中，明细见来源行）。",
			"rec.recommended": "推荐",
			"dedup.title": "跨源去重",
			"dedup.desc": "同一专家在多个来源重复时仅代表来源生效；非代表成员灰显（shadowed），可手动指定代表或恢复默认规则。",
			"dedup.rule.agency-path-pair": "中英对照",
			"dedup.rule.name-match": "同名",
			"dedup.rule.mixed": "中英对照 + 同名",
			"dedup.representative": "当前代表",
			"dedup.shadowed": "已遮蔽",
			"dedup.setChoice": "设为代表",
			"dedup.clearChoice": "恢复默认",
			"dedup.done": "代表来源已更新。",
			"dedup.cleared": "已恢复默认代表规则。",
			"status.idle": "空闲",
			"status.downloading": "下载中…",
			"status.verifyFailed": "验签失败",
			"status.scanRejected": "安全扫描拒绝",
			"status.error": "出错",
			"status.ok": "正常",
			"conflicts.title": "跨源重名专家",
			"conflicts.desc": "以下专家名称在多个来源中同时存在，调用时需指定来源：",
			"conflicts.item": "{expert}：{sources}",
			"mirrors.title": "镜像前缀",
			"mirrors.desc": "GitHub 直连优先，失败后按序回退的镜像前缀（下载后 sha256 验签），每行一个；清空保存即恢复默认（ghproxy 类）。",
			"mirrors.save": "保存镜像前缀",
			"mirrors.saved": "镜像前缀已保存。",
			"mirrors.default": "默认：{list}",
			"mirrors.invalid": "镜像前缀需以 http:// 或 https:// 开头。",
			"add.title": "添加自定义来源",
			"add.placeholder": "GitHub 仓库 URL（https://github.com/owner/repo）或本地路径",
			"add.submit": "添加",
			"add.success": "来源已添加，请下载后使用。",
			"add.invalid": "请输入 GitHub 仓库 URL 或本地路径。",
			"custom.title": "自定义专家",
			"custom.empty": "暂无自定义专家。",
			"custom.desc": "自定义专家进入合并花名册（可与来源专家重名，由去重引擎归组）。启停在此管理；来源专家的启停在对应来源行。",
			"custom.quota": "{count} / {max}",
			"custom.new": "新建自定义专家",
			"custom.copy": "从来源专家复制为自定义",
			"custom.copyPick": "选择来源专家：",
			"custom.copyFrom": "复制自：{origin}",
			"custom.copyLoading": "正在读取来源专家正文并预填…",
			"custom.copyFailed": "正文读取失败，请手动粘贴提示词。",
			"custom.edit": "编辑",
			"custom.delete": "删除",
			"custom.deleteConfirm": "确认删除",
			"custom.deleteSoftHint": "删除为软删除：记录保留在 custom-experts.json，可用相同 slug 重建恢复。",
			"custom.deleted": "自定义专家已删除。",
			"custom.saved": "自定义专家已保存。",
			"custom.toggled": "启用状态已更新。",
			"custom.done": "操作已完成。",
			"custom.form.name": "名称",
			"custom.form.description": "描述",
			"custom.form.prompt": "提示词（prompt）",
			"custom.form.division": "分区（可选）",
			"custom.form.emoji": "图标 emoji（可选）",
			"custom.form.slug": "slug（只读）",
			"custom.form.enabled": "启用",
			"custom.form.submit": "保存",
			"custom.form.cancel": "取消",
			"custom.limitReached": "自定义专家数量已达上限（{max}），删除后可新建。",
			"custom.disabledBadge": "已停用",
			"custom.badge": "自定义",
			"custom.manageHint": "在自定义专家区管理",
			"custom.promptLength": "提示词 {count} 字",
			"custom.err.invalid": "输入不合法：请检查名称（1-40）、描述（1-160）、提示词（1-20000）与分区、emoji 格式。",
			"custom.err.duplicate": "同名自定义专家已存在（活跃列表内不可重名；与来源专家重名允许，会由去重引擎归组）。",
			"custom.err.limit": "自定义专家数量已达上限（200）。",
			"custom.err.readonly": "内置与来源专家只读：请在对应来源行管理。",
			"custom.err.conflict": "状态冲突：快照已过期，请刷新后重试。",
			"custom.err.missing": "目标专家不存在（可能已被删除）。",
			"files.toggle": "专家文件",
			"files.empty": "该来源暂无文件清单。",
			"conflicts.classes": "冲突三分类：resolved-by-dedup（去重已消解）与 basename-only（仅同名文件）不报警，此处仅列 unresolved（未消解歧义）项。",
			"nav.label": "分区导航",
			"nav.recommended": "推荐配置",
			"nav.sources": "专家来源",
			"nav.dedup": "去重",
			"nav.custom": "自定义专家",
			"nav.mirrors": "镜像",
			"nav.add": "添加来源",
			"mirrors.dirty": "镜像前缀有未保存修改",
			"settings.conflictGeneric": "保存冲突：设置已被其他窗口修改，请刷新后重试。",
			"sources.expandHint": "展开或收起 {name} 的专家文件列表",
			// —— T10 专家档案与分组（profiles.*；zh 为 key 集真相源，en 逐 key 对齐）
			"nav.profiles": "专家档案",
			"profiles.title": "专家档案与分组",
			"profiles.desc": "逐专家配置生效模型与推理档位（tools/skills/mcp 本期只读展示），并维护领域分组；保存为整文档替换。",
			"profiles.chain.hint": "生效链：逐专家 > 领域组 > 兜底 > 未设置=主会话模型。",
			"profiles.loading": "正在加载专家档案…",
			"profiles.experts.title": "专家档案",
			"profiles.experts.empty": "暂无专家档案条目，可在下方添加。",
			"profiles.experts.add": "添加专家档案",
			"profiles.experts.namePlaceholder": "专家名（与召唤名一致）",
			"profiles.expert.modelLabel": "模型",
			"profiles.expert.effortLabel": "推理档位",
			"profiles.expert.toolsLabel": "工具",
			"profiles.expert.skillsLabel": "Skills",
			"profiles.expert.mcpLabel": "MCP",
			"profiles.expert.none": "未配置",
			"profiles.expert.delete": "删除",
			"profiles.expert.deleteConfirm": "确认删除",
			"profiles.expert.deleteAria": "删除专家档案 {name}",
			"profiles.groups.title": "领域分组",
			"profiles.groups.empty": "暂无分组，可在下方新建。",
			"profiles.groups.add": "新建分组",
			"profiles.group.nameLabel": "组名",
			"profiles.group.modelLabel": "组级模型",
			"profiles.group.membersLabel": "成员",
			"profiles.group.memberCount": "{count} 位成员",
			"profiles.group.expand": "展开或收起 {name} 的成员归组视图",
			"profiles.group.membersEmpty": "该组未声明成员。",
			"profiles.group.delete": "删除",
			"profiles.group.deleteConfirm": "确认删除",
			"profiles.group.deleteAria": "删除分组 {name}",
			"profiles.group.namePlaceholder": "组名",
			"profiles.group.membersPlaceholder": "成员名单，每行一个专家名",
			"profiles.group.divisionPick": "按自定义专家分区预填",
			"profiles.defaults.modelLabel": "兜底模型（defaults）",
			"profiles.badge.expert": "逐专家",
			"profiles.badge.group": "组：{name}",
			"profiles.badge.defaults": "兜底",
			"profiles.badge.session": "主会话模型",
			"profiles.source.custom": "自定义",
			"profiles.dirty": "专家档案有未保存修改",
			"profiles.save": "保存档案",
			"profiles.saved": "专家档案已保存。",
			"profiles.err.invalid": "档案校验失败：专家名/组名须非空，model/effort 须为非空字符串，成员须为非空字符串数组。",
			"profiles.err.form": "请先填写专家名或组名。",
		};
		var en = {
			"settings.title": "dsh-expert-orchestrator",
			"settings.subtitle": "Expert source management",
			"settings.desc": "Manage expert source packages: enable, download, update and remove.",
			"settings.reload": "Reload",
			"settings.loading": "Loading sources…",
			// v2.13.9: close-button copy for the kit Modal (zero-cordis components take copy via label props).
			"modal.close": "Close",
			// v2.13.9: degraded-placeholder copy for the kit sentinel (KIT_DEGRADED swaps the settings panel for plain text).
			"set.kitDegraded": "Host UI kit unavailable — settings panel degraded. Upgrade the host and retry.",
			"sources.empty": "No sources yet. Add a custom source below.",
			"sources.builtin": "Built-in",
			"sources.builtinHint": "The built-in source cannot be disabled or removed.",
			"sources.legacyHint": "Migrated with the package; cannot be removed.",
			"sources.license": "License",
			"sources.version": "Installed version",
			"sources.notInstalled": "Not installed",
			"sources.toggle": "Enable {name}",
			"sources.enable": "Enable",
			"sources.removeToggle": "Remove {name}",
			"sources.downloadGithub": "Download via GitHub",
			"sources.downloadCdn": "Mainland CDN",
			"sources.update": "Update",
			"sources.remove": "Remove",
			"sources.removeConfirm": "Confirm remove",
			"sources.removed": "Source removed.",
			"sources.enabledDone": "Source enabled.",
			"sources.ackTitle": "Enable third-party source \"{name}\"",
			"sources.ackBody": "Personas from this third-party source will enter the model context. It has passed the automated scan, but an automated scan is not a security review — confirm that you trust this source.",
			"sources.ackConfirm": "Enable anyway",
			"sources.ackCancel": "Cancel",
			"sources.ackCancelled": "Enable cancelled; the source stays disabled.",
			"sources.disabledDone": "Source disabled.",
			"sources.scanTitle": "Install source \"{name}\" with scan hits",
			"sources.scanBody": "The download passed sha256 verification; the content is third-party personas. The automated scan is not a security review. Hit details are listed below — confirm that you trust it before installing.",
			"sources.scanConfirm": "Install anyway",
			"sources.scanCancel": "Cancel",
			"sources.scanCancelled": "Cancelled; this download was not installed.",
			"sources.scanFindingsTitle": "Scan hit details:",
			"sources.scanMore": "…{count} more hits not listed",
			"sources.scanHits": "Scan hits: {count}",
			"sources.skippedSymlinks": "Skipped symlinks: {count}",
			"sources.downloadStarted": "Download started; see the row status.",
			"sources.updateStarted": "Update started; see the row status.",
			"rec.title": "Recommended setup",
			"rec.desc": "Download and enable the recommended sources in one click and disable the other non-built-in ones; the built-in bundled-core source is untouched.",
			"rec.apply": "Apply recommended setup",
			"rec.applying": "Applying the recommended setup…",
			"rec.previewTitle": "Apply recommended setup (preview)",
			"rec.willDownload": "Will download and enable:",
			"rec.willEnableOnly": "Will enable (already downloaded):",
			"rec.willDisable": "Will disable the other non-built-in, non-recommended sources:",
			"rec.noChanges": "The current setup already matches the recommendation; nothing to change.",
			"rec.noteLabel": "Note:",
			"rec.scanHint": "Downloads passed sha256 verification; the content is third-party personas and an automated scan is not a security review. Downloads that trip scan rules continue as confirmed here, and their details stay visible on the source rows.",
			"rec.confirm": "Apply now",
			"rec.cancel": "Cancel",
			"rec.done": "Recommended setup applied.",
			"rec.doneScan": "Recommended setup applied ({count} downloads carried scan hits; see the source rows).",
			"rec.recommended": "Recommended",
			"dedup.title": "Cross-source dedup",
			"dedup.desc": "When the same expert exists in several sources only the representative takes effect; non-representative members are shadowed. Pick a representative manually or restore the default rule.",
			"dedup.rule.agency-path-pair": "EN↔ZH pair",
			"dedup.rule.name-match": "Same name",
			"dedup.rule.mixed": "EN↔ZH pair + same name",
			"dedup.representative": "Current representative",
			"dedup.shadowed": "Shadowed",
			"dedup.setChoice": "Set as representative",
			"dedup.clearChoice": "Restore default",
			"dedup.done": "Representative source updated.",
			"dedup.cleared": "Default representative rule restored.",
			"status.idle": "Idle",
			"status.downloading": "Downloading…",
			"status.verifyFailed": "Verification failed",
			"status.scanRejected": "Rejected by security scan",
			"status.error": "Error",
			"status.ok": "OK",
			"conflicts.title": "Duplicate experts across sources",
			"conflicts.desc": "These expert names exist in multiple sources; specify the source when summoning:",
			"conflicts.item": "{expert}: {sources}",
			"mirrors.title": "Mirror prefixes",
			"mirrors.desc": "Mirror prefixes tried in order after the GitHub direct fetch fails (downloads are sha256-verified), one per line; save empty to restore defaults (ghproxy-style).",
			"mirrors.save": "Save mirror prefixes",
			"mirrors.saved": "Mirror prefixes saved.",
			"mirrors.default": "Default: {list}",
			"mirrors.invalid": "Mirror prefixes must start with http:// or https://.",
			"add.title": "Add a custom source",
			"add.placeholder": "GitHub repository URL (https://github.com/owner/repo) or local path",
			"add.submit": "Add",
			"add.success": "Source added. Download it to make it available.",
			"add.invalid": "Enter a GitHub repository URL or a local path.",
			"custom.title": "Custom experts",
			"custom.empty": "No custom experts yet.",
			"custom.desc": "Custom experts join the merged roster (same-name as source experts is allowed; the dedup engine groups them). Enable them here; per-expert toggles for source experts live on their source rows.",
			"custom.quota": "{count} / {max}",
			"custom.new": "New custom expert",
			"custom.copy": "Copy from a source expert",
			"custom.copyPick": "Pick a source expert:",
			"custom.copyFrom": "Copied from: {origin}",
			"custom.copyLoading": "Fetching the source expert prompt and prefilling…",
			"custom.copyFailed": "Failed to read the prompt; paste it manually.",
			"custom.edit": "Edit",
			"custom.delete": "Delete",
			"custom.deleteConfirm": "Confirm delete",
			"custom.deleteSoftHint": "Deletion is soft: the record stays in custom-experts.json and can be restored by re-creating with the same slug.",
			"custom.deleted": "Custom expert deleted.",
			"custom.saved": "Custom expert saved.",
			"custom.toggled": "Enabled state updated.",
			"custom.done": "Done.",
			"custom.form.name": "Name",
			"custom.form.description": "Description",
			"custom.form.prompt": "Prompt",
			"custom.form.division": "Division (optional)",
			"custom.form.emoji": "Emoji icon (optional)",
			"custom.form.slug": "slug (read-only)",
			"custom.form.enabled": "Enabled",
			"custom.form.submit": "Save",
			"custom.form.cancel": "Cancel",
			"custom.limitReached": "Custom expert limit reached ({max}); delete one to create more.",
			"custom.disabledBadge": "Disabled",
			"custom.badge": "Custom",
			"custom.manageHint": "Manage in the custom experts section",
			"custom.promptLength": "Prompt {count} chars",
			"custom.err.invalid": "Invalid input: check name (1-40), description (1-160), prompt (1-20000) and division/emoji formats.",
			"custom.err.duplicate": "A custom expert with the same name already exists (no duplicates among active customs; same-name with source experts is allowed and grouped by dedup).",
			"custom.err.limit": "Custom expert limit reached (200).",
			"custom.err.readonly": "Built-in and source experts are read-only: manage them on their source rows.",
			"custom.err.conflict": "State conflict: the snapshot expired, please reload and retry.",
			"custom.err.missing": "Target expert not found (it may have been deleted).",
			"files.toggle": "Expert files",
			"files.empty": "No file listing for this source.",
			"conflicts.classes": "Conflict classes: resolved-by-dedup (already grouped) and basename-only (same filename only) never alarm; only unresolved ambiguities are listed here.",
			"nav.label": "Section navigation",
			"nav.recommended": "Recommended",
			"nav.sources": "Sources",
			"nav.dedup": "Deduplication",
			"nav.custom": "Custom experts",
			"nav.mirrors": "Mirrors",
			"nav.add": "Add a source",
			"mirrors.dirty": "Unsaved mirror prefix changes",
			"settings.conflictGeneric": "Save conflict: settings were changed elsewhere. Refresh and try again.",
			"sources.expandHint": "Expand or collapse expert files for {name}",
			// —— T10 expert profiles & groups (profiles.*; en mirrors zh key-for-key)
			"nav.profiles": "Profiles",
			"profiles.title": "Expert profiles & groups",
			"profiles.desc": "Configure the effective model and effort per expert (tools/skills/mcp are read-only for now) and maintain domain groups; saving replaces the whole document.",
			"profiles.chain.hint": "Resolution chain: per-expert > domain group > defaults > unset = main session model.",
			"profiles.loading": "Loading expert profiles…",
			"profiles.experts.title": "Expert profiles",
			"profiles.experts.empty": "No expert profile entries yet — add one below.",
			"profiles.experts.add": "Add expert profile",
			"profiles.experts.namePlaceholder": "Expert name (matches summon name)",
			"profiles.expert.modelLabel": "Model",
			"profiles.expert.effortLabel": "Effort",
			"profiles.expert.toolsLabel": "Tools",
			"profiles.expert.skillsLabel": "Skills",
			"profiles.expert.mcpLabel": "MCP",
			"profiles.expert.none": "Not configured",
			"profiles.expert.delete": "Delete",
			"profiles.expert.deleteConfirm": "Confirm delete",
			"profiles.expert.deleteAria": "Delete expert profile {name}",
			"profiles.groups.title": "Domain groups",
			"profiles.groups.empty": "No groups yet — create one below.",
			"profiles.groups.add": "New group",
			"profiles.group.nameLabel": "Group name",
			"profiles.group.modelLabel": "Group model",
			"profiles.group.membersLabel": "Members",
			"profiles.group.memberCount": "{count} members",
			"profiles.group.expand": "Expand or collapse the member roster of {name}",
			"profiles.group.membersEmpty": "This group declares no members.",
			"profiles.group.delete": "Delete",
			"profiles.group.deleteConfirm": "Confirm delete",
			"profiles.group.deleteAria": "Delete group {name}",
			"profiles.group.namePlaceholder": "Group name",
			"profiles.group.membersPlaceholder": "Member list, one expert name per line",
			"profiles.group.divisionPick": "Prefill from custom expert divisions",
			"profiles.defaults.modelLabel": "Fallback model (defaults)",
			"profiles.badge.expert": "Per-expert",
			"profiles.badge.group": "Group: {name}",
			"profiles.badge.defaults": "Defaults",
			"profiles.badge.session": "Session model",
			"profiles.source.custom": "Custom",
			"profiles.dirty": "Expert profiles have unsaved changes",
			"profiles.save": "Save profiles",
			"profiles.saved": "Expert profiles saved.",
			"profiles.err.invalid": "Profile validation failed: expert/group names must be non-empty, model/effort must be non-empty strings, members must be arrays of non-empty strings.",
			"profiles.err.form": "Fill in an expert name or group name first.",
		};
		/** 双语 key 集一致性自检：缺漏仅告警不致崩溃，交付前以脚本核验为全。 */
		function assertSameKeys(a, b) {
			var missing = Object.keys(a).filter((key) => !(key in b));
			var extra = Object.keys(b).filter((key) => !(key in a));
			if (missing.length > 0 || extra.length > 0) {
				console.warn("[dsh-expert-orchestrator] 双语词条 key 不齐 zh缺:" + missing.join(",") + " en缺:" + extra.join(","));
			}
		}
		assertSameKeys(zh, en);
		//#endregion

		//#region 面板样式（一次注入，随插件卸载移除）
		// v2.13.9 换皮后残余 CSS 仅布局层：控件（switch/按钮/输入/徽标/圆点/弹窗 chrome）
		// 全部归 @deepseek-ai/dsh-client-ui-primitives（kit 样式由宿主 shell 样式表供给，
		// 明暗主题跟随宿主）。本表仍全量 token 化（--dsw-alias-*/--dsw-radius-*），
		// 零十六进制字面量、零投影、零媒体查询（reduced-motion 收敛除外）。
		// 设计系统与 token 口径见 docs/settings-visual-spec.md v2.0。
		var CSS = [
			// —— 骨架：单列滚动 + 区块 16px gap + border-top 分隔（首个区块豁免）
			".eso-set-root{position:relative;display:flex;flex-direction:column;gap:16px;padding:16px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:12px;line-height:20px;}",
			".eso-set-header{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:36px;}",
			".eso-set-title{margin:0;font-size:14px;font-weight:600;line-height:20px;color:var(--dsw-alias-label-primary);}",
			".eso-set-subtitle{font-size:11px;font-weight:400;color:var(--dsw-alias-label-tertiary);}",
			".eso-set-desc{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);}",
			".eso-set-spacer{flex:1;}",
			// —— 顶部锚点分区条（胶囊视觉归 kit Pill，此处仅排布）
			".eso-set-nav{display:flex;flex-wrap:wrap;gap:4px;}",
			// —— 全局反馈带（错误条 role=alert / 操作回执 aria-live=polite）
			".eso-set-alert{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-height:28px;padding:4px 12px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-fill-l1);font-size:12px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;}",
			".eso-set-notice{min-height:20px;font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:pre-wrap;}",
			// —— 分区
			".eso-set-section{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--dsw-alias-border-l1);padding-top:12px;scroll-margin-top:8px;}",
			".eso-set-section[data-first]{border-top:0;padding-top:0;}",
			".eso-set-section-title{margin:0;font-size:13px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary);}",
			".eso-set-quota{font-size:11px;font-weight:500;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;}",
			".eso-set-quota[data-full]{color:var(--dsw-alias-state-warn-label);}",
			".eso-set-hint{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);}",
			".eso-set-fineprint{font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}",
			".eso-set-dangertext{font-size:11px;font-weight:600;color:var(--dsw-alias-state-error-primary);}",
			// —— 来源行卡片
			".eso-set-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;}",
			".eso-set-row{display:flex;flex-direction:column;gap:8px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);animation:eso-set-appear 150ms ease-out;}",
			".eso-set-row:hover{border-color:var(--dsw-alias-border-l2);}",
			".eso-set-row[data-greyed] .eso-set-name{font-weight:600;color:var(--dsw-alias-label-secondary);}",
			".eso-set-row-main{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-width:0;}",
			".eso-set-name{min-width:0;font-size:13px;font-weight:600;line-height:18px;color:var(--dsw-alias-label-primary);word-break:break-word;}",
			".eso-set-link{max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-link);text-decoration:underline;text-underline-offset:2px;}",
			".eso-set-meta{font-size:11px;color:var(--dsw-alias-label-tertiary);}",
			// —— 状态行（StateDot 视觉归 kit；danger 文字强调仍由 token 承担）
			".eso-set-status{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);}",
			".eso-set-status[data-tone=\"danger\"]{color:var(--dsw-alias-state-error-primary);font-weight:600;}",
			".eso-set-status-detail{display:block;width:100%;font-size:11px;font-weight:400;color:var(--dsw-alias-label-tertiary);word-break:break-all;}",
			".eso-set-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}",
			// —— switch 行排布（switch 视觉归 kit Switch；label 走其 label prop，仅 a11y 名）
			".eso-set-toggle{display:inline-flex;align-items:center;gap:6px;}",
			// —— 行内文件清单（披露 chrome 归 kit DisclosureRow，此处仅列表排布）
			".eso-set-files{list-style:none;margin:8px 0 0;padding:0 0 0 12px;border-left:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:4px;}",
			".eso-set-file-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:24px;}",
			".eso-set-file-name{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);}",
			".eso-set-path{font-size:11px;color:var(--dsw-alias-label-tertiary);word-break:break-all;}",
			".eso-set-file-row[data-disabled] .eso-set-path{color:var(--dsw-alias-label-quaternary);}",
			// —— 去重组（shadowed 语义灰阶，禁 opacity 弱化）
			".eso-set-dedup{display:flex;flex-direction:column;gap:6px;padding:8px 12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);}",
			".eso-set-dedup:hover{border-color:var(--dsw-alias-border-l2);}",
			".eso-set-dedup-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}",
			// conflicts 子区：11px tertiary 弱化层（并入去重区，整区空则隐藏）
			".eso-set-conflicts{display:flex;flex-direction:column;gap:4px;}",
			".eso-set-conflictstitle{margin:0;font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary);}",
			".eso-set-conflicts ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;font-size:11px;line-height:16px;color:var(--dsw-alias-label-tertiary);}",
			".eso-set-member{display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:24px;font-size:12px;}",
			".eso-set-member-name{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}",
			".eso-set-member[data-shadowed] .eso-set-member-name{font-weight:400;color:var(--dsw-alias-label-tertiary);}",
			".eso-set-member[data-shadowed] .eso-set-path{color:var(--dsw-alias-label-quaternary);}",
			// —— 表单（文本输入视觉归 kit Input；select/textarea 为 kit 未覆盖原生物，token 极简）
			".eso-set-form{display:flex;flex-direction:column;gap:8px;}",
			".eso-set-formcard{display:flex;flex-direction:column;gap:8px;padding:12px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);}",
			".eso-set-form-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;}",
			".eso-set-form-label{min-width:140px;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);}",
			".eso-set-input{width:100%;box-sizing:border-box;}",
			".eso-set-select,.eso-set-textarea{width:100%;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:4px 8px;font:inherit;font-size:12px;}",
			".eso-set-select:focus,.eso-set-textarea:focus{outline:2px solid var(--dsw-alias-link);outline-offset:0;}",
			".eso-set-textarea{min-height:72px;resize:vertical;padding:6px 8px;line-height:17px;}",
			".eso-set-promptcount{font-size:11px;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;}",
			".eso-set-promptcount[data-warn]{color:var(--dsw-alias-state-warn-label);}",
			".eso-set-add{display:flex;gap:8px;}",
			".eso-set-add .eso-set-input{flex:1;width:auto;}",
			".eso-set-dirty{font-size:11px;color:var(--dsw-alias-label-tertiary);}",
			// —— 动作行（表单/弹窗底部按钮排布；按钮视觉归 kit Button）
			".eso-set-modal-actions{display:flex;justify-content:flex-end;gap:8px;}",
			// —— 弹窗内容层（overlay/标题/actions chrome 归 kit Modal；此处仅正文与列表排布）
			".eso-set-modal-body{margin:0;font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;}",
			".eso-set-modal-list{max-height:180px;overflow:auto;margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary);word-break:break-all;}",
			".eso-set-modal-list li{position:relative;padding-left:10px;}",
			".eso-set-modal-list[data-warn] li::before{content:\"\";position:absolute;left:0;top:7px;width:4px;height:4px;background:var(--dsw-alias-state-warn-primary);}",
			".eso-set-modal-grouptitle{margin:0;font-size:11px;color:var(--dsw-alias-label-tertiary);}",
			// —— 动效（仅卡片淡入；reduced-motion 归零。downloading 脉冲归 kit StateDot ongoing 自管理）
			"@keyframes eso-set-appear{from{opacity:0;}to{opacity:1;}}",
			"@media (prefers-reduced-motion: reduce){.eso-set-root *,.eso-set-root *::before,.eso-set-root *::after{animation:none !important;transition:none !important;}}",
		].join("\n");
		//#endregion

		//#region 工具
		function format(template, params) {
			return String(template).replace(/\{(\w+)\}/g, (match, key) =>
				Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match);
		}
		/** RemoteResult 解包：{ok:true,value}|{ok:false,error:{message}}。 */
		function unwrap(result) {
			if (result != null && result.ok === true) return result.value;
			var detail = result != null && result.error != null ? result.error.message : "unknown remote error";
			throw new Error(detail);
		}
		/**
		 * M3 安全确认门（与 host 侧 ack 门配套，最终标记形态以 host 投递说明为准）：
		 * 未携带 ackRisks:true 启用非注册表来源时，host 返回需确认标记而不生效。
		 * 兼容两种返回形态，判定集中于此，host 签名落地后只需改这一处：
		 *   (a) RemoteResult 错误：error.code 命中约定码，或 message 命中关键词；
		 *   (b) 快照返回值内标记字段：host 落地形态为 `confirmRequired` 对象
		 *       （{id, method, ackField, reason}）；布尔旧形态
		 *       （ackRequired / needsAck / pendingAck === true）继续兼容。
		 */
		var ACK_REQUIRED_RE = /ackRisks|ack[_ -]?required|EXPERT_SOURCE_ACK|需要确认|确认后/i;
		var ACK_MARKER_FIELDS = ["ackRequired", "needsAck", "pendingAck"];
		function isAckRequiredError(error) {
			if (error == null) return false;
			return error.code === "expertSourceAckRequired" || ACK_REQUIRED_RE.test(String(error.message || ""));
		}
		function hasAckMarker(value) {
			if (value == null || typeof value !== "object") return false;
			if (ACK_MARKER_FIELDS.some(function (key) { return value[key] === true; })) return true;
			return value.confirmRequired != null && typeof value.confirmRequired === "object";
		}
		/**
		 * 下载扫描确认门（与 M3 ack 门同构；标记形态以 host 投递说明为准，宽松兼容）：
		 * sha256 验签通过但内容扫描命中时，host 返回 scanFindings + confirmRequired
		 * 标记且不落地安装；客户端弹双语警告对话框，确认后带 ackScan:true 重发。
		 */
		var SCAN_CONFIRM_RE = /ackScan|scan[_ -]?confirm|EXPERT_SOURCE_SCAN|扫描命中|扫描确认/i;
		function isScanConfirmError(error) {
			if (error == null) return false;
			return error.code === "expertSourceScanConfirmRequired" || SCAN_CONFIRM_RE.test(String(error.message || ""));
		}
		/** 命中明细提取：快照顶层优先，confirmRequired 内嵌兜底。 */
		function getScanFindings(value) {
			if (value == null || typeof value !== "object") return null;
			var direct = value.scanFindings;
			if (Array.isArray(direct) && direct.length > 0) return direct;
			var marker = value.confirmRequired;
			if (marker != null && typeof marker === "object") {
				var nested = marker.scanFindings;
				if (Array.isArray(nested) && nested.length > 0) return nested;
			}
			return null;
		}
		/** 扫描确认门标记判定：ackScan/download/update 语义的 confirmRequired 才触发确认流。 */
		function hasScanConfirmMarker(value) {
			if (value == null || typeof value !== "object") return false;
			var marker = value.confirmRequired;
			if (marker == null || typeof marker !== "object") return false;
			if (marker.ackField === "ackScan" || marker.method === "downloadSource" || marker.method === "updateSource") return true;
			// 宽松兜底：非 ackRisks 的确认门且携带命中明细时按扫描门处理。
			return marker.ackField !== "ackRisks" && getScanFindings(value) != null;
		}
		// —— 纯函数区（SET-PURE）：自包含、无组件闭包引用，供 test/client-settings.selftest.mjs
		// 按标记提取后以 new Function 直接执行——被测代码即交付代码。
		// SET-PURE-BEGIN
		/** 宿主内置来源 id：不可停用、不可删除。 */
		var BUILTIN_SOURCE_ID = "bundled-core";
		/** legacy 迁移冻结来源：host 侧拒删（随包迁移数据），UI 隐藏删除按钮。 */
		var LEGACY_SOURCE_ID = "legacy-adapted";
		function messageOf(cause) {
			return cause instanceof Error ? cause.message : String(cause);
		}
		/** v2.2 host Error.key 提取：优先 e.key，其次 message 前缀 `key:`，兜底正文词匹配。 */
		var CUSTOM_ERROR_KEYS = ["invalid", "duplicate", "limit", "readonly", "conflict", "missing"];
		function errorKeyOf(cause) {
			if (cause != null && typeof cause.key === "string" && CUSTOM_ERROR_KEYS.indexOf(cause.key) >= 0) return cause.key;
			var text = messageOf(cause);
			for (var index = 0; index < CUSTOM_ERROR_KEYS.length; index++) {
				var key = CUSTOM_ERROR_KEYS[index];
				if (text.slice(0, key.length + 1) === key + ":") return key;
			}
			var match = /\b(invalid|duplicate|limit|readonly|conflict|missing)\b/i.exec(text);
			return match == null ? null : match[1].toLowerCase();
		}
		function firstText(record, keys) {
			for (var key of keys) {
				var text = record[key];
				if (typeof text === "string" && text !== "") return text;
			}
			return "";
		}
		/** 命中明细单行摘要：host 字段名未冻结（file/rule/detail 等以投递为准），逐组取首选字段。 */
		function findingText(finding) {
			if (finding == null || typeof finding !== "object") return String(finding);
			var parts = [];
			var primary = firstText(finding, ["file", "path", "entry", "target", "expert"]);
			var rule = firstText(finding, ["rule", "pattern", "match", "category", "reason"]);
			var detail = firstText(finding, ["detail", "message", "excerpt", "line", "description"]);
			if (primary !== "") parts.push(primary);
			if (rule !== "") parts.push(rule);
			if (detail !== "") parts.push(detail);
			if (parts.length === 0) {
				for (var key of Object.keys(finding)) {
					if (finding[key]) parts.push(finding[key]);
					if (parts.length >= 2) break;
				}
			}
			return parts.join(" · ") || "—";
		}
		var GITHUB_URL_RE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/;
		var LOCAL_PATH_RE = /^(~\/|\/|\.\/|\.\.\/)[^\s]*$/;
		function looksLikeSourceUrl(value) {
			return GITHUB_URL_RE.test(value) || LOCAL_PATH_RE.test(value);
		}
		function parseMirrorPrefixes(text) {
			return String(text).split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");
		}
		/** 镜像前缀校验：全部须为 http(s) 绝对地址前缀。 */
		function mirrorPrefixesValid(list) {
			return list.every(function (prefix) { return /^https?:\/\//.test(prefix); });
		}
		/** 来源状态 → 状态点 data-tone（visual-spec §3.2 唯一映射表；未知状态回退 idle，不崩溃）。 */
		function statusToneOf(source) {
			var status = source != null ? source.status : null;
			if (status === "ok") return "ok";
			if (status === "downloading") return "downloading";
			if (status === "verifyFailed" || status === "scanRejected" || status === "error") return status;
			return "idle";
		}
		/** 状态 → 状态文字 data-tone（verifyFailed/scanRejected/error 走 danger 文字映射）。 */
		function statusTextToneOf(source) {
			var status = source != null ? source.status : null;
			return status === "verifyFailed" || status === "scanRejected" || status === "error" ? "danger" : null;
		}
		/**
		 * T4 推荐计划（按快照 recommended/recommendedNote 渲染，bundled-core 不动）：
		 * download=推荐来源未下载；enableOnly=已下载未启用；disable=非内置、非推荐且启用中。
		 */
		function computeRecommendedPlan(snap) {
			var download = [];
			var enableOnly = [];
			var disable = [];
			for (var source of snap.sources) {
				if (source.builtin === true || source.id === BUILTIN_SOURCE_ID) continue;
				// v2.2 custom 伪来源不参与推荐配置（启停在自定义专家区管理）。
				if (source.custom === true) continue;
				if (source.recommended === true) {
					if (source.installedVersion === null) download.push(source);
					else if (source.enabled !== true) enableOnly.push(source);
				} else if (source.enabled === true) {
					disable.push(source);
				}
			}
			return {
				download: download,
				enableOnly: enableOnly,
				disable: disable,
				note: typeof snap.recommendedNote === "string" ? snap.recommendedNote : null,
			};
		}
		/**
		 * T10 生效来源徽标推导（纯展示，与 lib/expert-profiles.js resolveExpertModel 链语义一致）：
		 * ① 逐专家档案（精确 trim 命中优先，其次归一 trim+lower；groups/defaults 保留键
		 * 永不作专家名）> ② 领域组（两遍扫描 exact→norm；组间按声明顺序取首个 members
		 * 命中组，首个命中组无 model → break 落 defaults）> ③ defaults.model > ④ 全空 =
		 * session（主会话模型，model=null）。
		 * @returns {source:"expert"|"group"|"defaults"|"session", model:string|null, group:string|null}
		 */
		var PROFILE_RESERVED_KEYS = ["groups", "defaults"];
		function normProfileKey(value) {
			return typeof value === "string" ? value.trim().toLowerCase() : "";
		}
		function resolveExpertModelSource(experts, groups, defaults, name) {
			var session = { source: "session", model: null, group: null };
			var key = typeof name === "string" ? name.trim() : "";
			if (key === "") return session;
			var expertMap = experts != null && typeof experts === "object" ? experts : {};
			var profile = null;
			if (PROFILE_RESERVED_KEYS.indexOf(key) < 0 && expertMap[key] != null && typeof expertMap[key] === "object") {
				profile = expertMap[key];
			}
			if (profile == null) {
				var normKey = normProfileKey(key);
				for (var entryName of Object.keys(expertMap)) {
					if (PROFILE_RESERVED_KEYS.indexOf(entryName) >= 0) continue;
					if (normProfileKey(entryName) === normKey) { profile = expertMap[entryName]; break; }
				}
			}
			if (profile != null && typeof profile.model === "string" && profile.model !== "") {
				return { source: "expert", model: profile.model, group: null };
			}
			var groupMap = groups != null && typeof groups === "object" ? groups : {};
			for (var exact of [true, false]) {
				var hits = [];
				for (var groupName of Object.keys(groupMap)) {
					var members = groupMap[groupName] != null && Array.isArray(groupMap[groupName].members)
						? groupMap[groupName].members : [];
					var memberHit = members.some(function (member) {
						return exact ? (typeof member === "string" && member.trim() === key)
							: normProfileKey(member) === normProfileKey(key);
					});
					if (memberHit) hits.push(groupName);
				}
				if (hits.length === 0) continue;
				var first = groupMap[hits[0]];
				if (first != null && typeof first.model === "string" && first.model !== "") {
					return { source: "group", model: first.model, group: hits[0] };
				}
				break; // 首个命中组未声明 model → 组层无值，落 defaults 兜底（对齐 T8 链）
			}
			var defaultsMap = defaults != null && typeof defaults === "object" ? defaults : {};
			if (typeof defaultsMap.model === "string" && defaultsMap.model !== "") {
				return { source: "defaults", model: defaultsMap.model, group: null };
			}
			return session;
		}
		/** T10 跨来源成员归组视图的来源标注（best-effort 纯函数）：成员归一名 →
		 *  来源标签列表（{kind:"source",label:来源名} 或 {kind:"custom"}，custom 由
		 *  渲染层翻译）；同名跨来源多标签共现，去重保序；无标注为空数组/undefined。 */
		function expertSourceLabels(sources, customExperts) {
			var map = {};
			var push = function (memberName, label) {
				var memberKey = normProfileKey(memberName);
				if (memberKey === "") return;
				var list = map[memberKey] != null ? map[memberKey] : (map[memberKey] = []);
				var serialized = JSON.stringify(label);
				for (var existing of list) {
					if (JSON.stringify(existing) === serialized) return;
				}
				list.push(label);
			};
			var sourceRows = Array.isArray(sources) ? sources : [];
			for (var source of sourceRows) {
				if (source == null || typeof source !== "object") continue;
				var entries = Array.isArray(source.files) ? source.files : [];
				for (var entry of entries) {
					if (entry == null || typeof entry !== "object") continue;
					var label = typeof entry.name === "string" && entry.name !== "" ? entry.name
						: typeof entry.file === "string" ? entry.file : null;
					if (label == null) continue;
					push(label, { kind: "source", label: typeof source.name === "string" && source.name !== "" ? source.name : String(source.id) });
				}
			}
			var customs = Array.isArray(customExperts) ? customExperts : [];
			for (var custom of customs) {
				if (custom == null || typeof custom !== "object" || typeof custom.name !== "string") continue;
				push(custom.name, { kind: "custom" });
			}
			return map;
		}
		/** T10 建组成员建议（纯 UI 便利，不进 lib 语义）：按自定义专家 division 归一
		 *  （trim+lower）匹配取专家名建议，保序去重；division 空返回 []。 */
		function suggestGroupMembers(customExperts, division) {
			var divisionKey = normProfileKey(division);
			if (divisionKey === "") return [];
			var customs = Array.isArray(customExperts) ? customExperts : [];
			var names = [];
			for (var custom of customs) {
				if (custom == null || typeof custom !== "object") continue;
				if (normProfileKey(custom.division) !== divisionKey) continue;
				if (typeof custom.name === "string" && custom.name !== "" && names.indexOf(custom.name) < 0) {
					names.push(custom.name);
				}
			}
			return names;
		}
		/** T10 档案脏态比较基础：键排序稳定序列化（删除重加同键不产生假脏态）。 */
		function sortedKeysJson(value) {
			if (Array.isArray(value)) return "[" + value.map(sortedKeysJson).join(",") + "]";
			if (value != null && typeof value === "object") {
				return "{" + Object.keys(value).sort().map(function (sortKey) {
					return JSON.stringify(sortKey) + ":" + sortedKeysJson(value[sortKey]);
				}).join(",") + "}";
			}
			return JSON.stringify(value);
		}
		// SET-PURE-END
		//#endregion

		//#region 面板组件
		/** statusToneOf（SET-PURE 唯一映射）→ kit StateDot 四态词表（done/ongoing/error/warning）；
		 *  idle 无中性态 → 缺席即不渲染圆点（状态文字照常）。 */
		var DOT_STATE_OF_TONE = {
			ok: "done",
			downloading: "ongoing",
			verifyFailed: "error",
			scanRejected: "error",
			error: "error",
		};
		/**
		 * 专家来源设置面板。
		 * @param props t 为宿主注入的翻译函数（locale: NS，语言切换自动重渲染）；
		 *        remote 为挂载后的 `remote.expertSources` API。
		 */
		function ExpertSourcesSettings(props) {
			var t = props.t;
			var remote = props.remote;
			var state = React.useState(null);
			var snapshot = state[0];
			var setSnapshot = state[1];
			var errorState = React.useState(null);
			var error = errorState[0];
			var setError = errorState[1];
			var busyState = React.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			var noticeState = React.useState("");
			var notice = noticeState[0];
			var setNotice = noticeState[1];
			var confirmState = React.useState(null);
			var confirmId = confirmState[0];
			var setConfirmId = confirmState[1];
			/** M3 确认门：待用户确认启用的来源（null=无待确认）。 */
			var ackPendingState = React.useState(null);
			var ackPending = ackPendingState[0];
			var setAckPending = ackPendingState[1];
			/** 下载扫描确认门：待用户确认的扫描命中（null=无待确认）。 */
			var scanPendingState = React.useState(null);
			var scanPending = scanPendingState[0];
			var setScanPending = scanPendingState[1];
			/** T4 推荐配置：待确认的预览计划（null=无待确认；{download,enableOnly,disable,note}）。 */
			var recPendingState = React.useState(null);
			var recPending = recPendingState[0];
			var setRecPending = recPendingState[1];
			var mirrorState = React.useState(null);
			var mirrorText = mirrorState[0];
			var setMirrorText = mirrorState[1];
			var addState = React.useState("");
			var addUrl = addState[0];
			var setAddUrl = addState[1];
			// v2.2 自定义专家：表单（null=收起）、行内删除两步确认、来源行展开状态。
			var customFormState = React.useState(null);
			var customForm = customFormState[0];
			var setCustomForm = customFormState[1];
			var confirmDeleteSlugState = React.useState(null);
			var confirmDeleteSlug = confirmDeleteSlugState[0];
			var setConfirmDeleteSlug = confirmDeleteSlugState[1];
			// T2 行级 disclosure：来源行展开状态（Set 多开，同一时刻可多行展开，非手风琴；
			// ux-spec §3.3）。v2.11.0 重构时状态声明丢失致渲染崩溃，v2.11.1 补回。
			var expandedSourcesState = React.useState(new Set());
			var expandedSources = expandedSourcesState[0];
			var setExpandedSources = expandedSourcesState[1];
			var toggleExpandedSource = React.useCallback(function (sourceId) {
				setExpandedSources(function (prev) {
					var next = new Set(prev);
					if (next.has(sourceId)) next.delete(sourceId); else next.add(sourceId);
					return next;
				});
			}, []);
			var copyPickState = React.useState(null);
			var copyPick = copyPickState[0];
			var setCopyPick = copyPickState[1];
			// —— T10 专家档案与分组状态（profiles 视图/本地编辑副本/disclosure/两步删除/草稿）
			var profilesViewState = React.useState(null);
			var profilesView = profilesViewState[0];
			var setProfilesView = profilesViewState[1];
			var profilesDocState = React.useState(null);
			var profilesDoc = profilesDocState[0];
			var setProfilesDoc = profilesDocState[1];
			var profilesErrorState = React.useState(null);
			var profilesError = profilesErrorState[0];
			var setProfilesError = profilesErrorState[1];
			var expandedGroupsState = React.useState(new Set());
			var expandedGroups = expandedGroupsState[0];
			var setExpandedGroups = expandedGroupsState[1];
			var toggleExpandedGroup = React.useCallback(function (groupName) {
				setExpandedGroups(function (prev) {
					var next = new Set(prev);
					if (next.has(groupName)) next.delete(groupName); else next.add(groupName);
					return next;
				});
			}, [setExpandedGroups]);
			var confirmDeleteExpertState = React.useState(null);
			var confirmDeleteExpert = confirmDeleteExpertState[0];
			var setConfirmDeleteExpert = confirmDeleteExpertState[1];
			var confirmDeleteGroupState = React.useState(null);
			var confirmDeleteGroup = confirmDeleteGroupState[0];
			var setConfirmDeleteGroup = confirmDeleteGroupState[1];
			var expertDraftState = React.useState(null);
			var expertDraft = expertDraftState[0];
			var setExpertDraft = expertDraftState[1];
			var groupDraftState = React.useState(null);
			var groupDraft = groupDraftState[0];
			var setGroupDraft = groupDraftState[1];
			// v2.13.9：document.hidden 暂停脉冲与弹窗焦点管理（dialogRef/savedFocusRef/
			// dialogOpen/esoSetTrapDialogTab）随换皮移除——downloading 动画归 kit StateDot
			// ongoing 自管理，Esc/遮罩/焦点圈闭归 kit Modal 自管理。

			var accept = React.useCallback(function (next) {
				setSnapshot(next);
				if (mirrorText === null) setMirrorText(next.mirrorPrefixes.join("\n"));
			}, [mirrorText]);

			React.useEffect(function () {
				var alive = true;
				void remote.getSources().then(function (result) {
					if (!alive) return;
					accept(unwrap(result));
				}).catch(function (cause) {
					if (alive) setError(messageOf(cause));
				});
				return function () { alive = false; };
			}, [remote]);

			// —— T10 专家档案初载：host 未挂 getExpertProfiles 时 fail-open 跳过（旧 host 兼容）。
			React.useEffect(function () {
				if (typeof remote.getExpertProfiles !== "function") return undefined;
				var alive = true;
				void remote.getExpertProfiles().then(function (result) {
					if (!alive) return;
					var view = unwrap(result);
					setProfilesView(view);
					setProfilesDoc({ experts: plainObjectOf(view.experts), groups: plainObjectOf(view.groups), defaults: plainObjectOf(view.defaults) });
				}).catch(function (cause) {
					if (alive) setProfilesError(messageOf(cause));
				});
				return function () { alive = false; };
			}, [remote]);

			/** 全局错误文案：乐观锁冲突走通用词条 settings.conflictGeneric（custom 区保留 custom.err.conflict）。 */
			var globalErrorText = function (cause) {
				return errorKeyOf(cause) === "conflict" ? t("settings.conflictGeneric") : messageOf(cause);
			};

			/** 所有写操作的统一通道：Typert Remote → host（settings.mutate 乐观锁在 host 侧）。 */
			var mutate = React.useCallback(function (invoke, okMessage) {
				if (busy) return;
				setBusy(true);
				setError(null);
				setNotice("");
				void Promise.resolve().then(invoke).then(function (result) {
					accept(unwrap(result));
					setNotice(okMessage);
				}).catch(function (cause) {
					setError(globalErrorText(cause));
					// 失败的变更不返回快照，但 host 已把失败状态记到来源行
					// （verifyFailed/scanRejected/error + statusDetail）——拉一次快照
					// 让行状态与详情刷新，否则行内状态停留为旧值。
					void remote.getSources().then(function (result) {
						accept(unwrap(result));
					}).catch(function () { /* 快照刷新失败时保留原错误提示 */ });
				}).finally(function () {
					setBusy(false);
				});
			}, [busy, accept]);

			// —— T10 专家档案与分组 helpers（纯展示推导 + 本地 doc 编辑 + 独立保存流）。
			/** 收敛为普通对象（host 返回可能是类空对象/undefined）。 */
			var plainObjectOf = function (value) {
				return value != null && typeof value === "object" && !Array.isArray(value) ? value : {};
			};
			/** 保存成功回读 getExpertProfiles 后刷新视图：view 三键为编辑副本基线。 */
			var acceptProfilesView = React.useCallback(function (view) {
				setProfilesView(view);
				setProfilesDoc({
					experts: plainObjectOf(view.experts),
					groups: plainObjectOf(view.groups),
					defaults: plainObjectOf(view.defaults),
				});
				setExpandedGroups(new Set());
				setConfirmDeleteExpert(null);
				setConfirmDeleteGroup(null);
			}, []);
			/**
			 * 徽标数据层：merged（双层合并视图，可能混入 groups/defaults 保留键）剥保留键铺底，
			 * 本地 doc 三键同键覆盖 —— 展示随编辑实时更新，且本地编辑覆盖项目层同名条目。
			 */
			var badgeLayers = function () {
				var view = profilesView != null ? profilesView : {};
				var merged = plainObjectOf(view.merged);
				var mergedExperts = {};
				var mergedGroups = {};
				for (var mergedKey of Object.keys(merged)) {
					if (mergedKey === "groups") { mergedGroups = plainObjectOf(merged[mergedKey]); continue; }
					if (mergedKey === "defaults") continue; // merged.defaults 为纯增量字段，兜底层只看 view.defaults
					mergedExperts[mergedKey] = merged[mergedKey];
				}
				var doc = profilesDoc != null ? profilesDoc : {};
				var experts = Object.assign({}, mergedExperts, plainObjectOf(doc.experts));
				var groups = Object.assign({}, mergedGroups, plainObjectOf(doc.groups));
				var defaults = plainObjectOf(doc.defaults);
				return { experts: experts, groups: groups, defaults: defaults };
			};
			/** 徽标展示规格：source→词条/色 kind；model 为 null 时不展示模型值。 */
			var profileBadgeSpec = function (name) {
				var layers = badgeLayers();
				var spec = resolveExpertModelSource(layers.experts, layers.groups, layers.defaults, name);
				var key = spec.source === "expert" ? "profiles.badge.expert"
					: spec.source === "group" ? "profiles.badge.group"
					: spec.source === "defaults" ? "profiles.badge.defaults"
					: "profiles.badge.session";
				var label = spec.source === "group" ? format(t(key), { name: spec.group }) : format(t(key), {});
				return { source: spec.source, model: spec.model, label: label };
			};
			/** 本地 doc 不可变编辑（experts/groups 段）：fn(entry)==null 表示删除该键。 */
			var editProfilesDoc = function (section, keyName, fn) {
				setProfilesDoc(function (current) {
					var base = current != null ? current : { experts: {}, groups: {}, defaults: {} };
					var sectionMap = Object.assign({}, plainObjectOf(base[section]));
					var updated = fn(sectionMap[keyName]);
					if (updated == null) delete sectionMap[keyName]; else sectionMap[keyName] = updated;
					return section === "experts" ? Object.assign({}, base, { experts: sectionMap })
						: Object.assign({}, base, { groups: sectionMap });
				});
			};
			/** 兜底模型编辑（defaults 段独立处理：整对象替换，空值删除键）。 */
			var setDefaultsModel = function (value) {
				setProfilesDoc(function (current) {
					var base = current != null ? current : { experts: {}, groups: {}, defaults: {} };
					var defaults = Object.assign({}, plainObjectOf(base.defaults));
					if (typeof value === "string" && value.trim() === "") delete defaults.model; else defaults.model = value;
					return Object.assign({}, base, { defaults: defaults });
				});
			};
			/** tools/skills/mcp 本期只读摘要文案（纯展示）。 */
			var profileEntryText = function (entry) {
				var entryMap = entry != null && typeof entry === "object" ? entry : {};
				var tools = entryMap.tools != null && typeof entryMap.tools === "object" ? entryMap.tools : {};
				var allowCount = Array.isArray(tools.allow) ? tools.allow.length : 0;
				var denyCount = Array.isArray(tools.deny) ? tools.deny.length : 0;
				var parts = [];
				if (allowCount > 0 || denyCount > 0) parts.push("allow " + allowCount + " · deny " + denyCount);
				var skills = Array.isArray(entryMap.skills) ? entryMap.skills : [];
				if (skills.length > 0) parts.push("skills: " + skills.join("、"));
				var mcp = Array.isArray(entryMap.mcp) ? entryMap.mcp : [];
				if (mcp.length > 0) parts.push("mcp: " + mcp.join("、"));
				return parts.length > 0 ? parts.join(" · ") : t("profiles.expert.none");
			};
			var setExpertField = function (name, field, value) {
				editProfilesDoc("experts", name, function (entry) {
					var next = Object.assign({}, entry != null && typeof entry === "object" ? entry : {});
					if (typeof value === "string" && value.trim() === "") delete next[field]; else next[field] = value;
					return next;
				});
			};
			var setGroupField = function (name, field, value) {
				editProfilesDoc("groups", name, function (entry) {
					var next = Object.assign({}, entry != null && typeof entry === "object" ? entry : {});
					if (typeof value === "string" && value.trim() === "") delete next[field]; else next[field] = value;
					return next;
				});
			};
			/** 添加专家档案条目：名字空→表单错误；已存在→覆盖合并（保留既有 tools/skills/mcp）。 */
			var runAddExpertDraft = function () {
				var draft = expertDraft != null ? expertDraft : {};
				var name = typeof draft.name === "string" ? draft.name.trim() : "";
				if (name === "") { setProfilesError(t("profiles.err.form")); return; }
				if (name === "groups" || name === "defaults") { setProfilesError(t("profiles.err.form")); return; }
				setProfilesError(null);
				editProfilesDoc("experts", name, function (entry) {
					var existing = entry != null && typeof entry === "object" ? entry : {};
					var next = Object.assign({}, existing);
					if (typeof draft.model === "string" && draft.model.trim() !== "") next.model = draft.model.trim(); else delete next.model;
					if (typeof draft.effort === "string" && draft.effort.trim() !== "") next.effort = draft.effort.trim(); else delete next.effort;
					return next;
				});
				setExpertDraft(null);
			};
			var runDeleteExpert = function (name) {
				if (confirmDeleteExpert !== name) { setConfirmDeleteExpert(name); return; }
				setProfilesError(null);
				editProfilesDoc("experts", name, function () { return null; });
				setConfirmDeleteExpert(null);
			};
			/** 新建分组：名字空→表单错误；membersText 逐行 trim、去空行、保序去重。 */
			var runAddGroupDraft = function () {
				var draft = groupDraft != null ? groupDraft : {};
				var name = typeof draft.name === "string" ? draft.name.trim() : "";
				if (name === "" || name === "experts" || name === "groups" || name === "defaults") {
					setProfilesError(t("profiles.err.form"));
					return;
				}
				var members = [];
				var lines = typeof draft.membersText === "string" ? draft.membersText.split("\n") : [];
				for (var line of lines) {
					var member = line.trim();
					if (member === "" || members.indexOf(member) >= 0) continue;
					members.push(member);
				}
				setProfilesError(null);
				editProfilesDoc("groups", name, function (entry) {
					var existing = entry != null && typeof entry === "object" ? entry : {};
					var next = Object.assign({}, existing);
					if (typeof draft.model === "string" && draft.model.trim() !== "") next.model = draft.model.trim(); else delete next.model;
					if (members.length > 0) next.members = members; else delete next.members;
					return next;
				});
				setGroupDraft(null);
			};
			var runDeleteGroup = function (name) {
				if (confirmDeleteGroup !== name) { setConfirmDeleteGroup(name); return; }
				setProfilesError(null);
				editProfilesDoc("groups", name, function () { return null; });
				setExpandedGroups(function (prev) {
					var next = new Set(prev);
					next.delete(name);
					return next;
				});
				setConfirmDeleteGroup(null);
			};
			/**
			 * 独立保存流（不 walk mutate）：saveExpertProfiles 整文档替换 → 成功回读
			 * getExpertProfiles 刷新视图；host 校验失败 throw e.key='invalid' → 专属词条。
			 */
			var runSaveProfiles = function () {
				if (busy) return;
				var doc = profilesDoc != null ? profilesDoc : { experts: {}, groups: {}, defaults: {} };
				setBusy(true);
				setProfilesError(null);
				setNotice("");
				void Promise.resolve().then(function () {
					return remote.saveExpertProfiles({
						experts: plainObjectOf(doc.experts),
						groups: plainObjectOf(doc.groups),
						defaults: plainObjectOf(doc.defaults),
					});
				}).then(function () {
					return remote.getExpertProfiles();
				}).then(function (result) {
					acceptProfilesView(unwrap(result));
					setNotice(t("profiles.saved"));
				}).catch(function (cause) {
					setProfilesError(errorKeyOf(cause) === "invalid" ? t("profiles.err.invalid") : messageOf(cause));
				}).finally(function () {
					setBusy(false);
				});
			};

			if (snapshot === null) {
				return React.createElement("div", { className: "eso-set-root" },
					React.createElement("p", { className: "eso-set-hint" }, t("settings.loading")),
					error === null ? null : React.createElement("div", { className: "eso-set-alert", role: "alert" },
						React.createElement(Primitives.StateDot, { state: "error", size: 8, "aria-hidden": "true" }),
						format(t("status.error"), {}) + "：" + error));
			}

			var sources = snapshot.sources;
			var statusLabel = function (source) {
				var key = "status." + source.status;
				return t(key);
			};
			// T2 状态色由模块级纯函数 statusToneOf/statusTextToneOf 提供（SET-PURE 区，可测）。

			var openRecommendedPreview = function () {
				if (busy) return;
				// computeRecommendedPlan 已上移为模块级纯函数（SET-PURE 区）。
				setRecPending(computeRecommendedPlan(snapshot));
			};

			/** 去重组 rule 透出：已知规则映射双语词条，未知规则原样透出（不猜测）。 */
			var DEDUP_RULE_KEYS = {
				"agency-path-pair": "dedup.rule.agency-path-pair",
				"name-match": "dedup.rule.name-match",
				"mixed": "dedup.rule.mixed",
			};
			var dedupRuleLabel = function (rule) {
				return DEDUP_RULE_KEYS[rule] != null ? t(DEDUP_RULE_KEYS[rule]) : rule;
			};
			/** 来源 id → 展示名（快照行缺失时回退 id，不崩溃）。 */
			var sourceNameOf = function (sourceId) {
				var entry = sources.find(function (item) { return item.id === sourceId; });
				return entry != null ? entry.name : sourceId;
			};

			/** setSourceEnabled 统一执行通道：ackRisks=false 首发探测确认门，确认后 true 重发。 */
			var runSetEnabled = function (source, enabling, ackRisks, doneMessage) {
				if (busy) return;
				setBusy(true);
				setError(null);
				setNotice("");
				void Promise.resolve().then(function () {
					return remote.setSourceEnabled(source.id, enabling, snapshot.revision, ackRisks);
				}).then(function (result) {
					var ackNeeded = enabling && ackRisks !== true && (
						(result != null && result.ok !== true && isAckRequiredError(result.error)) ||
						(result != null && result.ok === true && hasAckMarker(result.value)));
					if (ackNeeded) {
						// 需确认标记：不采纳快照（不生效），弹确认对话框等待用户裁决。
						setAckPending(source);
						return;
					}
					accept(unwrap(result));
					setNotice(doneMessage);
				}).catch(function (cause) {
					setError(globalErrorText(cause));
					void remote.getSources().then(function (result) {
						accept(unwrap(result));
					}).catch(function () { /* 快照刷新失败时保留原错误提示 */ });
				}).finally(function () {
					setBusy(false);
				});
			};

			/** 下载/更新统一执行通道：ackScan=false 首发探测扫描确认门，确认后 true 重发。 */
			var runFetch = function (source, channel, kind, ackScan) {
				if (busy) return;
				setBusy(true);
				setError(null);
				setNotice("");
				void Promise.resolve().then(function () {
					return kind === "update"
						? remote.updateSource(source.id, channel, snapshot.revision, ackScan)
						: remote.downloadSource(source.id, channel, snapshot.revision, ackScan);
				}).then(function (result) {
					var scanNeeded = ackScan !== true && (
						(result != null && result.ok !== true && isScanConfirmError(result.error)) ||
						(result != null && result.ok === true && hasScanConfirmMarker(result.value)));
					if (scanNeeded) {
						var value = result != null && result.ok === true ? result.value : null;
						if (value != null) {
							// 快照携带 skippedSymlinks/行内扫描摘要，随确认流刷新（revision 未变）。
							accept(value);
						} else {
							void remote.getSources().then(function (fresh) {
								accept(unwrap(fresh));
							}).catch(function () { /* 快照刷新失败时保留原错误提示 */ });
						}
						setScanPending({
							source: source, channel: channel, kind: kind,
							findings: value != null ? getScanFindings(value) : null,
						});
						return;
					}
					accept(unwrap(result));
					setNotice(kind === "update" ? t("sources.updateStarted") : t("sources.downloadStarted"));
				}).catch(function (cause) {
					setError(globalErrorText(cause));
					void remote.getSources().then(function (result) {
						accept(unwrap(result));
					}).catch(function () { /* 快照刷新失败时保留原错误提示 */ });
				}).finally(function () {
					setBusy(false);
				});
			};

			/** 启用/停用开关入口：启用走 M3 确认门；拒绝路径=不发送请求、保持停用。 */
			var toggleSource = function (source) {
				if (busy) return;
				if (source.enabled !== true) {
					runSetEnabled(source, true, false, t("sources.enabledDone"));
				} else {
					runSetEnabled(source, false, false, t("sources.disabledDone"));
				}
			};

			/**
			 * T2 统一确认弹窗（v2.13.9 换皮：chrome 归 kit Modal）：portal 到 body、
			 * 遮罩/Esc/焦点圈闭与关闭按钮（closeLabel 本地化）归 kit；本层只给
			 * 标题/正文/children/底部动作。取消侧 autoFocus 经 rest 透传（ux-spec §5
			 * 取消侧先落焦点保留）；风险弹窗以 confirm 按钮 primary 变体 + 正文措辞
			 * 承担风险语义（kit Button 无 danger 变体，visual-spec v2.0 §5）。
			 */
			var renderConfirmModal = function (spec) {
				return React.createElement(Primitives.Modal, {
					open: true,
					onClose: spec.onCancel,
					title: spec.title,
					closeLabel: t("modal.close"),
					children: React.createElement(React.Fragment, null,
						React.createElement("p", { className: "eso-set-modal-body" }, spec.body),
						spec.children === undefined ? null : spec.children),
					footer: React.createElement(React.Fragment, null,
						React.createElement(Primitives.Button, {
							variant: "ghost", size: "sm", autoFocus: true, disabled: busy,
							onClick: spec.onCancel,
						}, spec.cancelLabel),
						React.createElement(Primitives.Button, {
							variant: "primary", size: "sm",
							disabled: busy || spec.confirmDisabled === true,
							onClick: spec.onConfirm,
						}, spec.confirmLabel)),
				});
			};

			/** M3 确认对话框（双语）：确认=带 ackRisks:true 重发；取消=保持停用。 */
			var ackDialog = ackPending === null ? null : renderConfirmModal({
				title: format(t("sources.ackTitle"), { name: ackPending.name }),
				body: t("sources.ackBody"),
				cancelLabel: t("sources.ackCancel"),
				confirmLabel: t("sources.ackConfirm"),
				onCancel: function () {
					setAckPending(null);
					setNotice(t("sources.ackCancelled"));
				},
				onConfirm: function () {
					var pending = ackPending;
					setAckPending(null);
					runSetEnabled(pending, true, true, t("sources.enabledDone"));
				},
			});

			/**
			 * 下载扫描确认对话框（双语）：
			 * 列命中明细（data-warn 4px warn 方点），明示「已过 sha256 验签；内容为第三方 persona，自动扫描非安全审查」；
			 * 确认=带 ackScan:true 重发；取消=中止本次安装。
			 */
			var scanDialog = scanPending === null ? null : (function () {
				var findings = Array.isArray(scanPending.findings) ? scanPending.findings : [];
				var shown = findings.slice(0, 10);
				return renderConfirmModal({
					title: format(t("sources.scanTitle"), { name: scanPending.source.name }),
					body: t("sources.scanBody"),
					cancelLabel: t("sources.scanCancel"),
					confirmLabel: t("sources.scanConfirm"),
					onCancel: function () {
						setScanPending(null);
						setNotice(t("sources.scanCancelled"));
					},
					onConfirm: function () {
						var pending = scanPending;
						setScanPending(null);
						runFetch(pending.source, pending.channel, pending.kind, true);
					},
					children: findings.length === 0 ? null : React.createElement("div", null,
						React.createElement("p", { className: "eso-set-hint" }, t("sources.scanFindingsTitle")),
						React.createElement("ul", { className: "eso-set-modal-list", "data-warn": "" },
							shown.map(function (finding, index) {
								return React.createElement("li", { key: index }, findingText(finding));
							}),
							findings.length > shown.length ? React.createElement("li", null,
								format(t("sources.scanMore"), { count: findings.length - shown.length })) : null)),
				});
			})();

			/**
			 * T4 推荐配置预览对话框（双语）：
			 * 按快照 recommended/recommendedNote 列出将下载启用/将停用的来源，
			 * 双语说明透出；确认后循环既有方法执行（download→enable→setSourceEnabled
			 * 停用非推荐），bundled-core 不动。下载扫描确认门按预览确认自动带
			 * ackScan:true 重发，命中明细保留在来源行。
			 */
			var recListBlock = function (title, list) {
				if (list.length === 0) return null;
				return React.createElement("div", null,
					React.createElement("p", { className: "eso-set-modal-grouptitle" }, title),
					React.createElement("ul", { className: "eso-set-modal-list" },
						list.map(function (source) {
							return React.createElement("li", { key: source.id }, source.name);
						})));
			};
			var recDialog = recPending === null ? null : (function () {
				var plan = recPending;
				var empty = plan.download.length === 0 && plan.enableOnly.length === 0 && plan.disable.length === 0;
				return renderConfirmModal({
					title: t("rec.previewTitle"),
					body: t("rec.scanHint"),
					cancelLabel: t("rec.cancel"),
					confirmLabel: t("rec.confirm"),
					confirmDisabled: empty,
					onCancel: function () { setRecPending(null); },
					onConfirm: function () { setRecPending(null); runApplyRecommended(plan); },
					children: React.createElement(React.Fragment, null,
						empty ? React.createElement("p", { className: "eso-set-modal-body" }, t("rec.noChanges")) : React.createElement("div", null,
							recListBlock(t("rec.willDownload"), plan.download),
							recListBlock(t("rec.willEnableOnly"), plan.enableOnly),
							recListBlock(t("rec.willDisable"), plan.disable)),
						plan.note === null ? null : React.createElement("p", { className: "eso-set-hint" }, t("rec.noteLabel") + " " + plan.note)),
				});
			})();

			/**
			 * T4 推荐配置批量执行：以最新快照 revision 起链，逐推荐来源
			 * download（扫描确认门命中→ackScan:true 重发并计数）→ enable（已启用跳过），
			 * 再逐非推荐来源 setSourceEnabled(false)（builtin/bundled-core 恒跳过）。
			 * 任一步失败即中断并刷新快照（host 乐观锁保证无半写 revision）。
			 */
			var runApplyRecommended = function (plan) {
				if (busy || plan == null) return;
				setBusy(true);
				setError(null);
				setNotice(t("rec.applying"));
				var scanHits = 0;
				void remote.getSources().then(function (first) {
					var chain = Promise.resolve(unwrap(first));
					var chainStep = function (step) {
						chain = chain.then(step);
					};
					var downloadStep = function (source) {
						chainStep(function (snap) {
							return Promise.resolve(remote.downloadSource(source.id, "github", snap.revision, false))
								.then(function (result) {
									var scanNeeded = (result != null && result.ok !== true && isScanConfirmError(result.error)) ||
										(result != null && result.ok === true && hasScanConfirmMarker(result.value));
									if (!scanNeeded) return unwrap(result);
									var value = result != null && result.ok === true ? result.value : null;
									var findings = value != null ? getScanFindings(value) : null;
									scanHits += Array.isArray(findings) ? findings.length : 0;
									return Promise.resolve(remote.downloadSource(source.id, "github", snap.revision, true)).then(unwrap);
								});
						});
					};
					var enableStep = function (source) {
						chainStep(function (snap) {
							var fresh = snap.sources.find(function (entry) { return entry.id === source.id; });
							if (fresh == null || fresh.enabled === true || fresh.builtin === true) return snap;
							return Promise.resolve(remote.setSourceEnabled(source.id, true, snap.revision, true)).then(unwrap);
						});
					};
					var disableStep = function (source) {
						chainStep(function (snap) {
							var fresh = snap.sources.find(function (entry) { return entry.id === source.id; });
							if (fresh == null || fresh.enabled !== true || fresh.builtin === true || fresh.custom === true) return snap;
							return Promise.resolve(remote.setSourceEnabled(source.id, false, snap.revision, true)).then(unwrap);
						});
					};
					for (var source of plan.download) { downloadStep(source); enableStep(source); }
					for (var source of plan.enableOnly) { enableStep(source); }
					for (var source of plan.disable) { disableStep(source); }
					return chain;
				}).then(function (snap) {
					accept(snap);
					setNotice(scanHits > 0 ? format(t("rec.doneScan"), { count: scanHits }) : t("rec.done"));
				}).catch(function (cause) {
					setError(globalErrorText(cause));
					void remote.getSources().then(function (result) {
						accept(unwrap(result));
					}).catch(function () { /* 快照刷新失败时保留原错误提示 */ });
				}).finally(function () {
					setBusy(false);
				});
			};

			/**
			 * v2.2 自定义专家（用户反馈：自定义专家管理 UI + per-expert 启停）。
			 * 写路径单一：custom 启停走 saveCustom 的 enabled 参数；setExpertEnabled
			 * 对 custom 伪来源只读（host 拒绝）。错误按 host Error.key 双语分支渲染。
			 */
			var customList = Array.isArray(snapshot.customExperts) ? snapshot.customExperts : [];
			var customDegraded = snapshot.customExpertsError != null ? String(snapshot.customExpertsError) : null;
			var CUSTOM_QUOTA_MAX = 200;
			var customQuota = customList.length;
			var customErrorText = function (cause) {
				var key = errorKeyOf(cause);
				return key != null ? t("custom.err." + key) : messageOf(cause);
			};
			var refreshAfterError = function () {
				void remote.getSources().then(function (result) { accept(unwrap(result)); }).catch(function () { /* 保留原错误提示 */ });
			};
			var runSaveCustom = function (input, enabled, okMessage) {
				if (busy) return;
				setBusy(true); setError(null); setNotice("");
				void Promise.resolve().then(function () {
					return remote.saveCustom(input, enabled, snapshot.revision);
				}).then(function (result) {
					accept(unwrap(result));
					setCustomForm(null);
					setNotice(okMessage);
				}).catch(function (cause) {
					setError(customErrorText(cause));
					refreshAfterError();
				}).finally(function () { setBusy(false); });
			};
			/** 行内启停：custom 记录无 prompt 下发——先 getCustom 取详情再 saveCustom 翻转。 */
			var runToggleCustom = function (record) {
				if (busy) return;
				setBusy(true); setError(null); setNotice("");
				void Promise.resolve().then(function () {
					return remote.getCustom(record.slug);
				}).then(function (result) { return unwrap(result); }).then(function (detail) {
					return remote.saveCustom({
						slug: detail.slug,
						name: detail.name,
						description: detail.description,
						prompt: detail.prompt,
						division: detail.division == null ? undefined : detail.division,
						emoji: detail.emoji == null ? undefined : detail.emoji,
					}, !(detail.enabled === true), snapshot.revision);
				}).then(function (result) {
					accept(unwrap(result));
					setNotice(t("custom.toggled"));
				}).catch(function (cause) {
					setError(customErrorText(cause));
					refreshAfterError();
				}).finally(function () { setBusy(false); });
			};
			var runEditCustom = function (record) {
				if (busy) return;
				setBusy(true); setError(null);
				void Promise.resolve().then(function () {
					return remote.getCustom(record.slug);
				}).then(function (result) {
					var detail = unwrap(result);
					setCustomForm({
						slug: detail.slug,
						name: detail.name,
						description: detail.description,
						prompt: detail.prompt,
						division: detail.division == null ? "" : detail.division,
						emoji: detail.emoji == null ? "" : detail.emoji,
						enabled: detail.enabled === true,
						copyFrom: null,
					});
				}).catch(function (cause) { setError(customErrorText(cause)); })
				.finally(function () { setBusy(false); });
			};
			var runDeleteCustom = function (record) {
				if (busy) return;
				setBusy(true); setError(null); setNotice("");
				void Promise.resolve().then(function () {
					return remote.deleteCustom(record.slug, snapshot.revision);
				}).then(function (result) {
					accept(unwrap(result));
					setNotice(t("custom.deleted"));
				}).catch(function (cause) {
					setError(customErrorText(cause));
					refreshAfterError();
				}).finally(function () {
					setConfirmDeleteSlug(null);
					setBusy(false);
				});
			};
			/** 从来源专家复制：元数据预填 + getExpertContent 读取正文预填 prompt
			 *  （读取失败按 Error.key 双语提示，表单保留可手填）。 */
			var openCopyForm = function (source, fileEntry) {
				var baseName = fileEntry.file.split("/").pop().replace(/\.md$/, "");
				var ref = { sourceId: source.id, file: fileEntry.file };
				setCustomForm({
					slug: null,
					name: fileEntry.name != null && fileEntry.name !== "" ? fileEntry.name : baseName,
					description: "",
					prompt: "",
					division: "", emoji: "",
					enabled: true,
					copyFrom: source.id + "/" + fileEntry.file,
					loadingContent: true,
				});
				void Promise.resolve().then(function () {
					return remote.getExpertContent(ref);
				}).then(function (result) {
					var detail = unwrap(result);
					setCustomForm(function (form) {
						return form == null ? form : Object.assign({}, form, { prompt: detail.content, loadingContent: false });
					});
				}).catch(function (cause) {
					var key = errorKeyOf(cause);
					setError(key != null ? t("custom.err." + key) : t("custom.err.invalid"));
					setCustomForm(function (form) {
						return form == null ? form : Object.assign({}, form, { loadingContent: false, contentFailed: true });
					});
				});
			};
			/** 表单提交：本地只做非空短路（精确校验由 host 产出 Error.key 双语提示）。 */
			var runSubmitCustom = function () {
				if (busy || customForm == null) return;
				var input = {
					slug: customForm.slug == null || customForm.slug === "" ? undefined : customForm.slug,
					name: customForm.name,
					description: customForm.description,
					prompt: customForm.prompt,
					division: customForm.division === "" ? undefined : customForm.division,
					emoji: customForm.emoji === "" ? undefined : customForm.emoji,
				};
				if (typeof input.name !== "string" || input.name.trim() === "" ||
					typeof input.description !== "string" || input.description.trim() === "" ||
					typeof input.prompt !== "string" || input.prompt === "") {
					setError(t("custom.err.invalid"));
					return;
				}
				runSaveCustom(input, customForm.enabled === true, t("custom.saved"));
			};
			/** per-expert 启停（CatalogSnapshot 粒度）：custom 伪来源 readonly 由 host 拒绝，
			 *  client 侧对 custom 行直接置灰不发起请求。 */
			var runSetExpertEnabled = function (source, fileEntry, enabling) {
				if (busy) return;
				setBusy(true); setError(null); setNotice("");
				void Promise.resolve().then(function () {
					return remote.setExpertEnabled({ sourceId: source.id, file: fileEntry.file }, enabling, snapshot.revision);
				}).then(function (result) {
					accept(unwrap(result));
					setNotice(t("custom.done"));
				}).catch(function (cause) {
					setError(customErrorText(cause));
					refreshAfterError();
				}).finally(function () { setBusy(false); });
			};

			// T2 来源行（visual-spec v2.0 §R2 + ux-spec §3.3）：徽标归 kit Tag（tone 语义表）、
			// 状态点归 kit StateDot、开关归 kit Switch、行级披露归 kit DisclosureRow
			// （受控多开、leading 按钮 aria-expanded 归 kit）、两步删除 data-confirm
			// filled 态以 Button outline→primary 变体强调承担。
			var rows = sources.map(function (source) {
				var locked = source.builtin === true;
				// v2.2 custom 伪来源：仅作管理入口展示（启停/下载/删除均走自定义专家区）。
				var isCustomPseudo = source.custom === true;
				// legacy-adapted 以 builtin:false 上报（可停用），但 host 拒删（随包迁移冻结数据）：
				// 客户端按 id 冻结删除入口，与 host remoteRemoveSource 的拒绝逻辑保持一致。
				var frozen = source.id === LEGACY_SOURCE_ID;
				var removable = !locked && !frozen && !isCustomPseudo;
				var downloading = source.status === "downloading" || busy;
				var confirmingRemove = confirmId === source.id;
				// v2.2 行级专家清单（host 未投递时缺省空数组）与展开状态（Set 多开）。
				var fileList = Array.isArray(source.files) ? source.files : [];
				var expanded = expandedSources.has(source.id);
				// 行内扫描命中/跳过符号链接摘要：行级字段优先，快照顶层兜底（host 投递形态兼容）。
				var rowScanFindings = Array.isArray(source.scanFindings) && source.scanFindings.length > 0
					? source.scanFindings
					: (Array.isArray(snapshot.scanFindings) && snapshot.scanFindings.length > 0 ? snapshot.scanFindings : []);
				var rowSkippedSymlinks = Array.isArray(source.skippedSymlinks) && source.skippedSymlinks.length > 0
					? source.skippedSymlinks
					: (Array.isArray(snapshot.skippedSymlinks) && snapshot.skippedSymlinks.length > 0 ? snapshot.skippedSymlinks : []);
				// 行级披露归 kit DisclosureRow（v2.13.9）：受控 open + onToggle 多开；
				// children 仅展开时渲染，region Esc 收起保留（回焦触发按钮归 kit 焦点管理）。
				var filesDisclosure = fileList.length === 0 ? null : React.createElement(Primitives.DisclosureRow, {
					icon: null,
					title: t("files.toggle") + "（" + fileList.length + "）",
					open: expanded,
					expandable: true,
					onToggle: function () { toggleExpandedSource(source.id); },
					children: React.createElement("ul", {
						className: "eso-set-files", role: "region",
						"aria-label": format(t("sources.expandHint"), { name: source.name }),
						onKeyDown: function (event) {
							if (event.key !== "Escape") return;
							toggleExpandedSource(source.id);
						},
					},
						fileList.map(function (entry) {
							var effectiveEnabled = entry.enabled !== false && entry.disabled !== true;
							var greyed = isCustomPseudo;
							var badges = [];
							if (entry.disabled === true) badges.push(React.createElement("span", { key: "dis", className: "eso-set-dangertext" }, t("custom.disabledBadge")));
							if (entry.shadowed === true) badges.push(React.createElement(Primitives.Tag, { key: "sha", tone: "neutral" }, t("dedup.shadowed")));
							if (entry.custom === true) badges.push(React.createElement(Primitives.Tag, { key: "cus", tone: "info" }, t("custom.badge")));
							return React.createElement("li", {
								key: entry.file, className: "eso-set-file-row",
								"data-disabled": effectiveEnabled ? undefined : "",
							},
								React.createElement("span", { className: "eso-set-path" }, entry.file),
								entry.name == null || entry.name === "" ? null : React.createElement("span", { className: "eso-set-file-name" }, entry.name),
								entry.title == null || entry.title === "" || entry.title === entry.name ? null : React.createElement("span", { className: "eso-set-meta" }, entry.title),
								badges,
								React.createElement("span", { className: "eso-set-toggle" },
									React.createElement(Primitives.Switch, {
										checked: effectiveEnabled,
										disabled: greyed || downloading,
										label: entry.file,
										onChange: function () { runSetExpertEnabled(source, entry, !effectiveEnabled); },
									}),
									React.createElement("span", { className: "eso-set-meta" }, t("sources.enable"))),
								greyed ? React.createElement("span", { className: "eso-set-meta" }, t("custom.manageHint")) : null);
						})),
				});
				return React.createElement("li", {
					key: source.id, className: "eso-set-row",
					"data-greyed": isCustomPseudo ? "" : undefined,
				},
					React.createElement("div", { className: "eso-set-row-main" },
						React.createElement("span", { className: "eso-set-name" }, source.name),
						locked ? React.createElement(Primitives.Tag, { tone: "neutral", title: t("sources.builtinHint") }, t("sources.builtin")) : null,
						source.recommended === true ? React.createElement(Primitives.Tag, { tone: "success" }, t("rec.recommended")) : null,
						frozen ? React.createElement("span", { className: "eso-set-meta", title: t("sources.legacyHint") }, t("sources.legacyHint")) : null,
						isCustomPseudo ? React.createElement(Primitives.Tag, { tone: "info" }, t("custom.badge")) : null,
						source.upstream === "" ? null : React.createElement("a", {
							className: "eso-set-link", href: source.upstream, target: "_blank", rel: "noreferrer",
						}, source.upstream),
						React.createElement("span", { className: "eso-set-meta" }, t("sources.license") + "：" + (source.license === "" ? "—" : source.license)),
						React.createElement("span", { className: "eso-set-meta" }, t("sources.version") + "：" + (source.installedVersion === null ? t("sources.notInstalled") : source.installedVersion))),
					React.createElement("div", {
						className: "eso-set-status", role: "status",
						"data-tone": statusTextToneOf(source) === null ? undefined : statusTextToneOf(source),
					},
						// v2.13.9：状态点归 kit StateDot（done/ongoing/error 四态词表；
						// idle 无中性态→不渲染圆点，仅状态文字），映射经 statusToneOf 唯一表。
						DOT_STATE_OF_TONE[statusToneOf(source)] === undefined ? null : React.createElement(Primitives.StateDot, {
							state: DOT_STATE_OF_TONE[statusToneOf(source)], size: 8, "aria-hidden": "true",
						}),
						statusLabel(source),
						source.statusDetail === null ? null : React.createElement("span", { className: "eso-set-status-detail" }, source.statusDetail),
						rowScanFindings.length === 0 ? null : React.createElement(Primitives.Tag, {
							tone: "warning", title: rowScanFindings.slice(0, 10).map(findingText).join("\n"),
						}, format(t("sources.scanHits"), { count: rowScanFindings.length })),
						rowSkippedSymlinks.length === 0 ? null : React.createElement(Primitives.Tag, {
							tone: "neutral", title: rowSkippedSymlinks.slice(0, 10).join("\n"),
						}, format(t("sources.skippedSymlinks"), { count: rowSkippedSymlinks.length }))),
					React.createElement("div", { className: "eso-set-actions" },
						// T2 反馈④：启用控制只标『启用』（选中=启用），去掉『停用』歧义措辞。
						// v2.2 custom 伪来源行置灰并在自定义专家区管理（host 对 custom readonly）。
						React.createElement("span", { className: "eso-set-toggle", title: isCustomPseudo ? t("custom.manageHint") : undefined },
							React.createElement(Primitives.Switch, {
								checked: source.enabled === true,
								disabled: locked || downloading || isCustomPseudo,
								label: format(t("sources.toggle"), { name: source.name }),
								onChange: function () { toggleSource(source); },
							}),
							React.createElement("span", { className: "eso-set-meta" }, t("sources.enable"))),
						isCustomPseudo ? null : React.createElement(Primitives.Button, {
							variant: "outline", size: "sm", disabled: downloading,
							onClick: function () { runFetch(source, "github", "download", false); },
						}, t("sources.downloadGithub")),
						isCustomPseudo ? null : React.createElement(Primitives.Button, {
							variant: "outline", size: "sm", disabled: downloading,
							onClick: function () { runFetch(source, "cdn", "download", false); },
						}, t("sources.downloadCdn")),
						isCustomPseudo ? null : React.createElement(Primitives.Button, {
							variant: "outline", size: "sm", disabled: downloading,
							onClick: function () { runFetch(source, "cdn", "update", false); },
						}, t("sources.update")),
						removable ? React.createElement(Primitives.Button, {
							// 两步删除：armed 态以 primary 变体强调（kit 无 danger 变体，v2.13.9 起语义不变）。
							variant: confirmingRemove ? "primary" : "outline", size: "sm",
							disabled: downloading,
							"aria-label": format(t("sources.removeToggle"), { name: source.name }),
							onClick: function () {
								if (!confirmingRemove) {
									setConfirmId(source.id);
									return;
								}
								setConfirmId(null);
								mutate(function () {
									return remote.removeSource(source.id, snapshot.revision);
								}, t("sources.removed"));
							},
							onBlur: function () {
								if (confirmId === source.id) setConfirmId(null);
							},
							}, confirmingRemove ? t("sources.removeConfirm") : t("sources.remove")) : null),
					filesDisclosure);
			});

			var conflicts = snapshot.conflicts.map(function (conflict, index) {
				return React.createElement("li", { key: conflict.expert + ":" + index },
					format(t("conflicts.item"), { expert: conflict.expert, sources: conflict.sources.join(" / ") }));
			});

			// T2 锚点分区条（ux-spec §1）：单列滚动 + 顶部锚点导航；空区整区隐藏（dedup 无组无冲突不渲染）。
			var dedupGroups = Array.isArray(snapshot.dedupGroups) ? snapshot.dedupGroups : [];
			var hasDedup = dedupGroups.length > 0 || conflicts.length > 0;
			var scrollToSection = function (event) {
				var target = event.currentTarget.getAttribute("data-target");
				var node = target === null ? null : document.getElementById(target);
				if (node == null) return;
				var reduced = typeof window !== "undefined" && window.matchMedia != null
					&& window.matchMedia("(prefers-reduced-motion: reduce)").matches;
				node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
			};
			var navItems = [
				{ id: "eso-set-sec-rec", label: t("nav.recommended") },
				{ id: "eso-set-sec-sources", label: t("nav.sources") },
				hasDedup ? { id: "eso-set-sec-dedup", label: t("nav.dedup") } : null,
				{ id: "eso-set-sec-custom", label: t("nav.custom") },
				{ id: "eso-set-sec-profiles", label: t("nav.profiles") },
				{ id: "eso-set-sec-mirrors", label: t("nav.mirrors") },
				{ id: "eso-set-sec-add", label: t("nav.add") },
			].filter(function (item) { return item !== null; });
			// T2 镜像脏态：文本偏离快照即强调保存按钮并提示未保存（ux-spec §3.6）。
			var mirrorDirty = mirrorText !== snapshot.mirrorPrefixes.join("\n");
			// —— T10 档案脏态：本地 doc 与视图三键稳定序列化比较（sortedKeysJson 键排序，删除重加不假脏）。
			var profilesDirty = profilesDoc != null && profilesView != null && (
				sortedKeysJson(plainObjectOf(profilesDoc.experts)) !== sortedKeysJson(plainObjectOf(profilesView.experts)) ||
				sortedKeysJson(plainObjectOf(profilesDoc.groups)) !== sortedKeysJson(plainObjectOf(profilesView.groups)) ||
				sortedKeysJson(plainObjectOf(profilesDoc.defaults)) !== sortedKeysJson(plainObjectOf(profilesView.defaults)));
			// T10 成员归一名（trim+lower，与 SET-PURE normProfileKey 同口径）。
			var normalizeMemberKey = function (value) {
				return typeof value === "string" ? value.trim().toLowerCase() : "";
			};
			// T10 建组预填选项：自定义专家 division 去重保序（纯 UI 便利）。
			var customDivisions = (function () {
				var seen = [];
				for (var customRow of customList) {
					var division = customRow != null && typeof customRow.division === "string" ? customRow.division.trim() : "";
					if (division !== "" && seen.indexOf(division) < 0) seen.push(division);
				}
				return seen;
			})();

			return React.createElement("div", { className: "eso-set-root" },
				// 页头：插件名 14px/600 + 副标 + 右侧重新加载（visual-spec 页头规格）。
				React.createElement("div", { className: "eso-set-header" },
					// T2 反馈①：section 主标题直接用插件名，保留一行小字副标『专家来源管理』。
					React.createElement("h3", { className: "eso-set-title" }, t("settings.title")),
					React.createElement("span", { className: "eso-set-subtitle" }, t("settings.subtitle")),
					React.createElement("span", { className: "eso-set-spacer" }),
					React.createElement(Primitives.Button, {
						variant: "outline", size: "sm", disabled: busy,
						onClick: function () {
							mutate(function () { return remote.getSources(); }, "");
						},
					}, t("settings.reload"))),
				React.createElement("p", { className: "eso-set-desc" }, t("settings.desc")),
				// 锚点导航：胶囊视觉归 kit Pill（onClick 提供即渲染为 button，ux-spec §1）。
				React.createElement("nav", { className: "eso-set-nav", "aria-label": t("nav.label") },
					navItems.map(function (item) {
						return React.createElement(Primitives.Pill, {
							key: item.id, "data-target": item.id,
							onClick: scrollToSection,
						}, item.label);
					})),
				// 全局反馈带：错误 alert（StateDot error）+ aria-live notice（ux-spec §2）。
				error === null ? null : React.createElement("div", { className: "eso-set-alert", role: "alert" },
					React.createElement(Primitives.StateDot, { state: "error", size: 8, "aria-hidden": "true" }),
					format(t("status.error"), {}) + "：" + error),
				React.createElement("p", { className: "eso-set-notice", "aria-live": "polite" }, notice),
				// 推荐配置区（首个分区，无 border-top）。
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-rec", "data-first": "", "aria-label": t("rec.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("rec.title")),
					React.createElement("p", { className: "eso-set-hint" }, t("rec.desc")),
					React.createElement("div", null,
						React.createElement(Primitives.Button, {
							variant: "primary", size: "sm", disabled: busy,
							onClick: function () { openRecommendedPreview(); },
						}, t("rec.apply")))),
				// 来源区：空态=一句空文案 + linkbtn 滚到添加区（ux-spec §6 空态三件套）。
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-sources", "aria-label": t("settings.subtitle") },
					React.createElement("ul", { className: "eso-set-list" },
						rows.length === 0 ? React.createElement("li", { className: "eso-set-hint" }, t("sources.empty"), " ",
							React.createElement(Primitives.Button, {
								variant: "ghost", size: "sm",
								onClick: function (event) {
									var node = document.getElementById("eso-set-sec-add");
									if (node == null) return;
									var reduced = typeof window !== "undefined" && window.matchMedia != null
										&& window.matchMedia("(prefers-reduced-motion: reduce)").matches;
									node.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
								},
							}, t("nav.add"))) : rows)),
				/**
				 * v2.2 自定义专家管理区（用户反馈：自定义专家管理 UI + 限额 + 复制预填）。
				 * 列表=快照 customExperts 摘要；表单编辑走 getCustom 取详情回填；
				 * 新建 slug 由 host 生成；quota n/200 满员禁用新建；customExpertsError 降级展示。
				 */
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-custom", "aria-label": t("custom.title") },
					React.createElement("h4", { className: "eso-set-section-title" },
						t("custom.title"),
						React.createElement("span", {
							className: "eso-set-quota",
							"data-full": customQuota >= CUSTOM_QUOTA_MAX ? "" : undefined,
						}, format(t("custom.quota"), { count: customQuota, max: CUSTOM_QUOTA_MAX }))),
					React.createElement("p", { className: "eso-set-hint" }, t("custom.desc")),
					customDegraded === null ? null : React.createElement("p", { className: "eso-set-dangertext", role: "alert" },
						format(t("status.error"), {}) + "：" + customDegraded),
					customForm === null ? React.createElement("div", { className: "eso-set-form-row" },
						React.createElement(Primitives.Button, {
							variant: "outline", size: "sm",
							disabled: busy || customQuota >= CUSTOM_QUOTA_MAX,
							title: customQuota >= CUSTOM_QUOTA_MAX ? format(t("custom.limitReached"), { max: CUSTOM_QUOTA_MAX }) : undefined,
							onClick: function () {
								setCustomForm({ slug: null, name: "", description: "", prompt: "", division: "", emoji: "", enabled: true, copyFrom: null });
							},
						}, t("custom.new")),
						React.createElement("span", { className: "eso-set-form-label" }, t("custom.copyPick")),
						React.createElement("select", {
							className: "eso-set-select", style: { maxWidth: "320px" },
							value: copyPick == null ? "" : JSON.stringify(copyPick),
							onChange: function (event) {
								if (event.target.value === "") { setCopyPick(null); return; }
								try { setCopyPick(JSON.parse(event.target.value)); } catch (_cause) { setCopyPick(null); }
							},
						},
							React.createElement("option", { value: "" }, "—"),
							(function () {
								var options = [];
								for (var item of sources) {
									if (item.custom === true) continue;
									var list = Array.isArray(item.files) ? item.files : [];
									for (var entry of list) {
										var label = sourceNameOf(item.id) + " / " + (entry.name != null && entry.name !== "" ? entry.name : entry.file);
										options.push({ value: JSON.stringify({ sourceId: item.id, file: entry.file }), label: label });
									}
								}
								return options.map(function (opt, index) {
									return React.createElement("option", { key: index, value: opt.value }, opt.label);
								});
							})()),
						React.createElement(Primitives.Button, {
							variant: "outline", size: "sm", disabled: busy || copyPick == null,
							onClick: function () {
								var source = sources.find(function (item) { return item.id === copyPick.sourceId; });
								var entry = source == null || Array.isArray(source.files) === false ? null
									: source.files.find(function (item) { return item.file === copyPick.file; });
								if (source == null || entry == null) { setCopyPick(null); return; }
								openCopyForm(source, entry);
							},
						}, t("custom.copy"))) : React.createElement("form", { className: "eso-set-formcard", onSubmit: function (event) { event.preventDefault(); runSubmitCustom(); } },
						customForm.slug != null && customForm.slug !== "" ? React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("span", { className: "eso-set-form-label" }, t("custom.form.slug")),
							React.createElement("span", { className: "eso-set-meta" }, customForm.slug)) : null,
						customForm.copyFrom != null ? React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("span", { className: "eso-set-meta" }, format(t("custom.copyFrom"), { origin: customForm.copyFrom })),
							customForm.loadingContent === true ? React.createElement("span", { className: "eso-set-meta" }, t("custom.copyLoading")) : null,
							customForm.contentFailed === true ? React.createElement("span", { className: "eso-set-dangertext" }, t("custom.copyFailed")) : null) : null,
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("label", { className: "eso-set-form-label" }, t("custom.form.name")),
							React.createElement(Primitives.Input, { className: "eso-set-input", type: "text", value: customForm.name, maxLength: 40, onChange: function (event) { setCustomForm(Object.assign({}, customForm, { name: event.target.value })); } })),
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("label", { className: "eso-set-form-label" }, t("custom.form.description")),
							React.createElement(Primitives.Input, { className: "eso-set-input", type: "text", value: customForm.description, maxLength: 160, onChange: function (event) { setCustomForm(Object.assign({}, customForm, { description: event.target.value })); } })),
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("label", { className: "eso-set-form-label" }, t("custom.form.prompt")),
							React.createElement("textarea", { className: "eso-set-textarea", value: customForm.prompt, maxLength: 20000, rows: 8, spellCheck: false, onChange: function (event) { setCustomForm(Object.assign({}, customForm, { prompt: event.target.value })); } }),
							// 字数行：接近 20000 上限（≥18000）转 warn 暖色（ux-spec §3.5）。
							React.createElement("span", {
								className: "eso-set-promptcount",
								"data-warn": customForm.prompt.length >= 18000 ? "" : undefined,
							}, format(t("custom.promptLength"), { count: customForm.prompt.length }))),
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("label", { className: "eso-set-form-label" }, t("custom.form.division")),
							React.createElement(Primitives.Input, { className: "eso-set-input", type: "text", value: customForm.division, maxLength: 64, placeholder: "my-division", onChange: function (event) { setCustomForm(Object.assign({}, customForm, { division: event.target.value })); } })),
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("label", { className: "eso-set-form-label" }, t("custom.form.emoji")),
							React.createElement(Primitives.Input, { className: "eso-set-input", type: "text", value: customForm.emoji, maxLength: 16, onChange: function (event) { setCustomForm(Object.assign({}, customForm, { emoji: event.target.value })); } })),
						React.createElement("div", { className: "eso-set-form-row" },
							React.createElement("span", { className: "eso-set-toggle" },
								React.createElement(Primitives.Switch, {
									checked: customForm.enabled === true,
									label: t("custom.form.enabled"),
									onChange: function (checked) { setCustomForm(Object.assign({}, customForm, { enabled: checked })); },
								}),
								React.createElement("span", { className: "eso-set-meta" }, t("custom.form.enabled")))),
						React.createElement("div", { className: "eso-set-modal-actions" },
							React.createElement(Primitives.Button, {
								variant: "ghost", size: "sm", disabled: busy,
								onClick: function () { setCustomForm(null); },
							}, t("custom.form.cancel")),
							React.createElement(Primitives.Button, { variant: "primary", size: "sm", type: "submit", disabled: busy }, t("custom.form.submit")))),
					customQuota >= CUSTOM_QUOTA_MAX && customForm === null ? React.createElement("p", { className: "eso-set-hint" }, format(t("custom.limitReached"), { max: CUSTOM_QUOTA_MAX })) : null,
					React.createElement("ul", { className: "eso-set-list" },
						customList.length === 0 ? React.createElement("li", { className: "eso-set-hint" }, t("custom.empty")) : customList.map(function (record) {
							var confirmingDelete = confirmDeleteSlug === record.slug;
							return React.createElement("li", { key: record.slug, className: "eso-set-row" },
								React.createElement("div", { className: "eso-set-row-main" },
									(record.emoji == null ? null : React.createElement("span", null, record.emoji)),
									React.createElement("span", { className: "eso-set-name" }, record.name),
									React.createElement(Primitives.Tag, { tone: "info" }, t("custom.badge")),
									record.division == null ? null : React.createElement(Primitives.Tag, { tone: "neutral" }, record.division),
									React.createElement("span", { className: "eso-set-meta" }, format(t("custom.promptLength"), { count: record.promptLength })),
									React.createElement("span", { className: "eso-set-path" }, record.slug)),
								React.createElement("div", { className: "eso-set-actions" },
									React.createElement("span", { className: "eso-set-toggle" },
										React.createElement(Primitives.Switch, {
											checked: record.enabled === true, disabled: busy,
											label: format(t("sources.toggle"), { name: record.name }),
											onChange: function () { runToggleCustom(record); },
										}),
										React.createElement("span", { className: "eso-set-meta" }, t("sources.enable"))),
									React.createElement(Primitives.Button, {
										variant: "outline", size: "sm", disabled: busy,
										onClick: function () { runEditCustom(record); },
									}, t("custom.edit")),
									confirmingDelete ? React.createElement("span", { className: "eso-set-meta" }, t("custom.deleteSoftHint")) : null,
									// 两步删除：armed 态以 primary 变体强调（kit 无 danger 变体，语义不变）。
									React.createElement(Primitives.Button, {
										variant: confirmingDelete ? "primary" : "outline", size: "sm",
										disabled: busy,
										"aria-label": format(t("sources.removeToggle"), { name: record.name }),
										onClick: function () {
											if (!confirmingDelete) { setConfirmDeleteSlug(record.slug); return; }
											runDeleteCustom(record);
										},
										onBlur: function () { if (confirmDeleteSlug === record.slug) setConfirmDeleteSlug(null); },
									}, confirmingDelete ? t("custom.deleteConfirm") : t("custom.delete"))));
						}))),
				/**
				 * T4 去重组展示（反馈②智能去重的 UI 面）：仅渲染快照 dedupGroups
				 * （启用来源中 >1 成员的组）。组内成员列来源标签，代表高亮『当前代表』，
				 * 非代表 shadowed 语义灰阶（[data-shadowed]，废除 opacity 弱化）；
				 * 每组提供『设为代表』（setDedupChoice）与『恢复默认』（clearDedupChoice）；
				 * rule 透出（中英对照/同名/混合）；conflicts 子区并入本区，整区空则隐藏。
				 */
				hasDedup ? (function () {
					return React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-dedup", "aria-label": t("dedup.title") },
						React.createElement("h4", { className: "eso-set-section-title" }, t("dedup.title")),
						React.createElement("p", { className: "eso-set-hint" }, t("dedup.desc")),
						conflicts.length === 0 ? null : React.createElement("div", { className: "eso-set-conflicts" },
							React.createElement("p", { className: "eso-set-conflictstitle" }, t("conflicts.title")),
							React.createElement("p", { className: "eso-set-fineprint" }, t("conflicts.desc")),
							React.createElement("ul", null, conflicts),
							React.createElement("p", { className: "eso-set-fineprint" }, t("conflicts.classes"))),
						dedupGroups.map(function (group) {
							var rep = group.representative;
							return React.createElement("div", { className: "eso-set-dedup", key: group.key },
								React.createElement("div", { className: "eso-set-dedup-head" },
									React.createElement(Primitives.Tag, { tone: "neutral" }, dedupRuleLabel(group.rule)),
									React.createElement("span", { className: "eso-set-spacer" }),
									React.createElement(Primitives.Button, {
										variant: "ghost", size: "sm", disabled: busy,
										onClick: function () {
											mutate(function () {
												return remote.clearDedupChoice(group.key, snapshot.revision);
											}, t("dedup.cleared"));
										},
									}, t("dedup.clearChoice"))),
								group.members.map(function (member) {
									var isRep = rep != null && member.sourceId === rep.sourceId && member.file === rep.file;
									return React.createElement("div", {
										className: "eso-set-member", "data-shadowed": isRep ? undefined : "",
										key: member.sourceId + "\u0000" + member.file,
									},
										React.createElement("span", { className: "eso-set-member-name" }, member.name != null && member.name !== "" ? member.name : member.file),
										React.createElement(Primitives.Tag, { tone: "neutral" }, sourceNameOf(member.sourceId)),
										member.title == null || member.title === "" || member.title === member.name ? null
											: React.createElement("span", { className: "eso-set-meta" }, member.title),
										React.createElement("span", { className: "eso-set-path" }, member.file),
										isRep ? React.createElement(Primitives.Tag, { tone: "info" }, t("dedup.representative"))
											: React.createElement(Primitives.Tag, { tone: "neutral" }, t("dedup.shadowed")),
										isRep ? null : React.createElement(Primitives.Button, {
											variant: "ghost", size: "sm", disabled: busy,
											"aria-label": format(t("dedup.setChoice"), { name: member.name != null && member.name !== "" ? member.name : member.file }),
											onClick: function () {
												mutate(function () {
													return remote.setDedupChoice(group.key, member.sourceId, snapshot.revision);
												}, t("dedup.done"));
											},
										}, t("dedup.setChoice")));
								}));
						}));
				})() : null,
				// —— T10 专家档案与分组分区：档案条目（model/effort 编辑，tools/skills/mcp 只读）+
				// 生效来源徽标 + 领域分组（成员归组视图带来源标注）+ 兜底模型 + 整文档保存。
				// 旧 host 无 profiles API（profilesView 仍为 null）时 fail-open 整区隐藏。
				profilesView === null && profilesError === null
					? React.createElement("p", { className: "eso-set-hint" }, t("profiles.loading"))
					: null,
				...(profilesView === null ? [] : [
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-profiles", "aria-label": t("profiles.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("profiles.title")),
					React.createElement("p", { className: "eso-set-hint" }, t("profiles.desc"), " ", t("profiles.chain.hint"))),
				React.createElement("section", { className: "eso-set-section", "aria-label": t("profiles.experts.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("profiles.experts.title")),
					Object.keys(plainObjectOf(profilesDoc != null ? profilesDoc.experts : {})).length === 0
						? React.createElement("p", { className: "eso-set-hint" }, t("profiles.experts.empty"))
						: null,
					React.createElement("ul", { className: "eso-set-list" },
						Object.keys(plainObjectOf(profilesDoc != null ? profilesDoc.experts : {})).map(function (expertName) {
							var entry = profilesDoc.experts[expertName];
							var entryMap = entry != null && typeof entry === "object" ? entry : {};
							var badge = profileBadgeSpec(expertName);
							var expanded = expandedSources.has("eso-prof-expert:" + expertName);
							return React.createElement("li", { className: "eso-set-row", key: expertName },
								React.createElement("div", { className: "eso-set-row-main" },
									React.createElement("span", { className: "eso-set-name" }, expertName),
									React.createElement(Primitives.Tag, { tone: "info" }, t("profiles.source.custom")),
									React.createElement(Primitives.Tag, { tone: "neutral" }, badge.label),
									badge.model == null ? null : React.createElement("span", { className: "eso-set-meta" }, badge.model)),
								// tools/skills/mcp 只读披露归 kit DisclosureRow（受控 open，复用 expandedSources 键位）。
								React.createElement(Primitives.DisclosureRow, {
									icon: null,
									title: t("profiles.expert.toolsLabel"),
									open: expanded,
									expandable: true,
									onToggle: function () { toggleExpandedSource("eso-prof-expert:" + expertName); },
									children: React.createElement("div", { className: "eso-set-files" },
										React.createElement("span", { className: "eso-set-file-row" },
											React.createElement("span", { className: "eso-set-meta" }, t("profiles.expert.toolsLabel")),
											React.createElement("span", { className: "eso-set-meta" }, profileEntryText(entry))),
										React.createElement("span", { className: "eso-set-file-row" },
											React.createElement("span", { className: "eso-set-meta" }, t("profiles.expert.skillsLabel")),
											React.createElement("span", { className: "eso-set-meta" }, Array.isArray(entryMap.skills) && entryMap.skills.length > 0 ? entryMap.skills.join("、") : t("profiles.expert.none"))),
										React.createElement("span", { className: "eso-set-file-row" },
											React.createElement("span", { className: "eso-set-meta" }, t("profiles.expert.mcpLabel")),
											React.createElement("span", { className: "eso-set-meta" }, Array.isArray(entryMap.mcp) && entryMap.mcp.length > 0 ? entryMap.mcp.join("、") : t("profiles.expert.none")))),
								}),
								React.createElement("div", { className: "eso-set-actions" },
									React.createElement("label", { className: "eso-set-form-row" },
										React.createElement("span", { className: "eso-set-form-label" }, t("profiles.expert.modelLabel")),
										React.createElement(Primitives.Input, {
											className: "eso-set-input", type: "text", value: typeof entryMap.model === "string" ? entryMap.model : "",
											onChange: function (event) { setExpertField(expertName, "model", event.target.value); },
										})),
									React.createElement("label", { className: "eso-set-form-row" },
										React.createElement("span", { className: "eso-set-form-label" }, t("profiles.expert.effortLabel")),
										React.createElement(Primitives.Input, {
											className: "eso-set-input", type: "text", value: typeof entryMap.effort === "string" ? entryMap.effort : "",
											onChange: function (event) { setExpertField(expertName, "effort", event.target.value); },
										})),
									React.createElement(Primitives.Button, {
										variant: confirmDeleteExpert === expertName ? "primary" : "outline", size: "sm", disabled: busy,
										"aria-label": format(t("profiles.expert.deleteAria"), { name: expertName }),
										onBlur: confirmDeleteExpert === expertName ? function () { setConfirmDeleteExpert(null); } : undefined,
										onClick: function () { runDeleteExpert(expertName); },
									}, confirmDeleteExpert === expertName ? t("profiles.expert.deleteConfirm") : t("profiles.expert.delete"))));
						})),
					expertDraft === null
						? React.createElement("p", null,
							React.createElement(Primitives.Button, {
								variant: "ghost", size: "sm", disabled: busy,
								onClick: function () { setExpertDraft({ name: "", model: "", effort: "" }); },
							}, t("profiles.experts.add")))
						: React.createElement("div", { className: "eso-set-formcard" },
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.experts.namePlaceholder")),
								React.createElement(Primitives.Input, {
									className: "eso-set-input", type: "text", value: expertDraft.name,
									placeholder: t("profiles.experts.namePlaceholder"),
									onChange: function (event) { setExpertDraft(Object.assign({}, expertDraft, { name: event.target.value })); },
								})),
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.expert.modelLabel")),
								React.createElement(Primitives.Input, {
									className: "eso-set-input", type: "text", value: expertDraft.model,
									onChange: function (event) { setExpertDraft(Object.assign({}, expertDraft, { model: event.target.value })); },
								})),
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.expert.effortLabel")),
								React.createElement(Primitives.Input, {
									className: "eso-set-input", type: "text", value: expertDraft.effort,
									onChange: function (event) { setExpertDraft(Object.assign({}, expertDraft, { effort: event.target.value })); },
								})),
							React.createElement("div", { className: "eso-set-modal-actions" },
								React.createElement(Primitives.Button, {
									variant: "ghost", size: "sm", disabled: busy,
									onClick: function () { setExpertDraft(null); },
								}, t("custom.form.cancel")),
								React.createElement(Primitives.Button, {
									variant: "primary", size: "sm", disabled: busy,
									onClick: function () { runAddExpertDraft(); },
								}, t("profiles.experts.add"))))),
				React.createElement("section", { className: "eso-set-section", "aria-label": t("profiles.groups.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("profiles.groups.title")),
					Object.keys(plainObjectOf(profilesDoc != null ? profilesDoc.groups : {})).length === 0
						? React.createElement("p", { className: "eso-set-hint" }, t("profiles.groups.empty"))
						: null,
					React.createElement("ul", { className: "eso-set-list" },
						Object.keys(plainObjectOf(profilesDoc != null ? profilesDoc.groups : {})).map(function (groupName, groupIndex) {
							var group = profilesDoc.groups[groupName];
							var groupMap = group != null && typeof group === "object" ? group : {};
							var members = Array.isArray(groupMap.members) ? groupMap.members : [];
							var isExpanded = expandedGroups.has(groupName);
							var sourceLabels = expertSourceLabels(snapshot.sources, customList);
							return React.createElement("li", { className: "eso-set-row", key: groupName },
								React.createElement("div", { className: "eso-set-row-main" },
									React.createElement("span", { className: "eso-set-name" }, groupName),
									typeof groupMap.model === "string" && groupMap.model !== ""
										? React.createElement("span", { className: "eso-set-meta" }, groupMap.model) : null,
									React.createElement("span", { className: "eso-set-meta" }, format(t("profiles.group.memberCount"), { count: String(members.length) }))),
								// 成员归组披露归 kit DisclosureRow（受控 open，expandedGroups 键位不变）。
								React.createElement(Primitives.DisclosureRow, {
								icon: null,
								title: t("profiles.group.membersLabel"),
								open: isExpanded,
								expandable: true,
								onToggle: function () { toggleExpandedGroup(groupName); },
								children: React.createElement("ul", { className: "eso-set-files", "aria-label": format(t("profiles.group.expand"), { name: groupName }) },
									members.length === 0 ? React.createElement("li", { className: "eso-set-file-row" },
										React.createElement("span", { className: "eso-set-meta" }, t("profiles.group.membersEmpty"))) : null,
									members.map(function (memberName, memberIndex) {
										var labels = sourceLabels[normalizeMemberKey(memberName)] != null
											? sourceLabels[normalizeMemberKey(memberName)] : [];
										return React.createElement("li", { className: "eso-set-file-row", key: memberName + "\u0000" + memberIndex },
											React.createElement("span", { className: "eso-set-member-name" }, memberName),
											labels.map(function (label, labelIndex) {
												return React.createElement(Primitives.Tag, { tone: "neutral", key: labelIndex },
													label.kind === "custom" ? t("profiles.source.custom") : label.label);
											}));
									})),
							}),
								React.createElement("div", { className: "eso-set-actions" },
									React.createElement("label", { className: "eso-set-form-row" },
										React.createElement("span", { className: "eso-set-form-label" }, t("profiles.group.modelLabel")),
										React.createElement(Primitives.Input, {
											className: "eso-set-input", type: "text", value: typeof groupMap.model === "string" ? groupMap.model : "",
											onChange: function (event) { setGroupField(groupName, "model", event.target.value); },
										})),
									React.createElement(Primitives.Button, {
										variant: confirmDeleteGroup === groupName ? "primary" : "outline", size: "sm", disabled: busy,
										"aria-label": format(t("profiles.group.deleteAria"), { name: groupName }),
										onBlur: confirmDeleteGroup === groupName ? function () { setConfirmDeleteGroup(null); } : undefined,
										onClick: function () { runDeleteGroup(groupName); },
									}, confirmDeleteGroup === groupName ? t("profiles.group.deleteConfirm") : t("profiles.group.delete"))));
						})),
					groupDraft === null
						? React.createElement("p", null,
							React.createElement(Primitives.Button, {
								variant: "ghost", size: "sm", disabled: busy,
								onClick: function () { setGroupDraft({ name: "", model: "", membersText: "", division: "" }); },
							}, t("profiles.groups.add")))
						: React.createElement("div", { className: "eso-set-formcard" },
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.group.nameLabel")),
								React.createElement(Primitives.Input, {
									className: "eso-set-input", type: "text", value: groupDraft.name,
									placeholder: t("profiles.group.namePlaceholder"),
									onChange: function (event) { setGroupDraft(Object.assign({}, groupDraft, { name: event.target.value })); },
								})),
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.group.modelLabel")),
								React.createElement(Primitives.Input, {
									className: "eso-set-input", type: "text", value: groupDraft.model,
									onChange: function (event) { setGroupDraft(Object.assign({}, groupDraft, { model: event.target.value })); },
								})),
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.group.membersLabel")),
								React.createElement("textarea", {
									className: "eso-set-textarea", value: groupDraft.membersText,
									placeholder: t("profiles.group.membersPlaceholder"),
									onChange: function (event) { setGroupDraft(Object.assign({}, groupDraft, { membersText: event.target.value })); },
								})),
							React.createElement("label", { className: "eso-set-form-row" },
								React.createElement("span", { className: "eso-set-form-label" }, t("profiles.group.divisionPick")),
								React.createElement("select", {
									className: "eso-set-select", value: groupDraft.division,
									onChange: function (event) {
										var division = event.target.value;
										var suggested = suggestGroupMembers(customList, division);
										var existing = groupDraft.membersText.split("\n").map(function (line) { return line.trim(); }).filter(function (line) { return line !== ""; });
										var merged = existing.slice();
										for (var suggestedName of suggested) {
											if (merged.indexOf(suggestedName) < 0) merged.push(suggestedName);
										}
										setGroupDraft(Object.assign({}, groupDraft, { division: division, membersText: merged.join("\n") }));
									},
								},
									React.createElement("option", { value: "" }, t("profiles.expert.none")),
									customDivisions.map(function (division) {
										return React.createElement("option", { value: division, key: division }, division);
									}))),
							React.createElement("div", { className: "eso-set-modal-actions" },
								React.createElement(Primitives.Button, {
									variant: "ghost", size: "sm", disabled: busy,
									onClick: function () { setGroupDraft(null); },
								}, t("custom.form.cancel")),
								React.createElement(Primitives.Button, {
									variant: "primary", size: "sm", disabled: busy,
									onClick: function () { runAddGroupDraft(); },
								}, t("profiles.groups.add"))))),
				React.createElement("section", { className: "eso-set-section", "aria-label": t("profiles.defaults.modelLabel") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("profiles.defaults.modelLabel")),
					React.createElement("label", { className: "eso-set-form-row" },
						React.createElement("span", { className: "eso-set-form-label" }, t("profiles.expert.modelLabel")),
						React.createElement(Primitives.Input, {
							className: "eso-set-input", type: "text",
							value: typeof (profilesDoc != null && profilesDoc.defaults != null ? profilesDoc.defaults.model : undefined) === "string" ? profilesDoc.defaults.model : "",
							onChange: function (event) { setDefaultsModel(event.target.value); },
						}))),
				React.createElement("section", { className: "eso-set-section", "aria-label": t("profiles.title") },
					React.createElement("p", { className: "eso-set-dirty", "data-dirty": profilesDirty ? "" : undefined, hidden: !profilesDirty }, t("profiles.dirty")),
					React.createElement("div", { className: "eso-set-modal-actions" },
						React.createElement(Primitives.Button, {
							// 脏态强调：dirty → primary 实心，否则 outline（data-dirty 语义映射）。
							variant: profilesDirty ? "primary" : "outline", size: "sm",
							disabled: busy || !profilesDirty,
							onClick: function () { runSaveProfiles(); },
						}, t("profiles.save")))),
				]),
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-mirrors", "aria-label": t("mirrors.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("mirrors.title")),
					React.createElement("p", { className: "eso-set-hint" }, t("mirrors.desc"), " ",
						format(t("mirrors.default"), { list: DEFAULT_MIRROR_PREFIXES.join(" → ") })),
					React.createElement("textarea", {
						className: "eso-set-textarea", value: mirrorText === null ? "" : mirrorText,
						onChange: function (event) { setMirrorText(event.target.value); },
						spellCheck: false,
					}),
					// 脏态：偏离快照即强调保存按钮 + 未保存提示（保存后自动消失）。
					mirrorDirty ? React.createElement("p", { className: "eso-set-dirty" }, t("mirrors.dirty")) : null,
					React.createElement("div", null,
						React.createElement(Primitives.Button, {
							// 脏态强调：dirty → primary 实心，否则 outline（data-dirty 语义映射）。
							variant: mirrorDirty ? "primary" : "outline", size: "sm", disabled: busy,
							onClick: function () {
								var list = parseMirrorPrefixes(mirrorText === null ? "" : mirrorText);
								if (!mirrorPrefixesValid(list)) {
									setError(t("mirrors.invalid"));
									return;
								}
								mutate(function () {
									return remote.setMirrorPrefixes(list, snapshot.revision);
								}, t("mirrors.saved"));
							},
						}, t("mirrors.save")))),
				React.createElement("section", { className: "eso-set-section", id: "eso-set-sec-add", "aria-label": t("add.title") },
					React.createElement("h4", { className: "eso-set-section-title" }, t("add.title")),
					React.createElement("div", { className: "eso-set-add" },
						React.createElement(Primitives.Input, {
							className: "eso-set-input", type: "text", value: addUrl, placeholder: t("add.placeholder"),
							onChange: function (event) { setAddUrl(event.target.value); },
							onKeyDown: function (event) {
								if (event.key !== "Enter") return;
								var value = addUrl.trim();
								if (!looksLikeSourceUrl(value)) { setError(t("add.invalid")); return; }
								mutate(function () {
									return remote.addSource({ url: value, name: "" }, snapshot.revision);
								}, t("add.success"));
								setAddUrl("");
							},
						}),
						React.createElement(Primitives.Button, {
							variant: "primary", size: "sm", disabled: busy,
							onClick: function () {
								var value = addUrl.trim();
								if (!looksLikeSourceUrl(value)) { setError(t("add.invalid")); return; }
								mutate(function () {
									return remote.addSource({ url: value, name: "" }, snapshot.revision);
								}, t("add.success"));
								setAddUrl("");
							},
						}, t("add.submit")))),
				ackDialog,
				scanDialog,
				recDialog);
		}
		//#endregion

		//#region 入口
		/** 宿主客户端服务依赖：slots（面板注册）、locale（双语词条）、remote（Typert 通道）。 */
		var inject = ["slots", "locale", "remote"];

		/**
		 * 客户端入口：注入样式与词条、挂载 Typert Remote、注册设置面板。
		 * @returns {() => void} 卸载函数（对照先例：只回收 Remote 挂载；
		 *          样式/词条/slot 注册由宿主 ctx.effect 与 slot 生命周期回收）。
		 */
		async function apply(ctx) {
			ctx.effect(function () {
				var tag = document.createElement("style");
				tag.dataset.plugin = PLUGIN_ID;
				tag.textContent = CSS;
				document.head.appendChild(tag);
				return function () { tag.remove(); };
			}, "expert-sources: style");

			ctx.effect(function () { return ctx.locale.register(NS, { zh: zh, en: en }); }, "expert-sources: dictionaries");
			var t = ctx.locale.bind(NS);

			// namespace 是独立 Cordis 服务：必须挂载后 ctx.get() 获取，
			// 直接读 ctx.remote.expertSources 会要求预先注入并死锁（先例同款注释）。
			var disposeRemote = await ctx.remote.$mount(TYPERT_REMOTE);
			// DSH 0.4 起关联服务名分隔符由 "." 改为 ":"（旧点号仅过渡期归一化）；
			// 先试新写法，旧宿主（<0.4）回退点号，保持 engines.dsh 全区间兼容。
			var remote = ctx.get("remote:" + REMOTE_NS);
			if (remote === undefined) remote = ctx.get("remote." + REMOTE_NS);
			if (remote === undefined) throw new Error("expert-sources Remote 挂载后不可用");

			if (KIT_DEGRADED) {
				// kit 降级（哨兵失败）：注册纯文本错误占位（plain div，零 Primitives 消费）
				// ——面板悄悄消失不如占位可诊断（对照 :88 区注释的设计裁定）。summary 视图
				// 返回纯字符串（复用本插槽 summary 先例），detail 视图返回占位 div。
				ctx.slots.inject("plugins.bundle.config", function () { return ctx.slots.register(
					{ name: "plugins.bundle.config", key: "dsh-expert-orchestrator", locale: NS },
					function (props) {
						if (props && props.view === "summary") return t("set.kitDegraded");
						return React.createElement("div", { style: { padding: "16px", fontSize: "13px", lineHeight: 1.6, whiteSpace: "pre-wrap" } },
							"[dsh-expert-orchestrator] " + KIT_DEGRADED_REASON + "\n" + t("set.kitDegraded"));
					},
				); });
			} else {
				ctx.slots.inject("plugins.bundle.config", function () { return ctx.slots.register(
					{ name: "plugins.bundle.config", key: "dsh-expert-orchestrator", locale: NS },
					function (props) { if (props && props.view === "summary") return t("settings.desc"); return React.createElement(ExpertSourcesSettings, Object.assign({}, props, { remote: remote })); },
				); });
			}

			return function () { void disposeRemote(); };
		}
		//#endregion

		exports.inject = inject;
		exports.apply = apply;
		exports.TYPERT_REMOTE = TYPERT_REMOTE;
		exports.EXPERT_SOURCES_DESCRIPTORS = EXPERT_SOURCES_DESCRIPTORS;

		return module.exports;
	}
});
