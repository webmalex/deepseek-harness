---
description: "右侧边栏「智能体群」标签页，按仓库分组列出当前会话的子智能体会话。"
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-swarm-catalog

[English](README.md) | 中文

## 概述

本包为 Web 客户端右侧边栏添加「智能体群」标签页。该页展示当前会话周边的子智能体会话：群父会话作为树根，直接子会话在各自仓库分组内以最新优先排列，每行显示运行状态、模型选择与时长。打开某行会以会话列表相同的方式导航到该子会话，随后打开其中的「智能体群」标签页——延迟到子会话的侧边栏表面挂载完成之后。Web bundle 默认加载本包；它不添加任何面向模型的输入。

## 目录

- [使用本包](#use-this-package)
- [理解实现](#understand-the-implementation)
- [进一步探索](#further-exploration)
- [模型体验](#model-experience)
- [已知限制与延期工作](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## 使用本包

在右侧边栏打开指南页并选择**智能体群**；该类型按 kind 打开，展示标签页所在会话周边的群。有父会话的会话——或自身就是群父会话（拥有子智能体目录或列表中可见的子会话）——会把树根定在该父会话；不属于任何群的会话则显示一行空状态。

树中列出父会话的直接子会话，来自会话列表，最新优先，并按每个子会话工作目录的 basename 分组——即子会话投影的 `workingDirectory`，缺省回退到行携带的头部目录；没有目录的子会话落入末尾的无目录组。每行显示状态圆点，标签取子会话自身的描述，随后是状态、`provider/model` 形式的模型选择（记录了推理力度时附在后面），以及不足一小时按整分钟、超过按整小时计的时长。标签页保持打开时，时长文本每 30 秒刷新一次。

激活某行——点击或回车——通过会话列表各行使用的同一 Workspace 调用打开该会话，随后揭示其中的「智能体群」标签页：揭示等待侧边栏把该子会话上报为屏幕上的会话——它的席位，以及页签命令写入的 store，在切换后的一个 React 提交中挂载——并在下一帧打开标签页，最多重试十帧后放弃并给出一次 console 警告。若揭示前屏幕上的会话已移向别处，该行的意图即被丢弃，不打开任何标签页。树按新会话的父会话重新定根，因此在兄弟子会话之间移动时树保持不变且两行都可见。

-----

<a id="understand-the-implementation"></a>
## 理解实现

<details>
<summary>实现内部——点击展开</summary>

Client 导出在 `ctx.sidebarRightTabs` 注册智能体群类型，在 `swarmCatalog` 命名空间下注册八种语言的词典，并在该类型 id 下注册两个键控席位：`sidebar.right.pane.tab` 上的主体和 `sidebar.right.pane.tab.title` 上的页签标题。每个席位注册都经过 `ctx.slots.inject`：Sidebar 声明席位时出现，Sidebar 声明撤除时随之移除，并随本插件 fiber 释放。主体通过标准 `useSessions` 席位读取会话列表，通过 `ctx.uiWorkspace.openSession` 打开会话；自身不持有 store，也没有独立订阅。行揭示逻辑位于插件体内：它在 fiber 生命周期内订阅 `ctx.sidebarRight.mounted`，并在子会话上屏后通过 `ctx.sidebarRight.openTab` 打开标签页。

定根、列举、分组、行标签、模型格式化、计时与行的先会话后标签页延迟导航都是 `swarm-tree.ts` 与 `swarm-reveal.ts` 中基于 `SessionListState` 快照与 mock 服务的纯函数，因此测试直接喂数据与 mock 服务、无需渲染机制。只有 Host 目录标记为 `origin: 'subagent'` 的行才算子会话；父会话即使尚无子会话行到达，也可凭借 `subagentCatalog` 投影把根定为自身，而空目录且无列表子会话的会话不属于任何群。行标签取父目录中子会话自身的描述，否则取「父 / 子」复合显示标题最后一个分隔符之后的部分，否则取会话短 id。

| File | Role |
|---|---|
| [`src/client/index.ts`](src/client/index.ts) | 类型、词典与键控席位注册 |
| [`src/client/definition.ts`](src/client/definition.ts) | 智能体群类型的注册表定义 |
| [`src/client/swarm-tree.ts`](src/client/swarm-tree.ts) | 根、子会话、分组、模型、时长与状态的纯逻辑 |
| [`src/client/swarm-reveal.ts`](src/client/swarm-reveal.ts) | 行的先会话后标签页延迟导航 |
| [`src/client/SwarmTabBody.tsx`](src/client/SwarmTabBody.tsx) | 分组树主体 |
| [`src/client/SwarmTabTitle.tsx`](src/client/SwarmTabTitle.tsx) | 页签标题 |
| [`src/client/locales.ts`](src/client/locales.ts) | 八种语言的标签页文案 |
| [`src/index.ts`](src/index.ts) | 不执行行为的 Host 入口 |

</details>

-----

<a id="further-exploration"></a>
## 进一步探索

- [Web bundle](../../bundle/web-app/README.zh.md) — 默认挂载该 Client 插件。
- [右侧边栏](../ui-sidebar-right/README.zh.md) — 拥有页签注册表、面板与键控席位。
- [会话控制器](../../api/session-controller/README.zh.md) — 会话列表状态与投影的权威来源。

-----

<a id="model-experience"></a>
## 模型体验

无直接影响，因为该浏览器标签页读取客户端已有的会话列表，不注册任何工具、prompt 段落或模型输入。

#### KV Cache 影响

无直接影响；列表中的每个子智能体会话各自拥有填充自身缓存的模型请求。

## 已知限制与延期工作

<a id="known-limitations-and-deferred-work"></a>

- **仅直接子会话** — 树只列出一层子智能体会话；孙辈会话通过打开其父行到达。
- **仅列表行** — 尚无列表行的目录条目可以定根但不绘制行；Host 列表带上该会话后行才出现。
- **无 lifecycle 控制** — 标签页不能 spawn、rename 或 interrupt 子会话；这些控件仍在会话列表与子智能体面板。
- **基于时钟的时长** — 行时长把列表时间戳与客户端时钟比较，并按 30 秒节拍前进，因此时长最多滞后一个节拍。
