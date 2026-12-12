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
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "dd1e0e07e8d84d73ef1458e976ef9a1738478d2bbd5bd8aec5bd25cb98988533"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "7a3f79380b9ca10c24222f388506d5a9d9f72a3469faa9c7371aa0395596bfa0"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "64cd77ed77d0470856ddcc5883b416b11ecbe7ad8f15a3a42bc3cd04ca55be78"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "8de75e765b98950fbc6f8a26884683690a5371f821258cef8e11b4f443023cf2"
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
