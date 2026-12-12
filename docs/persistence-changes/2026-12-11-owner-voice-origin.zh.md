---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-11-owner-voice-origin

[English](2026-12-11-owner-voice-origin.md) | 中文

## 概述

为 user-rpc 与 retry-rpc 消息 source 增加可选的 origin 标签，记录提交 prompt 的渠道。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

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
## 兼容性

不带该字段的 prompt 写入逐字节相同的 source，因此所有既有 Session 日志仍然有效，旧客户端保持上游行为。该标签指明提交渠道（'human' 表示人输入的 prompt，'automation' 表示程序发送），只是信息性元数据：早于该字段的读取方会忽略它，仍按普通 user 或 retry 消息处理，因为 kind 不变。当前读取方读到旧日志中没有 origin 时，回退到既有启发式。该字段不属于任何模型请求：provider adapter 只读取模型可见的消息内容。SESSION_FORMAT_VERSION 不变。

<a id="verification"></a>
## 验证

pnpm exec vitest run packages/api/session-controller/tests/session-cold.host.spec.ts：22 个测试通过——origin 为 'human' 与 'automation' 的 prompt 持久化 source.origin，省略 origin 时 source 不含该字段。pnpm exec vitest run --config vitest.e2e.config.ts packages/api/session-controller/tests/built-lib.e2e.ts：1 个测试通过——生成的线上 codec 接受两个 origin 值，省略仍有效，拒绝其他任何值。

<a id="dev-note"></a>
## 开发备注

无。
