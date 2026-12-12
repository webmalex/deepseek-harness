---
name: fork-snapshot-reshoot
description: Re-shoot this fork's recorded-session snapshots after any change that alters model input (a system prompt or tool schema) and after every rebase onto a new upstream release. Owns the refresh procedure, timestamp normalization, and the pwsh sidecar trap. Use in the webmalex/deepseek-harness fork before pushing such a change or completing a rebase.
---

# Fork snapshot re-shoot

Recorded snapshots (`snapshots/**`) capture the assembled system prompt and tool schemas each scenario sent to the model. This fork changes model-visible text and schemas, so a stale expected file silently accumulates debt until the replay gate fails for unrelated reasons and real divergences drown in noise. A change that alters model input re-shoots the affected snapshots in the same change; a rebase onto a new upstream release re-shoots before push.

## Procedure

```sh
pnpm run build:artifacts   # required first; without it refresh fails broadly and writes junk
pnpm run test:snapshot:refresh
pnpm run test:snapshot     # control replay, read-only; must pass before push
```

- Refresh replays committed scripts and rewrites expected outputs serially; it never calls the API (that is `record`).
- Commit only semantic diffs. Refresh rewrites pass-through scenario files with volatile timestamp fields (`"time"`, `"time0"`); normalize those fields when reviewing and leave pure timestamp churn uncommitted.
- The run takes minutes with the build and is a deliberate step, not a per-push gate; no hook automates it.
- Isolated fork work that cannot alter model input — own `kb-*` tests, docs, client UI — needs no re-shoot.
- After a rebase onto a new release the regenerated commit is dropped and recreated by `make fork_regen` (kb/dsh): it runs this procedure together with the persistence, catalog and translation-pairing generators and ends with the control replay.
- Refresh order trap: a scenario whose header is reconstructed from another owner (for example `host-named-context` from `list-host`) is verified before its owner is re-shot, so the first refresh exits 1 after writing the expected files. The exit code is not the verdict; the control replay is.
- Timestamp noise is not semantic: writer transcripts that differ only in `time`, `time0`, `childCreatedAt`, `durationMs` or the `dt` arrays are returned to their committed bytes (`fork_regen` does it); commit only diffs a fork topic explains.

## pwsh sidecar trap

Refresh skips scenarios whose declared `snapshot.yml` platform is unavailable on the host: both `platform: pwsh` owners (`persistent-pwsh-tool-turn`, `pwsh-tool-turn`) are skipped on macOS. `persistent-pwsh-padded-completion` reconstructs its header from the first owner through `systemPromptSource`/`toolSchemasSource` and replays on every platform, so after a refresh, hand-apply the same prompt and schema edits to the skipped owner's `system-prompt.expected.md` and `tool-schemas.expected.json`; the pwsh header sidecar commit of 2026-12-08 is the precedent. Grep `Source: ` across `snapshots/*/snapshot.yml` to find every sidecar consumer of an edited owner.

A schema that diverges from upstream (the delegation tools' `cwd` parameter) keeps conflicting on every rebase; re-shooting after each rebase keeps that conflict mechanical.

## Scope discipline

- Keep fork-owned tests in `kb-*`-prefixed files, outside upstream specs, so they neither touch snapshots nor conflict with upstream files.
- A paired README edit (README.md + README.zh.md) re-records the pair in the same change with `pnpm run verify-translation-pairing --write <pair>`; synced content with stale confirmation hashes turns the pairing gate red the same way a stale snapshot turns replay red.
- Review every snapshot diff before committing; a refresh must explain its diffs, not hide them in a mass commit.
