---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-11-owner-voice-origin

English | [中文](2026-12-11-owner-voice-origin.zh.md)

## Summary

Adds an optional origin tag to the user-rpc and retry-rpc message sources for prompts submitted by a named channel.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

```yaml persistence-change
schemaVersion: 1
id: 2026-12-11-owner-voice-origin
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-11-24-session-auto-resume-source"
    after: "bf44da2869c58b7351ac37e0d8247525772dc1b64be6729abfbe86cb8c00a3bf"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-24-session-auto-resume-source"
    after: "239d4871bc96362ffdbd86b4f060a16a918cfa76da3eb86a9d300d77ab4fc9ce"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-24-session-auto-resume-source"
    after: "bbc7ba66939550220d638add98e4faf925f95409432896c3417bcb6e508a6091"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-24-session-auto-resume-source"
    after: "d20dbd74f004fe910bc3dd8ac97b7e68026f047e221aa3d084e98582533c6780"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

Prompts without the field write byte-identical sources, so every existing Session log stays valid and old clients keep upstream behavior. The tag names the submitting channel ('human' for an owner-typed prompt, 'automation' for a programmatic one) and is informational metadata: readers that predate the field ignore it and still treat the message as an ordinary user or retry message, because the kind is unchanged. A current reader of an older log finds no origin and falls back to the existing heuristics. The field is not part of any model request: provider adapters read only the model-visible message content. SESSION_FORMAT_VERSION does not change.

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/api/session-controller/tests/session-cold.host.spec.ts: 22 tests passed — prompts with origin 'human' and 'automation' persist source.origin, an omitted origin keeps the source without the field. pnpm exec vitest run --config vitest.e2e.config.ts packages/api/session-controller/tests/built-lib.e2e.ts: 1 test passed — generated wire codecs accept both origin values, keep omission valid, and reject any other value.

<a id="dev-note"></a>
## Dev Note

None.
