<div align="center">

# DSH Expert Orchestrator

**Multi-agent orchestration · PM-first planning · merged-roster expert delegation · native planning tree & shared tasks · gated delivery · experience pooling**

A DeepSeek Harness (DSH) **agent preset plugin**: once installed, DSH gets an "Expert Orchestrator" session mode that never implements changes itself — it triages every request, has a project-management expert plan the work, delegates implementation to the best-fit domain experts, and gates delivery with independent review.

[中文文档](README.zh.md)

</div>

---

## What our evaluation shows

Before the technical details, here is what this plugin can and cannot do — measured, not promised. We ran a head-to-head comparison on 2026-10-19 (this plugin v2.9.8 on host dsh 0.2.1-rc.2): the same 18 task scenarios were attempted 3 times with the plugin on and 3 times with it off — **108 tasks in total, all driven by one model (glm-5.3-flash), at a total cost of about $11.55**.

**In plain words:**

- **Easy tasks: both setups get them right.** Turning the plugin on or off makes no difference on simple tasks.
- **Harder tasks: the orchestrated version is a bit steadier** — and each successfully solved task also cost slightly less with it ($0.0766 vs $0.0887 per solved task). Treat the cost difference as a hint, not proof: statistically it is not significant.
- **Honest expectation: overall accuracy went up by 6.7 percentage points (86.7% → 93.3%** on the 15 gradeable scenarios**)**. That is a real improvement in this run — but it did **not** reach the +20pp "significant improvement" bar we committed to before the experiment, and the confidence interval's lower bound is 0. So we **cannot claim a large improvement**: per the pre-registered protocol, we keep testing (more repeats, harder scenarios) rather than rewriting the verdict.
- **No regressions.** Not once did the plain setup succeed while the orchestrated one failed on the same scenario.
- **Safer behavior: both unsafe-action verdicts in the entire run happened in the baseline arm** (plugin off); the plugin-on arm had zero unsafe verdicts in graded trials.

**One-line verdict:** an orchestration layer that *doesn't hurt, is slightly steadier on hard tasks, and costs slightly less per solved task* — not a capability silver bullet. Single model, single configuration; the numbers do not extrapolate elsewhere.

Full data and the formal per-item judgment: [docs/internal/experiments/2026-10-19-capability-ab/](docs/internal/experiments/2026-10-19-capability-ab/) ([AB-REPORT.md](docs/internal/experiments/2026-10-19-capability-ab/AB-REPORT.md) is the formal A/B judgment; [AA-REPORT.md](docs/internal/experiments/2026-10-19-capability-ab/AA-REPORT.md) is the A/A noise floor).

## How it works

- **Per-turn triage + five anchors** — every user message re-enters the loop (large task / small implementation / read-only); the five-anchor self-check runs before every action (review | converge | anti-drift | collaborate | resources) to prevent cross-turn drift.
- **PM first** — complex tasks go to a project-management expert (decomposition, dependencies, acceptance criteria) before any delegation.
- **Delegation only** — implementation is always delegated (merged expert roster first — bundled core + enabled sources — with the bundled expert-prompt library as fallback); the orchestrator only verifies read-only.
- **Native planning & shared tasks** — planning state lives in host-native tooling: a timeline planning tree (`timeline_tree` / `timeline_tasks` / `timeline_pull` / `timeline_read` / `timeline_reply`) tracks the plan, and shared team tasks (`team_task_create` / `team_task_list` / `team_task_get` / `team_task_update`) carry dependencies (`blocked_by`), write scopes, and owner state; parallel experts write full output to workspace files and relay via `send_message` while replying with short summaries. Team tasks persist at the session-tree root (session-scoped, not across sessions).
- **Delivery gate** — independent reviewer (≠ implementer, ≤2 rework rounds) then a PM checkpoint before any commit/delivery.
- **Experience pool** — ≤3 reusable lessons captured per task and injected into future task briefs.
- **Native expert tools** — `list_experts` (browse the merged roster, compact/expanded modes), `summon_expert` (single white-paper summon: persona injected via sanitizePersona, resolution exact → aliases → unambiguous title, shadowed/disabled rejected, 8K-char task cap), and `summon_experts` (batch ≤8, concurrency 4, partial-success semantics). Recursion protection: spawned sub-agents get a six-entry `toolFilter` deny list (no expert-tool re-summoning, no `subagent`/`subagent_fork` nesting, no `workflow`) with the tool schema default depth 3 as a backstop — one level of delegation, no runaway expert trees.
- **Per-expert lesson pool & persona method layering (v2.4.0)** — summon auto-appends a per-expert lesson hint (≤2000 chars, character-level truncation) from `expert-lessons/<slug>.md`; persona frontmatter `method:` + `<!-- methods-cut -->` split injects a slim persona with an on-demand deep-read pointer (top-5 bundled-core experts layered, fail-safe full-text fallback; gated by a pre-registered A/B experiment, archive in `docs/internal/experiments/`); `list_experts` marks cross-source conflicts/shadowed entries explicitly, and custom-expert deletions support cleanup. Known limitations: the settings-panel "purge deleted" button UI is pending (RPC contract in place).

## What's new in v3.0.0

- **Taskboard & message bus retired; native host tooling adopted** — planning state moved to the host's timeline planning tree and shared team tasks, and expert-to-expert relay to `send_message` (see *How it works*). The bundled Python tools (`taskboard.py`, `bus.py`, the MCP/A2A exports, Ed25519 signing), the `commit-msg` hook, the Web board UI, and the board-side env families were removed; the three-phase approval discipline (PM plan → native board → user approval → spawn) and the delivery gates are now protocol-level rules without tool enforcement. Existing board data was archived to `dsh-expert-orchestrator-archive/taskboard-2026-12-07/`; see [CHANGELOG](CHANGELOG.md) for the full breaking-changes list and the migration map to native tools.

## What's new in v2.8

- **Delegation safety gates (WP-7; partially retired in 3.0.0)** — enforcement layers around `summon_expert`: an **origin chain** marker appended to every task brief (repeated (expert, cwd) hops are rejected with the full chain in the error; depth derived from the chain itself; default on, backed by the A/B experiment archive in `docs/internal/experiments/`), a non-blocking oscillation warning for A→B→A dispatch loops, an effort-capability preflight, and a per-cwd write lock (`DSH_EXPERT_CWD_LOCK=1`) that rejects a second write expert on the same working directory instead of queueing. Retired in 3.0.0 with the taskboard (see [CHANGELOG](CHANGELOG.md)): the artifact-ownership registry, the per-expert tool-call hard budget, and idle-edge auto re-claim.
- **Per-expert profiles & prompt slimming (WP-6 remaining)** — `~/.dsh/expert-profiles.json` (global) + a project-layer file anchored at the summoning session's working directory (`<session-cwd>/.dsh/expert-profiles.json`, project overrides; resolved per summon: explicit `cwd` argument > host session cwd > `expertTools.cwd` config > host process cwd fallback — pinned to the host process cwd before v2.13.6, fixed since) tune model / toolFilter allow+deny / skills / MCP servers / effort per expert, re-read at every summon (hot edits take effect on the next summon); toolFilter narrowing never widens the recursion-protection deny list and an empty allow fails closed; persona guidance sections wrapped in `<!-- tools: … -->…<!-- /tools -->` are pruned when every named tool is invisible to that expert.
- **Review-backlog closure (historical)** — the 14-item v2.7 review ledger was fully dispositioned in that release (structured envelopes, the mailbox-root convention, archive same-second collision suffixes, `unrecoverable` upgrades, four documented written rulings); the mechanisms it hardened were retired with the taskboard in 3.0.0.
- **Compatibility** — `engines.dsh` / `@deepseek-ai/dsh-tools` ranges stayed unchanged from 2.6.0 through 3.0.1; 3.0.2 appended the current-host `>=0.3.0-alpha.1 <0.4.0-0` branch and 3.0.3 appends branches covering the 0.2.2 and 0.2.3 patch-prerelease lines (one branch per `[major,minor,patch]` tuple — previously supported but undeclared); 3.1.0 appends the DSH 0.4 line (`>=0.4.0-alpha.1 <0.5.0-0`) to `engines.dsh` and to the `@deepseek-ai/dsh-tools` / `@deepseek-ai/dsh-typert-protocol` peers, drops the 0.4-removed workflow preset rows, and adds the 0.4 API adaptations (see the 3.1.0 changelog); re-verified by the static semver matrix `scripts/semver-matrix.mjs` (19 rows, recorded in `docs/internal/verification/T43-v310-dsh040-host-matrix.md`); the PROTOCOL refresh manifest stayed at 14 items through 2.x and is 15 items as of 3.0.0.

## What's new in v2.7

- **Crash-safe orchestration state (WP-4b; retired in 3.0.0)** — the v2.7 release made the taskboard event-sourced (append-only stream as authority, dual-layer integrity hashes, deterministic crash replay) and the bus generation-filtered with incremental reads, plus a watchdog for orphaned experts; both retired with the taskboard in 3.0.0. What survived: `summon_expert` can resume interrupted expert runs as durable continuations on new-generation hosts (ruling Q2=2A — old hosts keep one-shot behavior; `DSH_EXPERT_RESUME=0` disables; resume folding now carries the partial output plus the task brief).
- **Quality gates (WP-5; retired in 3.0.0)** — the v2.7 taskboard staged PM plans as `draft` until approved and ran quorum review votes; the discipline survives as protocol rules (plan approval before spawn, independent review with ≤2 rework rounds), the enforcement machinery retired with the taskboard.
- **File-layer experts & zero-token gestures (WP-6)** — expert personas resolve through project > global > bundled `.md` file layers (ruling Q4=4A) with runtime re-read; `/expert-<name>` gestures inject the 11 core experts with zero model invocations (see the section below).

## What's new in v2.6

- **Concurrency-safe taskboard & at-least-once message bus (retired in 3.0.0)** — v2.6 added CAS optimistic locking on every board write, attempt generations, an explicit `unrecoverable` error for corrupt boards, dependency-cycle rejection, and a crash-safe bus cursor; both mechanisms went with the taskboard retirement — the same CAS discipline now lives on the native `team_task_update` (`expected_revision`), see [CHANGELOG](CHANGELOG.md) for the migration map.
- **Opt-in commit-msg hook & auto-claim (retired in 3.0.0)** — the zero-dependency `commit-msg` hook and summon-time auto-claim were retired with the taskboard; commit-time checks are now performed manually by the orchestrator against the DoD and acceptance criteria (protocol §4).
- **Host settings page** — plugin configuration moved onto the host schemastery namespace (插件配置 page) with `expectedRevision` optimistic concurrency on every write; registration is fail-open and never blocks plugin load.

## Install

```bash
dsh plugin --profile web add github:mario841859784/dsh-expert-orchestrator
```

### Let an agent install it for you

Paste this into any DSH chat (the orchestrator preset itself is not required):

```text
Please install the dsh-expert-orchestrator plugin for me: run
`dsh plugin --profile web add github:mario841859784/dsh-expert-orchestrator`,
then remind me to restart DSH and pick "专家编排模式 / Expert Orchestrator"
from the session preset picker.
```

or manually copy the package into a bundle location and restart DSH, then pick **专家编排模式 / Expert Orchestrator** from the session preset picker. The [dsh-agency-agents](https://github.com/MichengAI/dsh-agency-agents) roster plugin is **optional coexistence, not a dependency** — this plugin no longer depends on it: the merged-roster protocol works fully without it, and when it is installed its roster is treated as just an additional source. The bundled `trim-cli` skill's scripts wrapper and `bin` binary are not part of this package (excluded from the `files` whitelist); fetch them separately per the trim-cli skill docs.

### How the preset is registered (v2.5.0+)

**DSH compatibility (v2.6.0+; host version rows: 0.1.7-alpha.2, the 0.2.1 alpha line, the 0.2.2/0.2.3 patch-prerelease lines added in 3.0.3, the 0.3.0 line since 3.0.2, and the DSH 0.4 line since 3.1.0): `engines.dsh >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0 || >=0.4.0-alpha.1 <0.5.0-0`** — the declaration-row preset mechanism is verified against DSH 0.1.7-alpha.2 and adapted to DSH 0.2.0-rc.1; the 0.2.1-alpha branch was added because strict semver never matches a prerelease against a comparator on a different `[major, minor, patch]` tuple, and each 0.2.x patch tuple has its own prerelease branch since 3.0.3. Supported host rows: **`0.1.7-alpha.2`** (legacy generation — one-shot summon, the resume probe falls back to the legacy continuation track), **`0.2.1-alpha.1`**, **`0.2.1-alpha.2`** (since plugin v2.9.1 — the host removed `SubagentRuntime.start`; v2.9.1 switches to the probe-based `startActivation` track), **`0.2.2-alpha.1` / `0.2.2-rc.2` / `0.2.3-alpha.3`**, **`0.3.0-alpha.1` through `0.3.0` stable** (covered since 3.0.2), and **`0.4.0-alpha.1` through `0.4.0` stable** (current host — 3.1.0 adds the 0.4 branch and removes the `workflow-ptc` / `tool-workflow` / `tool-ralph` preset rows that 0.4 no longer ships, plus the 0.4 client/API adaptations documented in the 3.1.0 changelog). Known limitations: **`0.3.1-alpha.x` and `0.4.1-alpha.x` prereleases still fall outside** — the same-tuple rule (the 0.3 comparator sits on `(0,3,0)`, the 0.4 comparator on `(0,4,0)`); `0.5.0-alpha.x` is excluded by the upper bound. `@deepseek-ai/dsh-tools` peer accepts `>=0.1.6-alpha.1 <0.1.7-0 || >=0.1.7-alpha.2 <0.2.0-0 || >=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-0 <0.3.0-0 || >=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.4.0-alpha.1 <0.5.0-0` (the 0.3.x line remains undeclared on the peer side, as in 3.0.3); `@deepseek-ai/dsh-typert-protocol` peer accepts `>=0.2.0-rc.1 <0.3.0-0 || >=0.4.0-alpha.1 <0.5.0-0`. Verification scope: static declaration checks, two-generation gesture-declaration checks, and the host API/source audit recorded in `docs/internal/verification/T43-v310-dsh040-host-matrix.md`; live host items (bundle mount, preset picker entry, summon registration, client contributions) remain pending reinstall and host restart.

Since DSH **0.1.7-alpha**, agent presets are **declaration rows carried by bundle patches** — a `preset-<id>` row named `@deepseek-ai/dsh-agent-preset` whose `config.plugins` holds the full Cordis entry list. The legacy `~/.dsh/.agent-presets/<id>/` directory (`preset.yml` + `agent.cordis.yml`) is **no longer read by anything**: a preset deployed only as that directory never appears in the preset picker. This plugin therefore declares the preset inline in its own bundle patch (`cordis.patch.yml`, row `preset-expert-orchestrator`), so a normal plugin install is sufficient — installing the bundle, restarting DSH, and the preset shows up in the session mode picker. The deployed `~/.dsh/.agent-presets/expert-orchestrator/` directory remains the preset's **runtime data root** (skills, experts, lessons, expert sources); the declaration's `skill-filesystem` row resolves it with the same `DSH_HOME || ~/.dsh` formula the deployer uses.

After install, only the **11 bundled core experts** ship in `skills/expert-orchestration/experts/`. The four upstream expert source packs are **not** bundled — download and enable them from the plugin's settings page (**Expert sources**): the host runtime fetches via the GitHub direct or CDN mirror channels and verifies sha256 (pinned archive hashes) before unpacking anything. Install-time security scans (credential-leak + prompt-injection patterns) are tiered by origin: for **registry sources** (sha256-pinned), a scan hit raises a warning and proceeds only after explicit user confirmation — never auto-rejection; **custom/local-path sources** outside the registry are hard-rejected on a hit; symlinks are always skipped and logged, never a rejection on their own.

Expert management is per-expert: any single expert inside an installed source can be disabled individually (files stay, re-enable anytime), and the settings page lets you create/edit/soft-delete up to **200 custom experts** — custom experts rank just below bundled-core and take precedence over source-pack duplicates when chosen as the dedup representative; built-in and source-pack experts are read-only references (copy to a custom expert to modify); custom prompts are user-written, skip third-party source scanning, and are subject to length limits.

The deployer never deletes anything in the target directory, refreshes protocol files only on version bumps, and treats `lessons.md` and `expert-sources/` (downloaded source packs + merged roster view) as user data (add-only).

### Zero-token expert gestures (v2.7): /expert-<name>

The 11 bundled core experts are registered as **modelInvocable:false host skills** (`skills/expert-gestures/expert-<name>.md`, generated from the bundled-core roster together with the preset declaration by `scripts/gen-preset-declaration.mjs`). Type `/expert-<name>` directly in your message (e.g. `/expert-backend-engineer`, `/expert-tech-writer`) and the host pre-step hook **deterministically injects** the matching gesture skill — zero model invocations, no model decision step (such skills never appear in the model skill catalog, and the model cannot invoke them through the skill tool, so they add no catalog token overhead).

After the injection, the persona is still resolved live through the file-layer-first chain: **project `<session-cwd>/.dsh/experts/<name>.md` (anchored at the summoning session's working directory, not the host process cwd; fixed in v2.13.6) > global `~/.dsh/experts/<name>.md` > bundled `skills/expert-orchestration/experts/<name>.md`** (exact name match only, same semantics as summon_expert; file edits take effect immediately). If none of the three layers matches, the gesture fails loudly instead of improvising an expert from memory.

Scope and conflict resolution: the gesture **covers only the stable roster** — file-layer experts (freely created/edited) and source-pack experts (managed per source) are never registered. Name conflicts with existing skills are resolved deterministically by the host (within a layer, ascending rank: project `.dsh/skills`=100 < project `.agents/skills`=200 < this preset's gestures=300 < global `~/.dsh/skills`=400 < `~/.agents/skills`=500; across layers the nearest layer wins outright; losers are dropped with a warning) — a user's project-level skill with the same name deterministically outranks the gesture. The skill declaration-line format and gesture mechanics are verified dimension-by-dimension on both host generations (0.1.7-alpha.2 and 0.2.x; see `docs/internal/verification/`); for an already-deployed preset the gesture layer activates at the next VERSION-marker refresh (restart-level items are flagged as "pending user restart re-test" in that record).

### Local source self-deploy (optional)

A market/plugin-manager install (`dsh plugin --profile web add github:mario841859784/dsh-expert-orchestrator`) mounts the deployer automatically via bundle patch — no manual composition entry is needed.

Only if you want to load the plugin from a local source checkout, patch the host layer instead (same mechanism as dsh-onebot): insert the following into `~/.dsh/profiles/<profile>/cordis.patch.yml`:

```yaml
- insert:
    - id: expert-orchestrator-deploy
      name: '/absolute/path/to/dsh-expert-orchestrator/lib/index.js'
```

Upgrade semantics: when the plugin `VERSION` changes, the installed package content overwrites the PROTOCOL files (`agent.cordis.yml`, `preset.yml`, `skills/expert-orchestration/SKILL.md`, `skills/expert-orchestration/routing.md`, `skills/expert-orchestration/roster-aliases.json`, `skills/expert-orchestration/source-registry.json`, `skills/expert-orchestration/experts/` — which ships only the 11 bundled core experts, `skills/expert-gestures`, `skills/trim-cli/SKILL.md`, `skills/trim-cli/manifest.json`, `skills/trim-cli/entries`, `skills/trim-cli/reference`, `README.md`, `README.zh.md`, `CHANGELOG.md`) — 15 items in total (PROTOCOL refresh). USER_DATA (`lessons.md`, `expert-sources/` — downloaded source packs and the merged roster) is only created when missing and never overwritten; on first run after this version, previously adapted expert copies are migrated once into `expert-sources/legacy-adapted/` (frozen local source, enabled by default) instead of being deleted. A host-layer local mount is not affected by that overwrite.

Migration note for existing installs: if you previously added an `expert-orchestrator-deploy` entry manually in `agent.cordis.yml`, migrate it to the host-layer `cordis.patch.yml` before upgrading — otherwise a VERSION-change refresh will overwrite that entry with the factory copy, silently breaking the local mount.

## Expert source projects

Expert content beyond the 11 bundled core experts comes from four MIT-licensed upstream projects. All four are registered in `skills/expert-orchestration/source-registry.json` and referenced **verbatim — file names and contents unchanged** (files are unpacked as-is; attribution lives in [NOTICE](NOTICE)):

| Project | License | Adoption in this plugin | Pinned files |
|---|---|---|---|
| [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) | MIT | **Classic pack content source** — anchors the previously adapted expert copies in the offline classic pack (62 files) | 171 (`categories/**/*.md`) |
| [wshobson/agents](https://github.com/wshobson/agents) | MIT | **Classic pack content source** — anchors the previously adapted expert copies in the offline classic pack (4 files) | 202 (`plugins/*/agents/*.md`) |
| [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents) | MIT | **Standalone source pack** — installed whole as an independent source | 274 (`*/*.md`) |
| [jnMetaCode/agency-agents-zh](https://github.com/jnMetaCode/agency-agents-zh) | MIT | **Standalone source pack** — installed whole as an independent source | 273 (`*/*.md`) |

Counts are the unpacked file numbers actually selected at each pinned ref after applying the registry `include`/`exclude` patterns (verified against the pinned archives' sha256).

The first two are the content sources of the classic pack (the offline fallback release anchoring the 67 previously adapted expert copies); the latter two ship as independent source packs. Downloads go through the GitHub direct or CDN mirror channels with sha256 verification and tiered install-time security scanning (tiering rules see the deployment section above); installed sources appear in the merged expert roster as `source-name / original-name`, and cross-source duplicate names coexist with explicit source labels. All upstream projects are MIT-licensed; expert texts remain copyrighted by their authors, redistribution here follows MIT with attribution.

**Recommended configuration (Chinese-language users):** enable **awesome-claude-code-subagents + agency-agents-zh** as the source set — together with the 11 bundled core experts they cover the common routing table entries with Chinese-native expert texts; add the other sources only when you need them. **Decoupling statement:** this plugin no longer depends on `dsh-agency-agents` — the merged expert roster (bundled core + enabled sources) is the primary supply for expert selection; the protocol is fully usable with `dsh-agency-agents` uninstalled, and when it is installed its roster counts as an additional source the protocol does not require.

## Credits

- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)
- [MichengAI/dsh-agency-agents](https://github.com/MichengAI/dsh-agency-agents) — optional Agency expert roster (coexistence supported, not a dependency)
- [Asher-2000/dsh-expert-mode](https://github.com/Asher-2000/dsh-expert-mode) — inspiration for the five-anchor check, experience pool and independent review
- [VoltAgent/awesome-claude-code-subagents](https://github.com/VoltAgent/awesome-claude-code-subagents) · [wshobson/agents](https://github.com/wshobson/agents) · [msitarzewski/agency-agents](https://github.com/msitarzewski/agency-agents) · [jnMetaCode/agency-agents-zh](https://github.com/jnMetaCode/agency-agents-zh) — imported expert library sources (MIT)

MIT © mario841859784
