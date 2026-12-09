/** Swarm tab Web dictionaries. */

/** Locale namespace owned by the swarm tab Web UI. */
export const NS = 'swarmCatalog'

/** Simplified Chinese dictionary and key source. */
export const zh = {
  'type.label': '智能体群',
  'guide.title': '子智能体群',
  'guide.description': '按仓库分组的会话子智能体树',
  empty: '此会话没有子智能体',
  'group.noCwd': '(无 cwd)',
  'status.running': '运行中',
  'status.inactive': '未运行',
  'age.minutes': '{value}分',
  'age.hours': '{value}小时',
  'tree.aria': '按仓库分组的子智能体会话',
} satisfies Record<string, string>

/** Swarm locale key union. */
export type SwarmKey = keyof typeof zh

/** English dictionary checked against the Chinese key set. */
export const en = {
  'type.label': 'Swarm',
  'guide.title': 'Subagent swarm',
  'guide.description': "Browse this session's subagent tree grouped by repository",
  empty: 'No subagents in this session',
  'group.noCwd': '(no cwd)',
  'status.running': 'Running',
  'status.inactive': 'Inactive',
  'age.minutes': '{value}m',
  'age.hours': '{value}h',
  'tree.aria': 'Subagent sessions grouped by repository',
} satisfies Record<SwarmKey, string>

/** Japanese dictionary, checked against the English keys. */
export const ja = {
  'type.label': 'スウォーム',
  'guide.title': 'サブエージェント群',
  'guide.description': 'リポジトリ別にまとめたセッションのサブエージェントツリー',
  empty: 'このセッションにサブエージェントはいません',
  'group.noCwd': '(cwd なし)',
  'status.running': '実行中',
  'status.inactive': '未実行',
  'age.minutes': '{value}分',
  'age.hours': '{value}時間',
  'tree.aria': 'リポジトリ別のサブエージェントセッション',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  'type.label': 'Enjambre',
  'guide.title': 'Enjambre de subagentes',
  'guide.description': 'Árbol de subagentes de la sesión agrupado por repositorio',
  empty: 'No hay subagentes en esta sesión',
  'group.noCwd': '(sin cwd)',
  'status.running': 'En ejecución',
  'status.inactive': 'Inactivo',
  'age.minutes': '{value}m',
  'age.hours': '{value}h',
  'tree.aria': 'Sesiones de subagentes por repositorio',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  'type.label': 'Essaim',
  'guide.title': 'Essaim de sous-agents',
  'guide.description': 'Arborescence des sous-agents de la session par dépôt',
  empty: 'Aucun sous-agent dans cette session',
  'group.noCwd': '(sans cwd)',
  'status.running': 'En cours',
  'status.inactive': 'Inactif',
  'age.minutes': '{value}m',
  'age.hours': '{value}h',
  'tree.aria': 'Sessions de sous-agents par dépôt',
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  'type.label': 'Schwarm',
  'guide.title': 'Subagenten-Schwarm',
  'guide.description': 'Subagentenbaum der Sitzung nach Repositorien gruppiert',
  empty: 'In dieser Sitzung gibt es keine Subagenten',
  'group.noCwd': '(ohne cwd)',
  'status.running': 'Wird ausgeführt',
  'status.inactive': 'Inaktiv',
  'age.minutes': '{value}m',
  'age.hours': '{value}h',
  'tree.aria': 'Subagenten-Sitzungen nach Repositorien',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  'type.label': 'Рой',
  'guide.title': 'Сабагенты роя',
  'guide.description': 'Дерево сабагентов сессии по репозиториям',
  empty: 'В этой сессии нет сабагентов',
  'group.noCwd': '(без cwd)',
  'status.running': 'Выполняется',
  'status.inactive': 'Неактивен',
  'age.minutes': '{value}м',
  'age.hours': '{value}ч',
  'tree.aria': 'Сабагенты по репозиториям',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  'type.label': 'Enxame',
  'guide.title': 'Enxame de subagentes',
  'guide.description': 'Árvore de subagentes da sessão agrupada por repositório',
  empty: 'Não há subagentes nesta sessão',
  'group.noCwd': '(sem cwd)',
  'status.running': 'Em execução',
  'status.inactive': 'Inativo',
  'age.minutes': '{value}m',
  'age.hours': '{value}h',
  'tree.aria': 'Sessões de subagentes por repositório',
} satisfies Record<keyof typeof en, string>
