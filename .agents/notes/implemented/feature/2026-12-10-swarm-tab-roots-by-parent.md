# Agent Note: The swarm tab roots by parent, so sibling navigation keeps one tree

Status: implemented

English | [中文](2026-12-10-swarm-tab-roots-by-parent.zh.md)

## Problem

The right Sidebar grew a per-session Subagent panel, but nothing shows a Session's swarm as a whole: which children exist, where they work, and what each runs. A sidebar tab could draw that tree, but two designs fight each other. Rooting the tree at the session on screen makes the view flicker between "my children" and "my siblings" as the user navigates, and the Session list is a snapshot the tab polls — a tree rebuilt from local session state would drift from the Host catalog that owns subagent membership.

## Decision

`packages/client/ui-swarm-catalog` adds one sidebar tab type that roots the tree at the session's swarm parent: a child resolves to its parent, and a parent — by its `subagentCatalog` projection or by visible children — resolves to itself. Children are the parent's listed rows with `origin: 'subagent'`, newest first, grouped by the basename of their working directory, with a trailing no-directory group. Opening a row calls `uiWorkspace.openSession`, the Session list's own navigation, and the tab re-roots by the new session's parent, so moving between sibling children never falls back to a parent's-eye view.

The tab reads only the Session list snapshot through the standard `useSessions` seat; rooting, grouping, model formatting, and aging are pure functions in `swarm-tree.ts`, so the specs feed snapshots directly. Rows carry no client-side lifecycle state: a catalog entry without a list row can root the tree but draws no row until the Host list carries the session. The type registers through the existing `sidebarRightTabs` registry and the keyed `sidebar.right.pane.tab` / `sidebar.right.pane.tab.title` seats, so the sidebar owns layout, focus, and the guide page.

## Alternatives considered

**Root at the session on screen.** A child would see only its own children, and a leaf would see an empty state, so sibling comparison — the main reason to open the tab — would need a second navigation step. The parent-rooted view shows the same rows from every member and matches how the Session list already presents subagent lineage.

**Fold the tree into the Session panel's Subagent section.** The panel is per-session chrome that scrolls with the conversation; a whole-swarm view wants a full pane and the guide page's entry point. The panel also owns its column geometry, and a second grouping axis (repository) would compete with its task rows.

**Mirror the Host catalog into a client store.** The catalog is already projected into the list snapshot's `subagentCatalog` values and row `origin`; a second copy would drift from the Host's membership truth and add a subscription the slots architecture assigns to no channel.

## Consequences

The tab shows only listed sessions: a fresh catalog entry has no row until the Host list carries the session, and the tree is one level deep — grandchildren open through their parent row. Ages compare list timestamps to the client clock on a 30-second tick, so an age can lag an update by one tick. The package reads another feature package's slot declarations type-only (`ui-sidebar-right`, `ui-workspace`) and registers through the shared seats, keeping the feature-plugin export discipline: no runtime imports across feature plugins, and the sidebar's declaration collapsing removes the tab's contributions through `slots.inject`.
