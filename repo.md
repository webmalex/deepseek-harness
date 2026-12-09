---
schema: 1.0.0
tags: [fork, ts, dsh-ecosystem]
---
Манифест репо для gitctl (формат — карточка `repo-manifest`, backlog
osx-git). Форк `deepseek-ai/deepseek-harness`: рабочая ветка `kb/master`,
remote `upstream` — оригинал. Здесь — исходники харнеса dsh (пакеты
`packages/`, vendored Cordis в `vendor/`); сборка и установка прод-хоста —
через mgmt (bin/dsh-mgmt), прод-конфиги и живой хост `:3080` агентами не
трогаются.

- Бэклог по харнесу и форку ведётся в kb/dsh, не здесь (например,
  `research-fork-vs-artifact-patches` — политика форк-дельт против патчей
  на собранных артефактах).
- Соседний linked-worktree `forks/deepseek-harness-ui-swarm-catalog`
  (ветка `wt/ui-swarm-catalog`) — тот же репо, отдельный манифест не нужен.
- Правки коммитить по правилам самого форка (AGENTS.md, Conventional
  Commits, lefthook: без hex-хэшей в maintained-текстах); пуш — только
  владельцем.
