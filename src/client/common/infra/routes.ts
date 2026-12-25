/**
 * 客户端路由常量 —— **唯一来源**（W4「路由常量单点化」）。
 *
 * 为什么单独一个模块：路由字面量散在各 api 文件里 —— 拼错即 404，而 404 会被
 * `readJson` 映射成「插件未挂载」，把配置错误伪装成部署问题。
 * 客户端代码里只允许出现本模块的路由常量（源码守卫：`src/client/common/infra/client-route-parity.test.ts`），
 * 并与宿主 `src/index.ts` / `src/routes/*.ts` 的路由字面量对账。
 *
 * dsh-sync-lite 瘦身版：宿主只剩 import 族（/download /upload /execute /runs …）与
 * /sync 族（v1 引擎）。market / me / recovery / history / profiles / backup-schedule /
 * disk-usage / coverage-audit / session-export / star-prompt / release-notes-prompt /
 * update-* / foreign-* 与整个 /sync/v2 路由族已随宿主功能裁剪一并删除 —— 这里不再登记。
 *
 * 边界：无任何 import（client bundle 自包含）。浏览器下按 `document.baseURI` 解析前缀
 * （issue #108：反代子路径），Node / 无 document 环境回落根路径默认常量。
 */

/** API 前缀的**默认**位置（同源根路径；与宿主 `src/index.ts` 的 `API` 常量完全一致）。 */
const DEFAULT_API_BASE = '/api/dsh-sync-lite';

/**
 * 解析 API 前缀（issue #108）：**不能再写死根路径**。
 *
 * 反代把 DSH 挂在子路径下（如 `https://gw.example.com/app/dsh/`）时，浏览器的
 * `location.origin + '/api/dsh-sync-lite'` 会丢掉前缀 → 网关回 HTML 404 →
 * 界面误报「插件未挂载」。这里改为按 `document.baseURI` 的**目录**解析：
 *
 *   /                      → /api/dsh-sync-lite
 *   /app/dsh              → /app/dsh/api/dsh-sync-lite
 *   /app/dsh/             → /app/dsh/api/dsh-sync-lite
 *   /app/dsh/index.html   → /app/dsh/api/dsh-sync-lite
 *
 * Node（单测 / 离线 CLI / 无 document 环境）一律回落 `DEFAULT_API_BASE`，与宿主常量逐字相同。
 */
export function resolveApiBase(baseUri?: string): string {
  if (typeof baseUri !== 'string' || baseUri === '') return DEFAULT_API_BASE;
  let pathname: string;
  try {
    // 浏览器给的 baseURI 是绝对 URL；解析不了（相对/畸形）就回落默认，绝不猜前缀
    pathname = new URL(baseUri).pathname;
  } catch {
    return DEFAULT_API_BASE;
  }
  if (!pathname.startsWith('/')) return DEFAULT_API_BASE;
  // 目录化：去掉 index.html，补尾斜杠（`/app/dsh` 与 `/app/dsh/` 等价）
  const dir = pathname.endsWith('/index.html') ? pathname.slice(0, -'index.html'.length) : pathname;
  const prefix = dir.endsWith('/') ? dir : dir + '/';
  return prefix === '/' ? DEFAULT_API_BASE : `${prefix}api/dsh-sync-lite`;
}

/** API 前缀：按当前页面的 base 解析（无 document 时即默认根路径）。 */
export const API_BASE = resolveApiBase(typeof document === 'undefined' ? undefined : document.baseURI);

/** 主 API 路由族（导出 / 导入 / 运行记录 / 目录浏览；宿主 src/index.ts + routes/import.ts）。 */
export const CONFIG_MANAGER_API = {
  base: API_BASE,
  status: `${API_BASE}/status`,
  export: `${API_BASE}/export`,
  exportPreview: `${API_BASE}/export-preview`,
  download: `${API_BASE}/download`,
  upload: `${API_BASE}/upload`,
  analyze: `${API_BASE}/analyze`,
  plan: `${API_BASE}/plan`,
  execute: `${API_BASE}/execute`,
  skipExecute: `${API_BASE}/execute/skip`,
  decryptArchive: `${API_BASE}/decrypt-archive`,
  progress: `${API_BASE}/progress`,
  runs: `${API_BASE}/runs`,
  runsCancel: `${API_BASE}/runs/cancel`,
  runsCancelDecision: `${API_BASE}/runs/cancel/decision`,
  /**
   * 本机目录列举（**只读**）：`?path=` 缺省 = 「此电脑」根列表。
   * 导入向导「路径映射 → 选本机路径」弹窗的唯一数据源（浏览器拿不到真实目录树）。
   */
  pathBrowse: `${API_BASE}/path-browse`,
} as const;

/** 远程同步路由族（v1 引擎：git / webdav / s3 / gist 通道、GitHub device flow、历史快照、分区选择）。 */
export const SYNC_API = {
  base: `${API_BASE}/sync`,
  status: `${API_BASE}/sync/status`,
  push: `${API_BASE}/sync/push`,
  githubStart: `${API_BASE}/sync/github/start`,
  githubPoll: `${API_BASE}/sync/github/poll`,
  githubCancel: `${API_BASE}/sync/github/cancel`,
  githubValidate: `${API_BASE}/sync/github/validate`,
  history: `${API_BASE}/sync/history`,
  snapshotsList: `${API_BASE}/sync/snapshots-list`,
  download: `${API_BASE}/sync/download`,
  snapshotDelete: `${API_BASE}/sync/snapshot-delete`,
  sync: `${API_BASE}/sync/sync`,
  applyItems: `${API_BASE}/sync/apply-items`,
  cancel: `${API_BASE}/sync/cancel`,
  selection: `${API_BASE}/sync/selection`,
  config: `${API_BASE}/sync/config`,
  uiPrefs: `${API_BASE}/sync/ui-prefs`,
  /** issue #79：工作副本显式重建（relink 非破坏 / reclone 需 confirm；写动作过 mutation gate） */
  workdirReset: `${API_BASE}/sync/workdir/reset`,
  rollback: `${API_BASE}/sync/rollback`,
  /** T-ui-merge：远程合并**只读**预览（三方合并 + 冲突清单，零写入）。 */
  mergePreview: `${API_BASE}/sync/merge-preview`,
  /**
   * cloud-sync 借鉴项 ②：**只读**连通性自检（凭据 / 端点 / 目标容器 / 目录可达）。
   * 失败回 200 + ok:false —— 「测试连接」是预期会失败的诊断动作（→ routes/sync.ts 的 sync/probe）。
   */
  probe: `${API_BASE}/sync/probe`,
} as const;
