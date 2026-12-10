---
description: "Right-sidebar Swarm tab that lists the active session's subagent sessions grouped by repository."
kind: "package-reference"
---

# @deepseek-ai/dsh-client-ui-swarm-catalog

English | [中文](README.zh.md)

## Summary

This package adds the Swarm tab to the Web client's right Sidebar. The tab shows the subagent Sessions around the Session on screen: the swarm parent roots the tree, direct child Sessions list newest first inside their repository groups, and each row shows its running state, model selection, and age. Opening a row navigates to that child Session the same way the Session list does and then opens the Swarm tab in it, deferred until the child's Sidebar surface is mounted. The Web bundle loads this package; it adds no model-facing input.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

-----

<a id="use-this-package"></a>
## Use this package

Open the guide page in the right Sidebar and select **Swarm**; the type opens by kind and shows the swarm around the Session the tab sits in. A Session that has a parent — or that is itself a swarm parent, with a subagent catalog or visible child Sessions — roots the tree at that parent; a Session outside any swarm shows a one-line empty state instead.

The tree lists the parent's direct child Sessions from the Session list, newest first, grouped by the basename of each child's working directory — the child's projected `workingDirectory`, falling back to the row's header directory — and children without a directory land in a trailing no-directory group. Each row shows a status dot with the child's own description as its label, then its state, model selection as `provider/model`, with the reasoning effort appended when one is recorded, and its age in whole minutes below an hour and whole hours above. The age text refreshes every 30 seconds while the tab stays open.

Activating a row — click or Enter — opens that Session through the same Workspace call the Session list rows use, then reveals the Swarm tab in it: the reveal waits for the Sidebar to report the child as the Session on screen — its seat, and with it the store the tab command writes through, mounts one React commit after the switch — and opens the tab on the next frame, retrying for up to ten frames before giving up with one console warning. If the on-screen Session moves elsewhere before the reveal, the row's intent is dropped and no tab opens. The tree re-roots by the new Session's parent, so moving between sibling children keeps the same tree with both rows visible.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

<details>
<summary>Implementation internals — click to expand</summary>

The Client export registers the swarm type in `ctx.sidebarRightTabs`, its eight-language dictionaries under the `swarmCatalog` namespace, and two keyed seats owned by the type's id: the body at `sidebar.right.pane.tab` and the chip title at `sidebar.right.pane.tab.title`. Each seat registration goes through `ctx.slots.inject`, so it appears when the Sidebar declares the seat, leaves with the Sidebar's declaration, and disposes with this plugin's fiber. The body reads the Session list through the standard `useSessions` seat and opens Sessions through `ctx.uiWorkspace.openSession`; it holds no store and no subscription of its own. The row reveal lives in the plugin body: it subscribes to `ctx.sidebarRight.mounted` for the fiber's lifetime and opens the tab through `ctx.sidebarRight.openTab` once the child session is on screen.

Rooting, listing, grouping, labels, model formatting, aging, and the row's deferred session-then-tab navigation are pure functions over a `SessionListState` snapshot and mock services in `swarm-tree.ts` and `swarm-reveal.ts`, so the specs feed snapshots and mock services directly without render machinery. Only rows the Host catalog marks `origin: 'subagent'` count as children; a parent roots at itself through its `subagentCatalog` projection even when no child Session row has arrived yet, while an empty catalog and no listed children leave the Session outside any swarm. A row's label is the child's own description from the parent's catalog, or the composite `<parent> / <child>` display title's part after the last separator, or the short session id.

| File | Role |
|---|---|
| [`src/client/index.ts`](src/client/index.ts) | Type, dictionaries, and keyed seat registrations |
| [`src/client/definition.ts`](src/client/definition.ts) | The swarm type's registry definition |
| [`src/client/swarm-tree.ts`](src/client/swarm-tree.ts) | Pure root, children, group, model, age, and status logic |
| [`src/client/swarm-reveal.ts`](src/client/swarm-reveal.ts) | The row's deferred session-then-tab navigation |
| [`src/client/SwarmTabBody.tsx`](src/client/SwarmTabBody.tsx) | The grouped tree body |
| [`src/client/SwarmTabTitle.tsx`](src/client/SwarmTabTitle.tsx) | The chip title |
| [`src/client/locales.ts`](src/client/locales.ts) | Tab copy in eight languages |
| [`src/index.ts`](src/index.ts) | Inert Host entry |

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Web bundle](../../bundle/web-app/README.md) — mounts the Client plugin by default.
- [Right sidebar](../ui-sidebar-right/README.md) — owns the tab registry, the pane, and the keyed seats.
- [Session controller](../../api/session-controller/README.md) — authoritative Session list state and projections.

-----

<a id="model-experience"></a>
## Model Experience

None, as this browser tab reads the Session list the client already holds and registers no tool, prompt section, or model input.

#### KV Cache effect

No direct effect; each listed subagent Session owns the model requests that fill its own cache.

## Known Limitations and Deferred Work

- **Direct children only** — the tree lists one level of subagent Sessions; grandchildren are reachable by opening their parent row.
- **Listed rows only** — a catalog entry whose Session has no list row yet roots the tree but does not draw a row; the row appears when the Host list carries the Session.
- **No lifecycle controls** — the tab cannot spawn, rename, or interrupt a child; the Session list and Subagent panel keep those controls.
- **Clock-based ages** — row ages compare list timestamps to the client clock and advance on a 30-second tick, so an age can lag a fresh update by up to one tick.
