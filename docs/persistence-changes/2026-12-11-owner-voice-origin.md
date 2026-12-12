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
    previous: "2026-11-25-latest-reminder-source"
    after: "dc2092b337a02fb7cef0f96309d69d92e967f59d2d2c0a41f2de8b2243e9bfda"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-11-25-latest-reminder-source"
    after: "f75f35e5f003765b70113a5c1ea5541b04f0d02dbae1514a07b95e7eabbf667d"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-11-25-latest-reminder-source"
    after: "fadaff6b34e65d2f414ea778675fec9f54f3a9f8e005e4a7d74857759c3d986b"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-11-25-latest-reminder-source"
    after: "712217e0c2c0b6d2d1d786f4471715e347e9e42c777dab1c5369877abda525da"
    decision: same-version
```

<a id="compatibility"></a>
## Compatibility

Prompts without the field write byte-identical sources, so every existing Session log stays valid and old clients keep upstream behavior. The tag names the submitting channel ('human' for an owner-typed prompt, 'automation' for a programmatic one) and is informational metadata: readers that predate the field ignore it and still treat the message as an ordinary user or retry message, because the kind is unchanged. A current reader of an older log finds no origin and falls back to the existing heuristics. The field is not part of any model request: provider adapters read only the model-visible message content. SESSION_FORMAT_VERSION does not change.

<a id="verification"></a>

<a id="verification"></a>
## Verification

pnpm exec vitest run packages/api/session-controller/tests/session-cold.host.spec.ts: 22 tests passed — prompts with origin 'human' and 'automation' persist source.origin, an omitted origin keeps the source without the field. pnpm exec vitest run --config vitest.e2e.config.ts packages/api/session-controller/tests/built-lib.e2e.ts: 1 test passed — generated wire codecs accept both origin values, keep omission valid, and reject any other value.

<a id="dev-note"></a>
## Dev Note

None.
