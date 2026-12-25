/**
 * Config Manager 浏览器半 —— `/api/dsh-sync-lite/*` 的类型化 fetch 封装。
 *
 * 设计对齐 dsh-ssh 的 `src/client/api.ts` 范式（同源 fetch、readJson、query helper），
 * 但方法签名直接实现 `src/ui/types.ts` 的 `ExportPort` / `ImportPort` 端口契约：
 * 客户端控制器（ExportFlow / ImportWizard）把本类实例当作 port 注入即可，
 * 无需任何额外适配层 —— 这是「直接绑定 src/ui，不重复实现」的关键。
 *
 * dsh-sync-lite 瘦身版端点契约（Host 半 `src/index.ts` + `src/routes/import.ts` 按此实现）：
 * ```
 * GET  /api/dsh-sync-lite/status             → ServiceStatus        （健康/版本检查）
 * POST /api/dsh-sync-lite/export             → ExportResponse       （body: ExportOptions；响应含 runId）
 * POST /api/dsh-sync-lite/export-preview     → ExportPreviewResponse（只读清单，零写入）
 * GET  /api/dsh-sync-lite/download?path=…    → 文件流（content-disposition 文件名）
 * POST /api/dsh-sync-lite/upload?name=…      → UploadResponse       （body: 原始字节）
 * POST /api/dsh-sync-lite/analyze            → ImportAnalysis       （body: { zipPath }）
 * POST /api/dsh-sync-lite/plan               → ImportPlan           （body: { zipPath, decisions }）
 * POST /api/dsh-sync-lite/execute            → ImportResult         （body: { zipPath, plan, opts }；响应含 runId）
 * POST /api/dsh-sync-lite/execute/skip       → { skipped }          （跳过当前计划项）
 * POST /api/dsh-sync-lite/decrypt-archive    → DecryptArchiveResponse
 * GET  /api/dsh-sync-lite/progress?runId=…   → RunState             （run 实时状态：轮询/刷新恢复）
 * GET  /api/dsh-sync-lite/runs               → RunState[]           （活跃 run 列表；?scope=recent 含刚结束）
 * POST /api/dsh-sync-lite/runs/cancel        → { requested }
 * POST /api/dsh-sync-lite/runs/cancel/decision → { accepted }
 * GET  /api/dsh-sync-lite/path-browse        → BrowseResult（POST 形态 = 原生目录选择器）
 * ```
 * 安全约束：
 *  - 所有响应/错误文本在进入 UI 前经 `redact()`（见 common/ErrorBanner.tsx）；
 *  - secretInputs 只存在于请求体内，绝不落日志；
 *  - 本文件不 import 任何 node 模块（纯浏览器 bundle）。
 */

import type { ImportAnalysisPortResult } from '../core/executable-entries.ts';
import type { ImportAnalysis, ImportDecisions, ImportPlan, ImportResult } from '../core/types.ts';
import type { DataDirHint, ExportOptions, ExportReport, ExportUnit } from '../core/types.ts';
import type { IdentityMigrationPreview } from '../core/selection-model.ts';
import type { RunState } from '../core/run-registry.ts';
import type { Manifest, SectionId } from '../schema/types.ts';
import type { BrowseResult } from '../core/path-browse.ts';
import type { NativePickResult } from '../core/native-path-picker.ts';
import type { UiT } from '../ui/i18n.ts';
import { failedSectionsFromResponse } from '../ui/export-flow.ts';
import type { SessionFormatDisposition } from '../ui/session-format-disposition.ts';
import { CONFIG_MANAGER_API } from './common/infra/routes.ts';
import {
  ConfigManagerApiError,
  getJson,
  LONG_REQUEST_TIMEOUT_MS,
  openStream,
  postJson,
  uploadBinary,
  type RequestOptions,
  type StreamHandle,
  type UploadOptions,
} from './common/infra/http.ts';

/** Host 半健康检查响应（plugin 版本 / DSH 版本 / 平台，用于主页横幅与兼容性说明） */
export interface ServiceStatus {
  ready: boolean;
  pluginVersion: string;
  dshVersion: string;
  platform: string;
  arch: string;
  /**
   * issue #28 诊断位（best-effort，失败时缺省）：插件清单实际读的是哪个目录 / 哪个 profile /
   * 看到几个插件。用于定位「装了插件但备份没识别到」——用户可据此自查 profile 与 DSH_HOME。
   */
  homeDir?: string;
  profile?: string;
  /** profile 的 package.json 是否可读（false → 清单必然为空） */
  profileManifestReadable?: boolean;
  installedPluginCount?: number;
  installedPluginNames?: string[];
  /** dsh.profile.bundles 声明（非空即替换默认插件栈） */
  bundles?: string[];
  /**
   * 导出页「备份加密密码」是否已保存在本机凭据库（DSH credentials；只回布尔，值永不回传浏览器）。
   * 为 true 时导出页密码框留空 = 宿主沿用已保存密码。
   */
  exportPasswordSaved?: boolean;
  /** 导入页「备份解密密码」是否已保存在本机凭据库（同上）。为 true 时解锁页留空 = 沿用已保存密码。 */
  importPasswordSaved?: boolean;
}

/** export 端点响应（对齐 ExportFlow 的 ExportRunResult 前半部分；runId 为 m1 run 注册表标识） */
export interface ExportResponse {
  zipPath: string;
  manifest: Manifest;
  report: ExportReport;
  /** m1：本次导出 run 的 id（可用 /progress 查询状态 / 刷新恢复） */
  runId: string;
}

/** upload 端点响应：Host 把用户上传的 ZIP 存入受控临时目录，返回可被 analyze/plan/execute 引用的路径 */
export interface UploadResponse {
  zipPath: string;
  name: string;
  sizeBytes: number;
  /** zip=普通备份；encrypted=整体加密备份容器（需先 decryptArchive 解锁才能按 ZIP 解析） */
  containerType: 'zip' | 'encrypted';
}

/** P1-⑦/P2-⑬：备份内容查看 / 差异对比结果（只读；复用 analyze + plan 链路，零写入） */
export interface BackupInspectResult {
  analysis: ImportAnalysis;
  plan: ImportPlan;
}

/** P2-⑫：导出前预览响应（不落盘 ZIP；各分区 counts + 估算大小） */
export interface ExportPreviewResponse {
  ok: boolean;
  /**
   * Phase 1：每个分区附带**可单独勾选的最小单元**清单（`items`）。
   * items 为空数组 = 本分区不可细分（UI 只给整体开关）。单元由 adapter.listUnits()
   * 零 I/O 派生，id 命名空间与导入侧 PlanItem.id 一致。
   */
  sections: { section: SectionId; count: number; sizeBytes: number; items: ExportUnit[]; hints?: DataDirHint[] }[];
  totalSections: number;
  totalSizeBytes: number;
  /** 读取失败的分区**数量**（既有契约，语义与类型均不变） */
  sectionsFailed: number;
  /**
   * 读取失败的分区 **id 列表**（t7，可选）。
   *
   * 宿主逐个分区调用 adapter.export 失败时一并收集。有了它，客户端不必再靠
   * 「请求了但没回来」推断失败分区，可以直接精确标注。
   *
   * 向后兼容：**可选**字段 —— 旧宿主（或第三方实现）不回该字段时，客户端回退到
   * 推断路径（见 `ui/export-flow.ts` 的 `failedSectionsFromResponse`）；
   * 旧客户端看到未知字段也会忽略，不受影响。
   */
  failedSections?: SectionId[];
  /** P1-1b：宿主在 `stableIdentity` 打开且传入历史选择键时计算的勾选迁移预览。 */
  identityMigration?: IdentityMigrationPreview;
}

/**
 * 从 /export-preview 响应算出「哪些分区的清单读取失败」（t7）。
 *
 * 两条来源合并：
 *  1. **宿主精确清单** `response.failedSections`（新增可选字段）：路由逐个分区 export 失败时
 *     点名的 id，最权威；
 *  2. **推断**（`requested` − `response.sections`，见 src/ui/export-flow.ts 的
 *     `failedSectionsFromResponse`）：旧宿主不回该字段时的兜底 —— 路由对每个请求过的分区
 *     要么回一条清单、要么计入失败，因此「没回来 = 失败」，与改造前行为完全一致。
 * 两者取并集（宿主正确时二者等价，故不会多报），保持 `requested` 顺序；
 * `requested` 之外的 id 一律忽略（不越批标记）。
 *
 * 放在 API 层而非组件里：这是「解析响应」的纯逻辑，可 node 单测；React 壳只调用
 * （AGENTS.md：禁止在 React 组件里写可测试业务逻辑）。
 */
export function resolveFailedSections(
  requested: readonly SectionId[],
  response: Pick<ExportPreviewResponse, 'sections' | 'failedSections'>,
): SectionId[] {
  const derived = failedSectionsFromResponse(requested, response.sections.map((s) => s.section));
  const precise = response.failedSections;
  if (precise === undefined) return derived;
  const named = new Set(precise);
  return requested.filter((s) => derived.includes(s) || named.has(s));
}

/** execute 端点请求体（对齐 ImportWizard.execute 的 opts） */
export interface ExecutePayload {
  zipPath: string;
  plan: ImportPlan;
  opts: {
    /** 安全阀：非 true 拒绝执行（core ImportNotConfirmedError） */
    confirm: boolean;
    /** 秘密补录值（仅内存，经 HTTPS 传输，Host 端不落盘） */
    secretInputs: Record<string, string>;
    /** true=任一项失败整体回滚（场景 E）；false=单项失败继续 */
    rollbackOnError: boolean;
    /** 加密备份的解密密码（仅内存；加密备份必须提供，core 拒绝无密码导入） */
    decryptPassword?: string;
    /** 会话格式处置（T1；abort 时若计划含本机读不了的会话则拒绝执行，零写入） */
    sessionFormatDisposition?: SessionFormatDisposition;
  };
}

/** decrypt-archive 端点响应：解锁整体加密容器后返回明文 ZIP 路径 + 解密覆盖的凭据 ref 名（非值） */
export interface DecryptArchiveResponse {
  zipPath: string;
  /** 解密覆盖的凭据 ref 名（非值）；UI 据此从补录阶段剔除已恢复项 */
  refs: string[];
}

/**
 * 路由族常量与请求封装的**唯一来源**都在 `common/` 下（W4 收敛）：
 *  - 路由常量 → `common/routes.ts`；
 *  - `readJson` / `getJson` / `postJson`（超时 + 取消）与 `ConfigManagerApiError` → `common/http.ts`。
 * 此处重导出，保持既有导入面不变（`import { CONFIG_MANAGER_API } from '../client/api.ts'` 等）。
 */
export { CONFIG_MANAGER_API };
export { ConfigManagerApiError } from './common/infra/http.ts';

/** 长操作请求选项（15 分钟 = LONG_REQUEST_TIMEOUT_MS；超时文案走默认键 `error.requestTimeout`，导出族另有专属键）。 */
const LONG_OPTS: RequestOptions = { timeoutMs: LONG_REQUEST_TIMEOUT_MS };

/** 原生目录选择器：宿主侧 10 分钟上限，这里留出传输余量。 */
const NATIVE_PICK_OPTS: RequestOptions = { timeoutMs: 11 * 60 * 1000 };

/** query-string 辅助（跳过 undefined/空串，与 dsh-ssh 一致） */
function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text === '' ? '' : '?' + text;
}

/** 浏览器 File System Access API 的最小表面（非全部 lib.dom 版本都有） */
interface WindowWithFileSystemAccess {
  showSaveFilePicker?: (options: { suggestedName?: string }) => Promise<{
    createWritable: () => Promise<{ write: (data: Uint8Array) => Promise<void>; close: () => Promise<void> }>;
  }>;
}

/** 导出下载结果（流式落盘或内存 Blob 兜底） */
export interface DownloadResult {
  blob?: Blob;
  filename: string;
  streamed: boolean;
  bytes: number;
}

/** 下载选项：saveDialog=true 才弹系统保存对话框（需用户手势）；缺省自动下载到浏览器下载目录 */
export interface DownloadOptions {
  saveDialog?: boolean;
}

/** 用 Blob URL + <a download> 触发浏览器静默下载到默认下载目录（无需用户手势/另存为对话框）。 */
function triggerBlobDownload(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  // 稍后释放 URL：立即 revoke 可能让部分浏览器来不及开始下载
  setTimeout(() => { URL.revokeObjectURL(url) }, 15_000)
}

/**
 * DSH 宿主自带目录选择器的结果。
 *  - `ok`：用户选中（`path` 非空）；
 *  - `canceled`：用户点了取消，调用方静默收手；
 *  - `unavailable`：宿主没有这个能力（非桌面宿主 / 版本较旧 / 调用抛错），调用方回落下一层。
 */
export type DshPickResult = { ok: true; path: string } | { ok: false; reason: 'canceled' | 'unavailable' }

/**
 * Config Manager 浏览器半的唯一数据入口。
 * 同时实现 `ExportPort`（export-flow 用）与 `ImportPort`（import-wizard 用）。
 */
export class ConfigManagerApi {
  /**
   * 加密备份密码（仅内存，默认 null = 不加密）。ExportView 在 run 前设置。
   * 三态：null = 不加密（绝不沿用已存密码）；'' = 勾了加密但留空（宿主沿用已保存密码）；
   * 非空 = 本次输入（export 请求体携带给 Host 半做 AES-256-GCM 加密，并自动写进本机凭据槽位）。
   * 绝不写入 manifest / sessionStorage / localStorage。
   */
  exportPassword: string | null = null
  /** 客户端展示层翻译器（zh 源 / en 镜像，见 ui/i18n.ts）。 */
  readonly t: UiT
  /**
   * DSH 自带目录选择器（桌面壳全局 `__DSH_DIRECTORY_PICKER__.pick` 或客户端服务 `ctx.get('uiWorkspace').pickDirectory`），
   * 由 `apply(ctx)` 注入的**惰取** thunk（解析顺序见 `import/dsh-directory-pick.ts`）。
   * 宿主没提供该能力时保持 `undefined`。
   */
  private readonly dshDirectoryPicker: (() => Promise<string | null>) | undefined

  constructor(t: UiT, dshDirectoryPicker?: () => Promise<string | null>) {
    this.t = t
    this.dshDirectoryPicker = dshDirectoryPicker
  }

  // ------------------------------------------------------------- status
  /** 健康/版本检查（主页横幅：插件版本 / DSH 版本 / 平台） */
  async status(): Promise<ServiceStatus> {
    return getJson<ServiceStatus>(CONFIG_MANAGER_API.status, this.t);
  }

  // ------------------------------------------------------- export-preview
  /**
   * 只读清单（不落盘 ZIP）：分区 + 可勾选单元 + 估算大小。
   * `only` 缺省 = 推荐分区；内容选择器按「已勾选分区」与「展开/勾选某分区」分批调用，
   * 避免为了打开选择器就把 sessions 全量读一遍。
   */
  async exportPreview(only?: SectionId[], persistedSelections?: readonly string[]): Promise<ExportPreviewResponse> {
    // 预览要逐分区问 adapter（大 home 上可能不慢但也不是纯 K/V 读）：长操作档位。
    const body: { only?: SectionId[]; persistedSelections?: readonly string[] } = {};
    if (only !== undefined) body.only = only;
    if (persistedSelections !== undefined && persistedSelections.length > 0) {
      body.persistedSelections = persistedSelections;
    }
    return postJson<ExportPreviewResponse>(CONFIG_MANAGER_API.exportPreview, body, this.t, LONG_OPTS);
  }

  // ------------------------------------------------------------- export
  /**
   * ExportPort.export：调用 Host 侧导出编排（core Exporter）。加密密码随请求体传输（仅内存）。
   * 带 15 分钟超时（LONG_REQUEST_TIMEOUT_MS，AbortController 在 common/http.ts）：宿主若卡死，客户端得到明确错误而不是永远停在进度条。
   *
   * 跨重启记忆（exportPassword 的三态约定，由 ExportView 设置）：
   *  - `null`      = 不加密：请求不带 password、不带 encrypt —— 宿主绝不沿用已存密码；
   *  - `''`        = 勾了加密但留空：请求带 `encrypt: true` —— 宿主沿用已保存的导出密码（值不回传）；
   *  - 非空字符串  = 本次输入：随请求体传输，宿主自动写进本机凭据库（下次留空即沿用）。
   */
  async export(options: ExportOptions): Promise<ExportResponse> {
    const body: ExportOptions & { password?: string; savePassword?: boolean; encrypt?: boolean } = {
      ...options,
      password: this.exportPassword ?? undefined,
      // 勾了加密但留空：显式下发加密意图（'' 与 null 必须区分，否则不加密的导出会被误加密）
      ...(this.exportPassword === '' ? { encrypt: true } : {}),
      // 有输入才让宿主记住（空值绝不覆盖已保存的密码）
      ...(this.exportPassword !== null && this.exportPassword !== '' ? { savePassword: true } : {}),
    };
    // 长操作（15 分钟）：超时文案沿用 error.exportTimeout（分钟插值），与改造前一致。
    return postJson<ExportResponse>(CONFIG_MANAGER_API.export, body, this.t, {
      timeoutMs: LONG_REQUEST_TIMEOUT_MS,
      timeoutKey: 'error.exportTimeout',
    });
  }

  /**
   * 清除已保存的导出备份密码（本机凭据库；幂等）。
   * POST /export 只带 `clearSavedExportPassword: true`：宿主解除记忆后立即返回，不启动导出。
   */
  async clearSavedExportPassword(): Promise<{ ok: boolean }> {
    return postJson<{ ok: boolean }>(CONFIG_MANAGER_API.export, { clearSavedExportPassword: true }, this.t);
  }

  /**
   * 把导出的 ZIP 下载到本机。
   * - 默认（saveDialog 缺省/false）：读取为 Blob 后用 <a download> 触发浏览器
   *   静默下载到「下载」目录，无需用户额外操作（导出完成即可自动调用）；
   * - saveDialog: true：优先 File System Access API 流式落盘（不占整文件内存），
   *   用户可在系统保存对话框中选择位置；不可用/取消时回退 Blob 下载。
   *
   * 请求本身走 `common/http.ts` 的 `openStream`（唯一封装）：headers 阶段有超时，
   * 正文阶段是**空闲超时**（每读一块数据重置）——宿主卡死时下载明确失败而非永久转圈。
   */
  async download(
    zipPath: string,
    opts?: DownloadOptions,
    onProgress?: (received: number, total: number) => void,
  ): Promise<DownloadResult> {
    const stream = await openStream(CONFIG_MANAGER_API.download + query({ path: zipPath }), this.t);
    try {
      return await this.saveDownloaded(stream, zipPath, opts, onProgress);
    } catch (err) {
      throw stream.mapTimeout(err);
    } finally {
      stream.close();
    }
  }

  /** 读取流式下载响应并落盘（流式写优先；不可用时 Blob + <a download> 兜底）。 */
  private async saveDownloaded(
    stream: StreamHandle,
    zipPath: string,
    opts?: DownloadOptions,
    onProgress?: (received: number, total: number) => void,
  ): Promise<DownloadResult> {
    const response = stream.response;
    if (!response.ok || response.body === null) {
      const text = await response.text().catch(() => '');
      throw new ConfigManagerApiError(text !== '' ? text : this.t('error.downloadFailed', { status: String(response.status) }));
    }
    const total = Number(response.headers.get('content-length') ?? '0');
    const disposition = response.headers.get('content-disposition') ?? '';
    const match = /filename="([^"]+)"/.exec(disposition);
    const filename = match?.[1] ?? zipPath.split(/[\\/]/).pop() ?? 'dsh-config.zip';
    const reader = response.body.getReader();
    const usePicker =
      opts?.saveDialog === true
      && typeof window !== 'undefined'
      && (window as WindowWithFileSystemAccess).showSaveFilePicker !== undefined;
    let writable: { write: (data: Uint8Array) => Promise<void>; close: () => Promise<void> } | undefined;
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;
    if (usePicker) {
      // 用户在系统保存对话框里的停留不计入空闲超时（交互不是「宿主无响应」）。
      stream.pause();
      try {
        const picker = (window as WindowWithFileSystemAccess).showSaveFilePicker!;
        const handle = await picker.call(window, { suggestedName: filename });
        writable = await handle.createWritable();
      } catch {
        // 用户取消保存对话框或 API 不可用：回退内存 Blob + <a download>。
        writable = undefined;
      } finally {
        stream.resume();
      }
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (writable !== undefined) {
        await writable.write(value as Uint8Array);
      } else {
        chunks.push(value as Uint8Array<ArrayBuffer>);
      }
      received += value.length;
      stream.keepAlive();
      onProgress?.(received, total);
    }
    if (writable !== undefined) {
      await writable.close();
      return {
        blob: undefined,
        filename,
        streamed: true,
        bytes: received,
      };
    }
    // 默认路径：<a download> 静默下载到浏览器「下载」目录
    const blob = new Blob(chunks);
    triggerBlobDownload(blob, filename);
    return {
      blob,
      filename,
      streamed: false,
      bytes: received,
    };
  }

  // ------------------------------------------------------------- import
  /** 上传用户选择的 ZIP 到 Host 受控临时目录，返回可引用的 zipPath（dsh-ssh 同款原始字节上传） */
  async upload(file: File, opts?: UploadOptions): Promise<UploadResponse> {
    // 上传大 ZIP 可能较慢：长操作档位（15 分钟）；传入 onProgress 时走 XHR 上报真实字节进度。
    return uploadBinary<UploadResponse>(
      CONFIG_MANAGER_API.upload + query({ name: file.name }),
      file,
      this.t,
      { ...LONG_OPTS, ...opts },
    );
  }

  /**
   * ImportPort.analyzeImport：零写入分析（校验/兼容性/差异/路径/秘密检测）。
   *
   * `opts.decryptPassword`（仅内存）：提供即让宿主解开 secrets.enc，把
   * `analysis.credentials`（仅 ref 名）一并回传（issue #39 Feature 2）——
   * 客户端不必自己解析 .credentials.yaml。不传 = refs 为空数组。
   */
  async analyzeImport(zipPath: string, opts: { decryptPassword?: string } = {}): Promise<ImportAnalysisPortResult> {
    return postJson<ImportAnalysisPortResult>(
      CONFIG_MANAGER_API.analyze,
      {
        zipPath,
        ...(opts.decryptPassword !== undefined && opts.decryptPassword !== ''
          ? { decryptPassword: opts.decryptPassword }
          : {}),
      },
      this.t,
      LONG_OPTS,
    );
  }

  /**
   * ImportPort.createImportPlan：用用户决策（冲突/路径映射/策略）生成最终计划（Dry Run 零写入）。
   * `opts.decryptPassword`（仅内存）：加密备份必须与 /analyze、/execute 传同一个密码，
   * 让计划包含「归档里带值的凭据」——否则导入时这些值不会被写回。
   */
  async createImportPlan(
    zipPath: string,
    decisions: ImportDecisions,
    opts: { decryptPassword?: string; sessionFormatDisposition?: SessionFormatDisposition } = {},
  ): Promise<ImportPlan> {
    return postJson<ImportPlan>(
      CONFIG_MANAGER_API.plan,
      {
        zipPath,
        decisions,
        ...(opts.decryptPassword !== undefined && opts.decryptPassword !== ''
          ? { decryptPassword: opts.decryptPassword }
          : {}),
        // T1 处置：缺省由宿主决定（插件配置项 → abort）。只有调用方显式给了才下发，
        // 这样旧客户端（不带该字段）的语义完全不变。
        ...(opts.sessionFormatDisposition !== undefined
          ? { sessionFormatDisposition: opts.sessionFormatDisposition }
          : {}),
      },
      this.t,
      LONG_OPTS,
    );
  }

  /**
   * 列出一层本机目录（只读；路径映射「选本机路径」弹窗的数据源）。
   * `target` 缺省或空串 = 「此电脑」根列表（Windows 盘符 / POSIX `/`）。
   * 失败不抛异常：宿主回 `error: 'not-found'|'denied'|'failed'|'not-absolute'`，弹窗照常可用。
   */
  async browsePath(target?: string): Promise<BrowseResult> {
    const suffix = target === undefined || target === '' ? '' : query({ path: target });
    return getJson<BrowseResult>(CONFIG_MANAGER_API.pathBrowse + suffix, this.t);
  }

  /**
   * 弹**系统原生**目录选择器（同一端点的 POST 形态）。
   *
   * 用户可能在系统对话框里逛几分钟，所以超时必须远大于常规请求：内核侧 10 分钟兜底，这里再加一道。
   * 回 `reason: 'unsupported' | 'failed'` 时调用方回落到内置目录浏览器，不当错误处理。
   */
  async pickNativePath(startPath?: string, title?: string): Promise<NativePickResult> {
    const body: Record<string, string> = {};
    if (startPath !== undefined && startPath !== '') body.startPath = startPath;
    if (title !== undefined && title !== '') body.title = title;
    return postJson<NativePickResult>(CONFIG_MANAGER_API.pathBrowse, body, this.t, NATIVE_PICK_OPTS);
  }

  /**
   * 复用 **DSH 宿主自带**的原生目录选择器（就是「选择工作区目录」那个窗口）。
   *
   * 比插件自己起系统对话框更稳：窗口由 DSH 主进程弹，跟着宿主走，不受插件宿主的进程形态限制。
   * 完全不设客户端超时 —— 用户可能在原生窗口里逛几分钟，宿主侧 `host.pickDirectory` 也是 caller-signal-only。
   * 宿主没有该能力或调用抛错一律归成 `unavailable`，由调用方回落插件自己的原生对话框，不当错误处理。
   */
  async pickDshPath(): Promise<DshPickResult> {
    if (this.dshDirectoryPicker === undefined) return { ok: false, reason: 'unavailable' }
    try {
      const path = await this.dshDirectoryPicker()
      return typeof path === 'string' && path !== '' ? { ok: true, path } : { ok: false, reason: 'canceled' }
    } catch {
      return { ok: false, reason: 'unavailable' }
    }
  }

  /**
   * ImportPort.decryptArchive：解锁整体加密备份容器 → 明文 ZIP 路径 + 解密覆盖的凭据 ref 名。
   * 有输入时带 `savePassword: true`：宿主把值写进本机凭据库（导入页跨重启记忆，留空即沿用）；
   * 留空 = 宿主沿用已保存密码（值只在宿主内，响应只回 ref 名）。
   */
  async decryptArchive(zipPath: string, password: string): Promise<DecryptArchiveResponse> {
    return postJson<DecryptArchiveResponse>(
      CONFIG_MANAGER_API.decryptArchive,
      { zipPath, password, ...(password !== '' ? { savePassword: true } : {}) },
      this.t,
      LONG_OPTS,
    );
  }

  /** 清除已保存的导入备份密码（本机凭据库；幂等）。POST /decrypt-archive 只带清除标记，不涉及任何包路径。 */
  async clearSavedImportPassword(): Promise<{ ok: boolean }> {
    return postJson<{ ok: boolean }>(CONFIG_MANAGER_API.decryptArchive, { clearSavedImportPassword: true }, this.t);
  }

  /** ImportPort.executeImportPlan：快照→分阶段 apply→validate→commit/rollback */
  async executeImportPlan(
    zipPath: string,
    plan: ImportPlan,
    opts: {
      confirm: boolean
      secretInputs?: Record<string, string>
      rollbackOnError: boolean
      decryptPassword?: string
      sessionFormatDisposition?: SessionFormatDisposition
    },
  ): Promise<ImportResult & { runId: string }> {
    const payload: ExecutePayload = {
      zipPath,
      plan,
      opts: {
        confirm: opts.confirm,
        secretInputs: opts.secretInputs ?? {},
        rollbackOnError: opts.rollbackOnError,
        decryptPassword: opts.decryptPassword,
        sessionFormatDisposition: opts.sessionFormatDisposition,
      },
    };
    return postJson<ImportResult & { runId: string }>(CONFIG_MANAGER_API.execute, payload, this.t, LONG_OPTS);
  }

  // ------------------------------------------------------------- run 进度
  /**
   * m1：查询单个 run 的实时状态（执行中轮询 / 刷新恢复用；404 = 已过保留期或不存在）。
   *
   * 超时用**普通档位**（30s）：`run-store.pollRun` 只在 promise 拒绝时才走 `applyGone`
   * （把 run 判为「已结束/不可恢复」并停止轮询），所以这里必须**有界**但不能过短 ——
   * 宿主事件循环被大操作短暂占住时，误报的代价（丢掉进度跟踪）高于晚 30 秒收敛。
   */
  async progress(runId: string): Promise<RunState> {
    return getJson<RunState>(CONFIG_MANAGER_API.progress + query({ runId }), this.t);
  }

  /** m1：列出当前活跃（running）的 run（刷新后重新订阅进行中任务的入口；超时同上）。 */
  async runs(): Promise<RunState[]> {
    return getJson<RunState[]>(CONFIG_MANAGER_API.runs, this.t);
  }

  /** 导入中「跳过当前插件」：宿主 abort 当前计划项的中止控制器（kill 子进程 + 清半装状态）。
   * 404 = run 不在执行（已完成/无进行中导入）。 */
  async skipExecute(runId: string): Promise<{ skipped: boolean }> {
    return postJson<{ skipped: boolean }>(CONFIG_MANAGER_API.skipExecute, { runId }, this.t, LONG_OPTS);
  }

  /**
   * 运行中心：列出最近的 run（含刚结束的；终态受宿主保留期约束，**不是**持久审计）。
   * 一次拿全「进行中 + 刚结束」，避免运行中心同时开两条轮询链。
   */
  async runsRecent(): Promise<RunState[]> {
    return getJson<RunState[]>(CONFIG_MANAGER_API.runs + query({ scope: 'recent' }), this.t);
  }

  /**
   * 运行中心：请求终止。协作式取消 —— 宿主在**计划项边界**暂停并把 run 置为「待决策」，
   * 由 decideRunCancel 回传处置方式。409 = 该任务类型没有安全点（目前只有导入支持）。
   */
  async cancelRun(runId: string): Promise<{ requested: boolean }> {
    return postJson<{ requested: boolean }>(CONFIG_MANAGER_API.runsCancel, { runId }, this.t, LONG_OPTS);
  }

  /** 运行中心：把「回滚 / 保留已应用项」的选择回传给停在安全点的引擎。 */
  async decideRunCancel(runId: string, decision: 'rollback' | 'keep'): Promise<{ accepted: boolean }> {
    return postJson<{ accepted: boolean }>(CONFIG_MANAGER_API.runsCancelDecision, { runId, decision }, this.t, LONG_OPTS);
  }

  // ------------------------------------------------- P1-⑦/P2-⑬ 备份内容查看 / 差异对比
  /** 「查看备份内容」：对 exports 目录内的备份文件做只读分析（reuse /analyze，零写入）。
   *  返回分析 + 与当前配置的差异计划摘要（"装/导这个备份会动你什么"）。 */
  async inspectBackup(zipPath: string): Promise<BackupInspectResult> {
    // 1) 只读分析（分区清单 / 兼容性 / 路径 / 密钥数）
    const analysis = await this.analyzeImport(zipPath);
    // 2) 差异计划（merge 策略，零写入）：将更新的项 / 已一致的项 / 冲突等。
    //    这里显式用 **'guide'** 处置：本方法只做**只读查看**（零写入），没有、也不该有
    //    「中止 / 跳过 / 引导」的决策界面；若沿用缺省 abort，用户连「看看这个备份里有什么」
    //    都会被 409 挡住（T1 的阻断只应发生在真正要写盘的导入/同步路径上）。
    const plan = await this.createImportPlan(zipPath, {
      strategy: 'merge',
      resolutions: {},
      pathMappings: [],
    }, { sessionFormatDisposition: 'guide' });
    return { analysis, plan };
  }
}
