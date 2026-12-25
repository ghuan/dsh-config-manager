/**
 * m2: 模块级 run/UI store —— dsh-sync-lite 浏览器半的状态中枢。
 *
 * 解决的问题（验收 m2-state / m2-refresh / m2-resume）：
 *  - 切 tab / 关面板重开：模块级单例存活于当前 JS 上下文，ExportFlow /
 *    ImportWizard 控制器实例与 UI 状态**不重建**（m2-state）；
 *  - 页面刷新：非敏感状态经 sessionStorage（键 dsh.cfgMgr.state.v1）
 *    序列化/反序列化恢复（m2-refresh）；敏感字段
 *    password / passwordConfirm / secretInputs **只存在内存**，序列化白名单
 *    显式剔除 —— 刷新后自动清空，secrets 阶段要求重输；
 *  - 进行中 run：视图挂载时经 GET /runs 找回活跃 runId，轮询 GET /progress
 *    直到完成/失败，把 RunState.result 回填到 store（m2-resume）。服务端在
 *    刷新/关面板期间继续执行，本 store 只负责重新订阅进度。
 *
 * 低频面板（同步）同样把非敏感 UI 状态镜像进这里：
 *  - ConfigManagerSection 的「当前打开面板」（panel）持久化，刷新后回到原 tab；
 *  - 同步面板把自身状态切片（toSyncStoreSlice）镜像进 store —— 模块级单例保证
 *    「切 tab 不丢」，sessionStorage 白名单保证「刷新恢复」；同步凭据（token /
 *    webdav 密码 / 加密与解密密码）仅内存，由 toPersistedState 硬性剔除，刷新后清空。
 *
 * 控制器 rehydrate 说明：ImportWizard 没有公开的 hydrate 入口（m2 约束为只改
 * src/client/、不动 src/ui/），刷新恢复需要把持久化的非敏感快照写回控制器
 * 私有字段。writeWizardSnapshot() 是唯一的受控访问点：类型层 private 只是
 * 编译期约束（运行时是普通属性），所有写入值都来自序列化白名单（已剔除
 * 密码/密钥/secretInputs），且只在 load / hydrate / resume-settle 时调用。
 *
 * 安全约束：
 *  - toPersistedState() 用解构白名单剔除敏感字段，即使未来往 LiveState 加字段，
 *    未显式放行也不会落入 sessionStorage；
 *  - runId 为 32-hex 不可猜标识，可安全持久化（/runs + /progress 的查询键）。
 *
 * dsh-sync-lite 瘦身版：只剩 导出 / 导入 / 同步 三页所需状态。原 Market /
 * Profiles（环境）/ Snapshots / Recovery / Library 切片连同「备份调度草稿」
 * 与「恢复写槽记账」一并移除（对应宿主功能已裁剪）。
 */
import { ConflictCollector } from '../ui/conflict-view.ts'
import { effectiveImportPlan, type ImportSelectionState } from '../ui/selection-model.ts'
import { DEFAULT_CATEGORIES, ExportFlow } from '../ui/export-flow.ts'
import type { ExportRunResult } from '../ui/export-flow.ts'
import { ImportWizard } from '../ui/import-wizard.ts'
import {
  DEFAULT_SESSION_FORMAT_DISPOSITION,
  parseSessionFormatDisposition,
  type SessionFormatDisposition,
} from '../ui/session-format-disposition.ts'
import { renderExportReport } from '../ui/report.ts'
// 模块级单例没有「调用方」可以传 UiT：直接用**活**翻译器（随 DSH 语言变化，非 zh 一律 en）。
// 此前这里的提示文案是硬编码中文，英文界面下原样透出。
import { liveUiT } from '../ui/i18n.ts'
import type { FlowPhase } from '../ui/flow.ts'
import type { ImportStep } from '../ui/types.ts'
import { isQuickRecommended } from '../ui/types.ts'
import type { RunProgress } from './common/feedback/progress-view.ts'
import { mapRunProgress } from './common/feedback/run-progress.ts'
import type {
  GlobalConflictStrategy, ImportAnalysis, ImportDecisions, ImportPlan, ImportResult,
  ItemResolution, PathMapping,
} from '../core/types.ts'
import type { RunKind, RunState } from '../core/run-registry.ts'
import type { Manifest, SectionId } from '../schema/types.ts'
import { SECTION_IDS } from '../schema/config.ts'
import type { ConfigManagerApi } from './api.ts'
// 推送/拉取报告与预览视图统一从 sync-api 取：预览的 remoteSnapshotCount 可缺（未知 ≠ 0，ADV2-B-2）
import type { SyncPullReport, SyncPushPreviewView, SyncPushReport, SyncStartResponse } from './sync/sync-api.ts'
import type { ChannelSyncState, SyncChannel } from './sync/sync-view.ts'
import { channelMapOf, DEFAULT_SYNC_SESSIONS_LIMIT, defaultChannelSyncState } from './sync/sync-view.ts'
import { isRecord } from '../utils/guards.ts'
import type { SyncConflictResolution } from './sync/sync-view.ts'

/* ---------------------------------------------------------------- 基础类型 */

/**
 * 一级页面（瘦身版）：导出 / 导入 / 同步。
 *
 * 旧载荷（home/library/sync/environment 等四个页面模型与更早的一切旧值）由
 * parsePersistedState 的映射表迁到这三个值（认不出的值一律落导出页）。
 */
export type PanelId = 'export' | 'import' | 'sync'

/**
 * 流程任务层：导出/导入这两个**多阶段向导**不再占二级页签，
 * 由内容区上的侧滑面板承载；「运行中心」（runs）是只读视图，同样并入该面板。
 */
export type TaskKind = 'export' | 'import' | 'runs'

export interface TaskState {
  kind: TaskKind
  /** 发起它的页面：面板只在 `panel === origin` 时渲染（切走收起、切回续做） */
  origin: PanelId
  /** 可选入参（保留给未来的任务载荷；当前三个 kind 都不用） */
  payload?: unknown
}

/** 存储抽象（浏览器 sessionStorage / 测试 mock / 无存储）。 */
export interface StoreStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** sessionStorage 键。 */
export const STATE_KEY = 'dsh.cfgMgr.state.v1'

/** 高频进度 patch 的落盘合并窗口（ms）：轮询每 500ms 一次，合并到 1s 一次。 */
const SAVE_DEBOUNCE_MS = 1000

/**
 * 导出页的初始勾选 = **推荐分区**（可迁移、非设备专属），之后由内容选择器调整。
 * 判据与 ExportFlow.quickSelection() 共用同一个 isQuickRecommended —— 一处规则，两个调用点。
 */
export function defaultExportSelection(): SectionId[] {
  return DEFAULT_CATEGORIES
    .filter(isQuickRecommended)
    .map((c) => c.id)
}

/** 上次导出勾选的记忆键（localStorage，跨重启；分区 id + 条目排除表 + 密钥/加密开关布尔 + 文件名/备注。密码绝不入内）。 */
const EXPORT_SELECTION_STORAGE_KEY = 'dsh-sync-lite:export-selection:v1';

/** 读取上次确认的导出偏好；无记录 / 形状不符 / 分区 id 全部失效 → null（回落推荐分区 + 开关全关）。 */
function loadPersistedExportSelection(): {
  selection: SectionId[];
  excludedUnits: string[];
  includeSecrets?: boolean;
  encrypt?: boolean;
  fileName?: string;
  note?: string;
} | null {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(EXPORT_SELECTION_STORAGE_KEY);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as { sections?: unknown; excludedUnits?: unknown; includeSecrets?: unknown; encrypt?: unknown; fileName?: unknown; note?: unknown };
    if (!Array.isArray(parsed.sections) || !parsed.sections.every((s) => typeof s === 'string')) return null;
    const excluded = Array.isArray(parsed.excludedUnits) && (parsed.excludedUnits as unknown[]).every((x) => typeof x === 'string')
      ? parsed.excludedUnits as string[]
      : [];
    const known = new Set<string>(SECTION_IDS as readonly string[]);
    const sections = (parsed.sections as string[]).filter((s) => known.has(s)) as SectionId[];
    if (sections.length === 0) return null;
    return {
      selection: sections,
      excludedUnits: excluded,
      includeSecrets: parsed.includeSecrets === true ? true : undefined,
      encrypt: parsed.encrypt === true ? true : undefined,
      // 文件名/备注是非敏感表单字段（与 sessionStorage 白名单同一口径），形状非法 → 不恢复（回落空串）
      fileName: typeof parsed.fileName === 'string' ? parsed.fileName : undefined,
      note: typeof parsed.note === 'string' ? parsed.note : undefined,
    };
  } catch {
    return null;
  }
}

function savePersistedExportSelection(state: { selection: SectionId[]; excludedUnits: string[]; includeSecrets: boolean; encrypt: boolean; fileName: string; note: string }): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(EXPORT_SELECTION_STORAGE_KEY, JSON.stringify({
      sections: state.selection,
      excludedUnits: state.excludedUnits,
      includeSecrets: state.includeSecrets,
      encrypt: state.encrypt,
      fileName: state.fileName,
      note: state.note,
    }));
  } catch { /* 存储满 / 隐私模式：记忆失败不影响功能 */ }
}

/* ------------------------------------------------------ 同步面板切片 */

/**
 * 同步面板的运行时切片 = 非敏感 UI 状态 + 仅内存的敏感字段。
 * 组件（SyncSettingsView）把自身状态镜像进这里：模块级单例保证「切 tab 不丢」，
 * sessionStorage 白名单保证「刷新恢复」；敏感字段（token/webdav 密码/加密与解密密码）
 * 由 toPersistedState 硬性剔除，刷新后清空、要求重输。
 *
 * 各通道独立的设置（同步模式、加密、快照）放在 byChannel 内，互不干扰；
 * push/pull 报告与差异确认会话等瞬态结果保持全局（作用于当前操作通道）。
 */
export interface SyncStoreSlice {
  channel: SyncChannel
  repoUrl: string
  /** git 通道：仓库内子目录前缀（空 = 仓库根；非敏感，随切片持久化） */
  gitSubdir: string
  /** git 通道：仓库分支（空 = 自动；非敏感，随切片持久化） */
  gitBranch: string
  /** 仅内存：成功后清空（已写入 DSH credentials），绝不持久化/回显 */
  token: string
  webdavUrl: string
  webdavUsername: string
  /** 仅内存：成功后清空，绝不持久化/回显 */
  webdavPassword: string
  /**
   * **每条通道**各自独立的设置状态（同步模式、加密、快照）。
   *
   * 键集合从 `SYNC_CHANNELS` 派生（`SyncChannel` 类型 + `channelMapOf` 构造）。
   */
  byChannel: Record<SyncChannel, ChannelSyncState>
  /**
   * 进行中的同步操作（瞬态：切 tab 由模块级单例保留 → 切回仍显示进行中；
   * 刷新时被白名单剔除 → 回复空闲，异步请求结果经 /runs 等宿主侧恢复）。
   */
  busy: SyncBusyState
  /** 「保存配置」进行中（瞬态；同 busy 语义） */
  savingConfig: boolean
  pushReport: SyncPushReport | null
  pullReport: SyncPullReport | null
  /** P0-②：push 前只读预览弹窗（preview 结果 + 打开状态；非敏感，切 tab/刷新不丢） */
  pushPreview: { preview: SyncPushPreviewView | null; open: boolean }
  /** 一键同步差异确认会话（items 供 UI 逐项确认；宿主侧 30 分钟 TTL 内存登记） */
  confirmSession: SyncStartResponse | null
  /** 一键同步差异确认的逐项决策（adopted/resolution；非敏感，与 confirmSession 生命周期绑定——切 tab/刷新不丢，刷新后会话仍在可恢复决策） */
  confirmDecisions: SyncConfirmDecisions | null
  /** 失败是否整体回滚（缺省 true = 既有行为；非敏感、随切片持久化）：关掉后失败项之外**已干净落地的**
   * 分区被保留（引擎 `settleApplyOutcome(partialEnabled)`），否则用户每轮都被整批回滚、永远同步不完。 */
  rollbackOnError: boolean
  /** 最近一次一键同步执行结果（回滚入口） */
  lastRestoreId: string | null
  /** 已 redact 的错误文本 */
  error: string | null
  loadError: string | null
}

/** 同步视图的进行中操作标记（与 SyncUiState.busy 同形状；`retry` = 只有「未落地重试」在飞，语义上**不是**一键同步；无 busy 时为空闲）。 */
export type SyncBusyState = 'sync' | 'push' | 'pull' | 'rollback' | 'retry' | null

/**
 * 一键同步差异确认的单条决策（非敏感；resolution 仅在 Conflict 项已解决时存在）。
 * 与 SyncConfirmView 的 ItemState 同构（resolution 序列化为 SyncConflictResolution 字符串）。
 */
export type SyncConfirmDecision = { adopted: boolean; resolution?: SyncConflictResolution }

/** 一键同步差异确认的逐项决策表（itemId → 决策；null = 无进行中的确认会话决策）。 */
export type SyncConfirmDecisions = Record<string, SyncConfirmDecision>

/**
 * 单通道状态的持久化切片 = 运行时剔除密码类敏感字段（安全关键，白名单单一出口）。
 *
 * encryptPasswordSaved / decryptPasswordSaved 同样剔除：它们是**宿主凭据库的投影**，
 * 只由 /sync/status 回填。落盘会在用户从别处删除密码后留下一个「已保存」的假象。
 */
export type PersistedChannelSyncState = Omit<
  ChannelSyncState,
  | 'encryptPassword' | 'encryptPasswordConfirm' | 'decryptPassword' | 'encryptPasswordSaved' | 'decryptPasswordSaved'
  // issue #59：读失败诊断是远端**当下**的状态，不是用户配置 —— 不落盘（下次 list 重新得到）
  | 'unreadableSnapshots'
  // v2 时间线已随 v2 引擎移除（防御性 Omit 保留：旧载荷不带该字段）
  | 'v2Snapshots'
>

/** 同步面板的持久化切片 = 运行时切片剔除敏感字段（顶层凭据 + byChannel 密码类）与瞬态字段。 */
export type PersistedSyncState = Omit<SyncStoreSlice, 'token' | 'webdavPassword' | 'busy' | 'savingConfig' | 'byChannel'> & {
  /** 每条通道的持久化状态（键集合同样从 `SyncChannel` 派生 = `SYNC_CHANNELS`） */
  byChannel: Record<SyncChannel, PersistedChannelSyncState>
}

/* ------------------------------------------------- 持久化（非敏感）状态形状 */

/**
 * 导出视图的持久化切片 = 仅「表单配置类」非敏感字段（模式/勾选/安全选项/错误）。
 *
 * 导出结果（result / downloaded）与进行中/进度（running / progress / runId）是
 * **内存切片瞬态**：切 tab / 关面板由模块级单例保留，刷新 / 关闭 DSH 重开后自动
 * 清空 —— 旧导出报告与「已保存到下载目录」提示不残留展示（与 sync 面板 busy 同级）。
 * 不含 password/passwordConfirm（仅内存）。
 */
export interface PersistedExportState {
  /** 勾选的分区（唯一来源；条目级例外见 excludedUnits） */
  selection: SectionId[]
  /**
   * 被排除的**最小可拆单元** id（Phase 1 条目级导出选择）。
   * 稀疏表示：默认全选、只记例外 —— sessions 上千条也不会把 sessionStorage 撑大。
   * 非敏感（只有条目名/包名，不含任何配置值）。
   */
  excludedUnits: string[]
  /** 是否导出真实密钥（凭据值）；勾选时默认联动勾选 encrypt（密钥绝不明文） */
  includeSecrets: boolean
  /** 是否加密备份（独立选项；不导出密钥也可单独加密） */
  encrypt: boolean
  /** 自定义导出文件名（.zip；空 = 宿主自动命名；非敏感表单字段） */
  fileName: string
  /** 导出备注（写入备份列表显示；非敏感） */
  note: string
  /** 错误消息（已 redact 的文本；Error 对象不可 JSON 序列化，统一转字符串） */
  error: string | null
}

/** 导入向导的持久化切片（不含 secretInputs）。 */
export interface PersistedImportState {
  step: ImportStep
  zipPath: string | null
  /** select 步骤已选备份文件名（换选/取消选择的 UI 状态；非敏感） */
  selectedFileName: string | null
  /**
   * select 步骤已选备份文件的**字节数**（`File.size`；非敏感，null = 不知道）。
   *
   * **只用于显示**：不参与任何校验、限额或分支判断（有它没它，流程完全一样）；
   * 渲染必须经 `formatBytes()` 格式化，绝不把裸字节数写给用户看。
   */
  selectedSize: number | null
  /** 上传文件是否为整体加密备份容器（非敏感；UI 据此先进入解密容器阶段再分析） */
  containerEncrypted: boolean
  analysis: ImportAnalysis | null
  plan: ImportPlan | null
  result: ImportResult | null
  rollbackOnError: boolean
  errors: string[]
  /** UI 层流程阶段（wizard.step 之外的页面；见 src/ui/flow.ts） */
  phase: FlowPhase
  conflictStrategy: GlobalConflictStrategy
  conflictResolutions: Record<string, ItemResolution>
  pathMappings: PathMapping[]
  /**
   * 导入侧内容选择（Phase 2）。null = 尚未选择 → 默认全选（与改造前行为一致）。
   * 结构里带 zipPath：换一份备份后旧选择自动失效（见 ui/selection-model 的键控说明）。
   */
  importSelection: ImportSelectionState | null
  /**
   * 会话格式处置开关（T1）：'abort'（缺省，计划阶段阻断）/ 'skip'（这些会话默认不勾选）/
   * 'guide'（不改行为，只给指引）。非敏感的用户决策，跟着导入流程一起持久化。
   */
  sessionFormatDisposition: SessionFormatDisposition
  uploading: boolean
  running: boolean
  progress: RunProgress | null
  error: string | null
  runId: string | null
}

/** 刷新恢复的顶层持久化状态（瘦身版结构版本；旧载荷缺新字段时回退默认）。 */
export interface PersistedState {
  v: 1
  /** 当前页面（旧载荷一律迁移到三页之一） */
  panel: PanelId | null
  export: PersistedExportState
  import: PersistedImportState
  sync: PersistedSyncState
}

/* --------------------------------------- 运行时状态（含仅内存的敏感字段） */

/**
 * 导出运行时状态 = 持久化字段 + 密码字段（仅内存）+ 导出结果/进度瞬态。
 *
 * result / downloaded / running / progress / runId 为「内存切片」：toPersistedState
 * 白名单剔除、applyPersisted 硬性清空 —— 刷新 / 关闭 DSH 重开后不残留；
 * 进行中导出由 m2-resume 从宿主 /runs 重新发现并恢复轮询。
 */
export interface ExportLiveState extends PersistedExportState {
  /** 加密密码（仅内存，绝不写入 sessionStorage；刷新后清空） */
  password: string
  passwordConfirm: string
  /** 导出进行中（内存切片瞬态：切 tab 保留、刷新清空） */
  running: boolean
  /** 导出进度（内存切片瞬态；进行中由 m2-resume 重回填，否则清空） */
  progress: RunProgress | null
  /** 导出结果报告（内存切片瞬态；刷新/关闭 DSH 后清空，不残留展示） */
  result: ExportRunResult | null
  /** 「已保存到下载目录」提示（内存切片瞬态；刷新后清空） */
  downloaded: boolean
  /** 最近一次导出 run id（/runs + /progress 重新订阅用；resume 自 /runs 发现，纯瞬态） */
  runId: string | null
}

/** 导入运行时状态 = 持久化字段 + 仅内存的敏感/实例字段。 */
export interface ImportLiveState extends PersistedImportState {
  /**
   * 「导入到 <目录>」（P4）：包内工作区落点根目录；空串 = 不推导。
   *
   * 仅内存：它是本机路径（可能含用户名），且刷新后重新填一次的成本远低于多一处落盘面。
   */
  workspaceRoot: string
  /** 秘密补录值（仅内存，绝不写入 sessionStorage；刷新后清空、secrets 阶段重输） */
  secretInputs: Record<string, string>
  /** 加密备份的解密密码（仅内存，绝不写入 sessionStorage；刷新后清空、decrypt 阶段重输） */
  decryptPassword: string
  /** 解密验证成功后覆盖的凭据 ref 名（仅内存、非值）；secrets 阶段据此剔除已恢复项 */
  decryptRefs: string[]
  /** 整体加密备份容器已解锁（仅内存；刷新后要求重输密码重新解锁） */
  archiveUnlocked: boolean
  /** 冲突决策收集器实例（仅内存；刷新后由 plan + conflictResolutions 重建） */
  conflictCollector: ConflictCollector | null
  /** 导入中「跳过当前插件」已发送（内存瞬态；runId 变化时清除；UI 据此禁用跳过按钮） */
  skipRequested: boolean
}

/** store 的完整运行时快照（getSnapshot 返回；含敏感字段，仅供组件读取）。 */
export interface StoreState {
  v: 1
  /** 当前页面（瘦身版：export / import / sync；非 null） */
  panel: PanelId
  export: ExportLiveState
  import: ImportLiveState
  sync: SyncStoreSlice
  /**
   * 流程任务层：**不持久化**。
   * 发起它的页面已随刷新销毁，重放一个空白向导只会骗人。
   */
  task: TaskState | null
}

/** patch 的输入形状（浅合并对应切片）。 */
export interface StorePatch {
  panel?: PanelId
  export?: Partial<ExportLiveState>
  import?: Partial<ImportLiveState>
  sync?: Partial<SyncStoreSlice>
  /** 整块替换（`null` 表示关闭面板）；不做 Partial 合并 —— 任务没有「改一半」的语义 */
  task?: TaskState | null
}

/** 向导 step 的类型别名（与 src/ui/types.ts 的 ImportStep 保持一致）。 */
type ImportWizardStep = ImportStep

/* ------------------------------------------------------------- 默认值 */

function defaultExportState(): ExportLiveState {
  const persisted = loadPersistedExportSelection();
  return {
    // 上次确认的导出偏好（localStorage 跨重启记忆：勾选 + 密钥/加密开关 + 文件名/备注；密码绝不记忆）；
    // 无记忆 → 推荐分区默认集 + 开关全关 + 表单留空。
    selection: persisted?.selection ?? defaultExportSelection(),
    excludedUnits: persisted?.excludedUnits ?? [],
    includeSecrets: persisted?.includeSecrets ?? false,
    encrypt: persisted?.encrypt ?? false,
    password: '',
    passwordConfirm: '',
    fileName: persisted?.fileName ?? '',
    note: persisted?.note ?? '',
    running: false,
    progress: null,
    result: null,
    error: null,
    downloaded: false,
    runId: null,
  }
}

function defaultImportState(): ImportLiveState {
  return {
    step: 'select',
    zipPath: null,
    selectedFileName: null,
    selectedSize: null,
    containerEncrypted: false,
    analysis: null,
    plan: null,
    result: null,
    rollbackOnError: true,
    errors: [],
    phase: 'preview',
    conflictStrategy: 'merge',
    conflictResolutions: {},
    pathMappings: [],
    workspaceRoot: '',
    importSelection: null,
    sessionFormatDisposition: DEFAULT_SESSION_FORMAT_DISPOSITION,
    secretInputs: {},
    decryptPassword: '',
    decryptRefs: [],
    archiveUnlocked: false,
    uploading: false,
    running: false,
    progress: null,
    error: null,
    runId: null,
    conflictCollector: null,
    skipRequested: false,
  }
}

function defaultSyncState(): SyncStoreSlice {
  return {
    channel: 'git',
    repoUrl: '',
    gitSubdir: '',
    gitBranch: '',
    token: '',
    webdavUrl: '',
    webdavUsername: '',
    webdavPassword: '',
    byChannel: channelMapOf(() => defaultChannelSyncState()),
    busy: null,
    savingConfig: false,
    pushReport: null,
    pullReport: null,
    pushPreview: { preview: null, open: false },
    confirmSession: null,
    confirmDecisions: null,
    rollbackOnError: true,
    lastRestoreId: null,
    error: null,
    loadError: null,
  }
}

function defaultState(): StoreState {
  return {
    v: 1,
    // 流程任务层默认关闭（不持久化，见 StoreState.task）
    task: null,
    // 瘦身版：默认打开导出页
    panel: 'export',
    export: defaultExportState(),
    import: defaultImportState(),
    sync: defaultSyncState(),
  }
}

/* ------------------------------------------------- 序列化白名单（安全关键） */

/**
 * 从视图状态提取同步切片（结构兼容：传入 SyncUiState 亦可；只保留切片字段，
 * github 流程态/loading 等瞬态不进入切片；busy/savingConfig 为「内存切片」瞬态——
 * 切 tab 由模块级单例保留，刷新时被 toPersistedState 白名单剔除）。组件每次状态
 * 变化后（含异步回调）调用，把非敏感 + 仅内存字段镜像进 store。
 * byChannel 的快照数组复制引用（避免跨切片共享可变数组）。
 */
export function toSyncStoreSlice(s: SyncStoreSlice): SyncStoreSlice {
  return {
    channel: s.channel,
    repoUrl: s.repoUrl,
    gitSubdir: s.gitSubdir,
    gitBranch: s.gitBranch,
    token: s.token,
    webdavUrl: s.webdavUrl,
    webdavUsername: s.webdavUsername,
    webdavPassword: s.webdavPassword,
    // 每条通道都要复制快照数组引用（避免跨切片共享可变数组）；键集合由枚举遍历得来，
    // 加通道时自动覆盖，不需要在这里再补一行。
    byChannel: channelMapOf((ch) => ({ ...s.byChannel[ch], snapshots: [...s.byChannel[ch].snapshots] })),
    busy: s.busy,
    savingConfig: s.savingConfig,
    pushReport: s.pushReport,
    pullReport: s.pullReport,
    pushPreview: s.pushPreview,
    confirmSession: s.confirmSession,
    confirmDecisions: s.confirmDecisions,
    rollbackOnError: s.rollbackOnError,
    lastRestoreId: s.lastRestoreId,
    error: s.error,
    loadError: s.loadError,
  }
}

/* --------------------------------- 落盘投影：默认拒绝 + 显式放行 + 值级脱敏 */

// 值级脱敏的实现已下沉到 run-store-redact.ts（体量棘轮）；这里保持既有导出面。
export { redactPersistedValue } from './run-store-redact.ts'
import { redactPersistedValue } from './run-store-redact.ts'

/**
 * 持久化投影（**默认拒绝、显式放行**）：只有下面**逐字段列出**的字段会落入 sessionStorage。
 *
 * 新增字段**默认不落盘**，要落盘必须在这张清单里显式加一行。
 * 宿主下发的载荷（import 的 plan/analysis/result、sync.confirmSession）
 * 落盘前统一过 `redactPersistedValue()` —— 脱敏不再只是渲染路径的事。
 *
 * 仅内存、绝不落盘：密码类（password/passwordConfirm/secretInputs/decryptPassword/decryptRefs/
 * archiveUnlocked/conflictCollector；同步 token/webdavPassword/加密与解密密码，以及宿主凭据库的
 * 「已保存」布尔投影）；导出结果与进度瞬态（result/downloaded/running/progress/runId）；导入中的
 * 「跳过当前」标记。
 */
export function toPersistedState(state: StoreState): PersistedState {
  const exp = state.export
  const imp = state.import
  const sync = state.sync
  /**
   * 每通道状态（显式放行）：encryptPasswordSaved / decryptPasswordSaved 是**宿主凭据库的投影**
   * （只由 /sync/status 回填），落盘会在用户从别处删除密码后留下「已保存」的假象 → 不放行。
   */
  const pickChannel = (c: ChannelSyncState): PersistedChannelSyncState => ({
    syncMode: c.syncMode,
    syncSections: [...c.syncSections],
    sessionsLimit: c.sessionsLimit,
    sessionsInclude: [...c.sessionsInclude], // 显式点名清单（非敏感；空 = 「最新 N 个」模式）
    ...(c.pluginDataInclude === undefined ? {} : { pluginDataInclude: [...c.pluginDataInclude] }),
    ...(c.pluginAssetsInclude === undefined ? {} : { pluginAssetsInclude: [...c.pluginAssetsInclude] }),
    encrypt: c.encrypt,
    includeSecrets: c.includeSecrets,
    deletePlugins: c.deletePlugins, installPlugins: c.installPlugins, // issue 132/152：用户配置、非敏感，必须落盘（丢了 = 重启后静默翻转成缺省）
    selectedSnapshotId: c.selectedSnapshotId,
    // 快照列表按值复制，避免落盘对象与运行时切片共享可变数组
    snapshots: [...c.snapshots],
    loadingSnapshots: c.loadingSnapshots === true, // issue #59：远端当下诊断，不落盘（落盘只会留下陈旧告警）
    autosync: c.autosync,
    autosyncEnabled: c.autosyncEnabled,
    autosyncInterval: c.autosyncInterval,
    // 真·自动同步的本地监听开关（用户设置，非敏感；缺省 true）
    autosyncRealtime: c.autosyncRealtime,
  })
  return {
    v: 1,
    panel: state.panel,
    export: {
      selection: [...exp.selection],
      excludedUnits: [...exp.excludedUnits],
      includeSecrets: exp.includeSecrets,
      encrypt: exp.encrypt,
      fileName: exp.fileName,
      note: exp.note,
      error: exp.error,
    },
    import: {
      step: imp.step,
      zipPath: imp.zipPath,
      selectedFileName: imp.selectedFileName,
      selectedSize: imp.selectedSize,
      containerEncrypted: imp.containerEncrypted,
      analysis: redactPersistedValue(imp.analysis),
      plan: redactPersistedValue(imp.plan),
      result: redactPersistedValue(imp.result),
      rollbackOnError: imp.rollbackOnError,
      errors: redactPersistedValue(imp.errors),
      phase: imp.phase,
      conflictStrategy: imp.conflictStrategy,
      conflictResolutions: { ...imp.conflictResolutions },
      pathMappings: imp.pathMappings.map((m) => ({ ...m, appliesTo: [...m.appliesTo] })),
      importSelection: imp.importSelection,
      sessionFormatDisposition: imp.sessionFormatDisposition,
      uploading: imp.uploading,
      running: imp.running,
      progress: imp.progress,
      error: imp.error,
      runId: imp.runId,
    },
    sync: {
      channel: sync.channel,
      // 同步地址与报告也过值级脱敏：repoUrl/webdavUrl 里若被粘贴进 userinfo 凭据
      // （https://oauth2:<token>@host/…），落 sessionStorage 就等于把凭据写进浏览器。
      // 宿主 validateRepoUrl/validateWebDavUrl 本来就拒绝这种地址，所以这里只影响掩码，不改合法输入。
      // webdavUsername 是**非敏感**字段（保留可读），刻意不掩（掩了会让回填的表单变 ***）。
      repoUrl: redactPersistedValue(sync.repoUrl),
      gitSubdir: sync.gitSubdir,
      gitBranch: sync.gitBranch,
      webdavUrl: redactPersistedValue(sync.webdavUrl),
      webdavUsername: sync.webdavUsername,
      byChannel: channelMapOf((ch) => pickChannel(sync.byChannel[ch])),
      pushReport: redactPersistedValue(sync.pushReport),
      pullReport: redactPersistedValue(sync.pullReport),
      pushPreview: redactPersistedValue(sync.pushPreview),
      confirmSession: redactPersistedValue(sync.confirmSession),
      confirmDecisions: sync.confirmDecisions,
      rollbackOnError: sync.rollbackOnError, // 布尔偏好（与导入向导同口径）：非敏感，不需掩码
      lastRestoreId: sync.lastRestoreId,
      error: sync.error,
      loadError: sync.loadError,
    },
  }
}

/** 解析 + 轻量校验持久化状态；损坏/版本不符返回 null（调用方回退默认并清键）。 */
export function parsePersistedState(raw: string): PersistedState | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const p = parsed as Record<string, unknown>
  if (p['v'] !== 1) return null
  const exp = p['export']
  const imp = p['import']
  if (typeof exp !== 'object' || exp === null || typeof imp !== 'object' || imp === null) return null
  // panel：瘦身版三页模型 —— export / import / sync。
  // 旧载荷迁移：四页模型与更早的一切旧值都在这里收敛；认不出的值一律落导出页（绝不丢面板）。
  const rawPanel = p['panel']
  let panel: PanelId
  switch (rawPanel) {
    case 'export':
    case 'import':
    case 'sync':
      panel = rawPanel as PanelId
      break
    default:
      // home / library / environment / overview / profiles / market / snapshots /
      // recovery / lifecycle / about / history / more / null … 全部落导出页
      panel = 'export'
      break
  }
  // sync：旧载荷可能缺失 → 默认切片（字段级缺失由 applyPersisted 兜底）
  const sync = isRecord(p['sync']) ? p['sync'] as unknown as PersistedSyncState : defaultSyncState()
  // 旧载荷里的 market/snapshots/profiles/recovery/library 键：宿主功能已裁剪，这里只忽略不做迁移。
  return { v: 1, panel, export: exp as PersistedExportState, import: imp as PersistedImportState, sync }
}

/* ----------------------------------------------------- 控制器 rehydrate */

/** ImportWizard 私有字段的镜像形状（仅供 writeWizardSnapshot 受控写入）。 */
interface WizardInternals {
  step: ImportWizardStep
  zipPath: string | null
  analysis: ImportAnalysis | null
  plan: ImportPlan | null
  result: ImportResult | null
  rollbackOnError: boolean
  errors: string[]
  decisions: ImportDecisions
  secretInputs: Record<string, string>
  decryptPassword: string
  archiveUnlocked: boolean
  unlockedZipPath: string | null
}

/**
 * 把 store 的导入快照写回 ImportWizard 控制器私有字段（受控 rehydrate）。
 * - 只写非敏感字段；secretInputs / decryptPassword / archiveUnlocked / unlockedZipPath
 *   恒置空 —— 刷新后要求重输密码重新解锁容器；
 * - 仅在 load / hydrate / resume-settle 时调用，不参与正常交互路径。
 */
function writeWizardSnapshot(wizard: ImportWizard, imp: ImportLiveState): void {
  const internals = wizard as unknown as WizardInternals
  internals.step = imp.step
  internals.zipPath = imp.zipPath
  internals.analysis = imp.analysis
  internals.plan = imp.plan
  internals.result = imp.result
  internals.rollbackOnError = imp.rollbackOnError
  internals.errors = [...imp.errors]
  internals.decisions = {
    strategy: imp.conflictStrategy,
    resolutions: { ...imp.conflictResolutions },
    pathMappings: imp.pathMappings.map((m) => ({ ...m, appliesTo: [...m.appliesTo] })),
  }
  internals.secretInputs = {}
  internals.decryptPassword = ''
  internals.archiveUnlocked = false
  internals.unlockedZipPath = null
}

/** 由 plan + 已持久化的决策重建 ConflictCollector（刷新恢复用）。 */
export function rebuildConflictCollector(
  plan: ImportPlan,
  resolutions: Record<string, ItemResolution>,
): ConflictCollector {
  const collector = new ConflictCollector(plan)
  for (const [id, resolution] of Object.entries(resolutions)) {
    collector.resolve(id, resolution)
  }
  return collector
}

/* ------------------------------------------------------------------- store */

export interface RunStoreOptions {
  /** 存储提供者；缺省 = window.sessionStorage（Node/无 window 时为 null） */
  storage?: StoreStorage | null
  /** 进度轮询间隔（测试注入小值；缺省 1000ms） */
  pollIntervalMs?: number
}

function defaultStorage(): StoreStorage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage ?? null
  } catch {
    return null
  }
}

/**
 * 模块级单例 store：控制器实例 + React UI 状态 + sessionStorage 恢复。
 * 最小接口：subscribe / getSnapshot / load / save / patch / syncWizard /
 * exportFlow / importWizard / resume / stopResume。
 */
export class RunStore {
  private readonly storage: StoreStorage | null
  private readonly pollIntervalMs: number
  private readonly listeners = new Set<() => void>()
  private state: StoreState
  private exportFlowInst: ExportFlow | null = null
  private importWizardInst: ImportWizard | null = null
  private apiRef: ConfigManagerApi | null = null
  /** 正在轮询的 runId 集合（stopResume 清空；防重复订阅） */
  private readonly polling = new Set<string>()
  /** 每个 runId 至多一个挂起的轮询定时器（fire 后由下一次调度覆盖） */
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>()
  /** 正在「发现进行中 run」的 kind 集合（watchRunning 活动标记；stopRunWatch/stopResume 清空） */
  private readonly watchActive = new Set<RunKind>()

  constructor(opts: RunStoreOptions = {}) {
    this.storage = opts.storage !== undefined ? opts.storage : defaultStorage()
    this.pollIntervalMs = opts.pollIntervalMs ?? 1000
    this.state = defaultState()
    this.load()
  }

  /* ------------------------------------------------------------- 订阅 */

  /**
   * 订阅 store 变化（useSyncExternalStore 的 subscribe）。
   *
   * 必须为箭头函数类字段：React 以裸引用（`runStore.subscribe`）调用它，
   * 无接收者，若为原型方法则 `this` 为 undefined，`this.listeners` 直接崩溃。
   */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * 当前完整快照（引用稳定：仅在 patch 后替换，适合 useSyncExternalStore）。
   *
   * 必须为箭头函数类字段：React 以裸引用（`runStore.getSnapshot`）调用它，
   * 无接收者，若为原型方法则 `this` 为 undefined，`this.state` 抛 TypeError，
   * 导致整个 settings.section 槽位渲染崩溃（备份与迁移页空白）。
   */
  getSnapshot = (): StoreState => this.state

  private notify(): void {
    for (const listener of this.listeners) listener()
  }

  /* ------------------------------------------------------- 状态更新 */

  /**
   * issue #60：把「**在途的密码输入**」回填进内存切片。
   *
   * 为什么需要单开一个入口：`save()` 每次 patch 都会跑持久化白名单，而白名单把密码字段
   * **写成空串**（这是安全不变量，必须保留）—— 于是每次 patch 之后都得把密码重新写回内存，
   * 否则一次无关的 patch（例如远端快照列表到货）就会把用户正在输入的 webdav 密码清空。
   *
   * 只写**内存**（绝不触发持久化）：密码永远不进 sessionStorage/磁盘/日志。
   */
  patchSyncPasswords(passwords: { token?: string; webdavPassword?: string }): void {
    const sync = { ...this.state.sync }
    if (passwords.token !== undefined) sync.token = passwords.token
    if (passwords.webdavPassword !== undefined) sync.webdavPassword = passwords.webdavPassword
    this.state = { ...this.state, sync }
    this.notify()
  }

  /**
   * 落盘节流（默认 ~1s 合并）：导入/同步期间 watchRunning 每 500ms 一次 patch，每次都
   * `JSON.stringify(toPersistedState(state))` 整份序列化 + 写 sessionStorage —— 大 plan 下这是
   * 可观测的开销。合并窗口内的多次 patch 只落盘一次；`pagehide` 前强制 flush（见 saveSoon）。
   */
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  /** 是否已就落盘失败提示过一次（配额满时只提示一次，绝不每 patch 弹）。 */
  private saveFailureNotified = false
  /** 落盘失败的可见通道（壳层注入本地化文案；缺省 null = 与改造前一致：静默）。 */
  private saveErrorNotifier: (() => void) | null = null
  /** pagehide 只绑一次。 */
  private flushBound = false

  /** 壳层注入「落盘失败」的提示通道（本地化文案由壳层给，store 不持有词典）。 */
  setSaveErrorNotifier(fn: (() => void) | null): void {
    this.saveErrorNotifier = fn
  }

  /** 合并窗口内的落盘请求（首次调用排定一次）。 */
  private saveSoon(): void {
    this.bindFlushOnHide()
    if (this.saveTimer !== null) return
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.save()
    }, SAVE_DEBOUNCE_MS)
  }

  /** 立即落盘（pagehide / 需要确定性写盘时调用）。 */
  flushSave(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    this.save()
  }

  private bindFlushOnHide(): void {
    if (this.flushBound || typeof window === 'undefined') return
    this.flushBound = true
    // 关页/切后台前把合并窗口内的改动落盘（否则节流窗口里的最后一次改动会丢）
    window.addEventListener('pagehide', () => { this.flushSave() })
  }

  /** 浅合并补丁并立即持久化（保存走白名单，敏感字段不落盘）。 */
  patch(patchObj: StorePatch): void {
    this.state = {
      ...this.state,
      panel: patchObj.panel !== undefined ? patchObj.panel : this.state.panel,
      export: { ...this.state.export, ...patchObj.export },
      import: { ...this.state.import, ...patchObj.import },
      sync: { ...this.state.sync, ...patchObj.sync },
      // task 是整块替换：undefined = 不动，null = 关闭面板
      task: patchObj.task !== undefined ? patchObj.task : this.state.task,
    }
    this.notify()
    // **只合并导入进度**（轮询每 500ms 一次，载荷含最多 500 行日志 —— 这才是真正的开销）。
    // 其余 patch（含 export.progress）一律立即落盘：既有语义与既有测试都按「patch 后已同步持久化」断言，
    // 扩大合并范围会静默改变那些行为。
    if (patchObj.import?.progress !== undefined) this.saveSoon()
    else this.save()
    // 导出偏好变更 → localStorage 跨重启记忆（与 sessionStorage 白名单无关，独立键）。
    // 文件名/备注同属非敏感表单偏好：改了任意一个勾选/开关/命名字段就整份落盘一次。
    if (patchObj.export?.selection !== undefined || patchObj.export?.excludedUnits !== undefined
      || patchObj.export?.includeSecrets !== undefined || patchObj.export?.encrypt !== undefined
      || patchObj.export?.fileName !== undefined || patchObj.export?.note !== undefined) {
      savePersistedExportSelection(this.state.export)
    }
  }

  /** 把 ImportWizard 控制器的 snapshot() 镜像进 store（wizard 动作后调用）。 */
  syncWizard(): void {
    const wizard = this.importWizardInst
    if (wizard === null) return
    const snap = wizard.snapshot()
    this.patch({
      import: {
        step: snap.step,
        zipPath: snap.zipPath,
        analysis: snap.analysis,
        plan: snap.plan,
        result: snap.result,
        rollbackOnError: snap.rollbackOnError,
        errors: snap.errors,
      },
    })
  }

  /* ------------------------------------------------------ 持久化 load/save */

  /** 从存储恢复非敏感状态（构造时调用一次；损坏数据回退默认并清键）。 */
  load(): void {
    if (this.storage === null) return
    let raw: string | null = null
    try {
      raw = this.storage.getItem(STATE_KEY)
    } catch {
      return
    }
    if (raw === null || raw === '') {
      this.state = defaultState()
      return
    }
    const parsed = parsePersistedState(raw)
    if (parsed === null) {
      // 损坏/版本不符：清掉脏键，回退默认
      try {
        this.storage.removeItem(STATE_KEY)
      } catch {
        // 忽略存储错误
      }
      this.state = defaultState()
      return
    }
    this.applyPersisted(parsed)
  }

  /** 把解析后的持久化状态合并进运行时状态；敏感字段强制回到默认（清空）。 */
  private applyPersisted(parsed: PersistedState): void {
    this.state = {
      v: 1,
      // 流程面板不持久化：刷新后一律关闭（见 StoreState.task 的注释）
      task: null,
      // parsePersistedState 已把旧 null/非法值迁移为具体页面；这里兜底 'export'
      panel: parsed.panel ?? 'export',
      export: {
        ...defaultExportState(),
        ...parsed.export,
        // 硬性：密码/确认密码绝不从存储恢复
        password: '',
        passwordConfirm: '',
        // 硬性：导出结果/进度/进行中为内存切片瞬态，绝不从存储恢复（即便旧版持久化
        // 载荷携带这些字段也清空）—— 刷新/关闭 DSH 重开后导出页干净，不残留上次结果
        result: null,
        downloaded: false,
        running: false,
        progress: null,
        runId: null,
      },
      import: {
        ...defaultImportState(),
        ...parsed.import,
        // 旧版持久化载荷可能缺 selectedFileName（undefined）→ 归一到 null
        selectedFileName: parsed.import.selectedFileName ?? null,
        // 旧版持久化载荷可能缺 selectedSize（undefined）/ 非数字 / 负数 → 归一到 null（「不知道」，
        // 绝不猜一个数：体积只是显示用，猜错比不显示更糟）
        selectedSize:
          typeof parsed.import.selectedSize === 'number'
            && Number.isFinite(parsed.import.selectedSize)
            && parsed.import.selectedSize >= 0
            ? parsed.import.selectedSize
            : null,
        // 旧版持久化载荷可能缺 containerEncrypted（undefined）→ 归一到 false
        containerEncrypted: parsed.import.containerEncrypted === true,
        // 旧版持久化载荷可能缺 sessionFormatDisposition（undefined）/ 值非法 → 回到缺省 abort
        // （缺省是**安全侧**：宁可多问一次，也不静默带着「读不了的会话」继续导入）
        sessionFormatDisposition:
          parseSessionFormatDisposition(parsed.import.sessionFormatDisposition) ?? DEFAULT_SESSION_FORMAT_DISPOSITION,
        // 硬性：秘密补录值 / 解密密码 / 解密覆盖清单 / 容器解锁标志绝不从存储恢复；
        // collector 由 plan+决策重建；「跳过当前」为内存瞬态，刷新后复位；
        // 「导入到」目录同理（本机路径 + 仅内存）
        workspaceRoot: '',
        secretInputs: {},
        decryptPassword: '',
        decryptRefs: [],
        archiveUnlocked: false,
        conflictCollector: null, skipRequested: false,
        uploading: false, running: false, progress: null, error: null, runId: null, // 瞬态与错误绝不从存储恢复
      },
      sync: (() => {
        // 旧版持久化载荷（升级前顶层 syncMode 形状）→ 迁移为 git 通道的 byChannel 状态
        const legacySync = parsed.sync as unknown as Record<string, unknown>
        const legacyHasChannelState =
          typeof legacySync['syncMode'] === 'string' || Array.isArray(legacySync['syncSections'])
        const legacyGit: PersistedChannelSyncState | undefined = legacyHasChannelState
          ? {
              syncMode: legacySync['syncMode'] === 'advanced' ? 'advanced' : 'default',
              syncSections: Array.isArray(legacySync['syncSections'])
                ? legacySync['syncSections'] as SectionId[]
                : [],
              sessionsLimit: DEFAULT_SYNC_SESSIONS_LIMIT,
              sessionsInclude: [],
              encrypt: legacySync['encrypt'] === true,
              includeSecrets: legacySync['includeSecrets'] === true,
              deletePlugins: legacySync['deletePlugins'] === true, // 旧载荷无此字段 → 缺省关（破坏性操作必须显式开启）
              installPlugins: legacySync['installPlugins'] !== false, // 与上一行**刻意相反**：缺字段 → 开（改造前恢复就尽力装/升级插件）
              selectedSnapshotId: typeof legacySync['selectedSnapshotId'] === 'string'
                ? legacySync['selectedSnapshotId']
                : '',
              snapshots: [],
              autosync: null,
              autosyncEnabled: false,
              autosyncInterval: '30m',
              // 旧版持久化载荷没有这个字段 → 缺省开启（真·自动同步是缺省行为）
              autosyncRealtime: true,
            }
          : undefined
        return {
          ...defaultSyncState(),
          ...parsed.sync,
          // 硬性：同步凭据（git token / webdav 密码 / 加密与解密密码）绝不从存储恢复；
          // 刷新后清空，需要时重新输入（byChannel 内密码类字段同样强制归零）
          token: '',
          webdavPassword: '',
          // 硬性：进行中操作/保存中为瞬态，绝不从存储恢复（刷新后回复空闲；
          // 异步请求进行中由宿主 /runs 等恢复，不依赖 UI 瞬态）
          busy: null,
          savingConfig: false,
          rollbackOnError: parsed.sync.rollbackOnError !== false, // 旧载荷缺该键 ⇒ true（升级不改失败语义）
          // 每条通道都套同一套恢复规则（枚举遍历 → 加通道自动覆盖）：
          //  · 旧版顶层形状（升级前没有 byChannel）只归到 git 通道；
          //  · 密码类字段一律强制归零（持久化切片本来已剔除，这里是第二道锁）：
          //    同步凭据（含云端点密钥）绝不从 sessionStorage 恢复，刷新后必须重新输入。
          byChannel: channelMapOf((ch): ChannelSyncState => {
            const persisted = ch === 'git'
              ? (legacyGit ?? parsed.sync.byChannel?.[ch])
              : parsed.sync.byChannel?.[ch]
            return {
              ...defaultChannelSyncState(),
              ...persisted,
              encryptPassword: '',
              encryptPasswordConfirm: '',
              decryptPassword: '',
              // 「已保存」只由 /sync/status 回填（持久化切片已剔除）
              encryptPasswordSaved: false,
              decryptPasswordSaved: false,
            }
          }),
        }
      })(),
    }
    // 安全兜底：整体加密备份容器已解锁标志绝不从存储恢复（archiveUnlocked 必为 false）→
    // 刷新后只要仍标记为加密容器且已越过 decrypt-archive 阶段，就强制退回重新解锁。
    if (
      this.state.import.containerEncrypted &&
      this.state.import.phase !== 'preview' &&
      this.state.import.phase !== 'decrypt-archive'
    ) {
      this.state.import.phase = 'decrypt-archive'
    }
    // 安全兜底：confirm 阶段若仍缺必填 secret（刷新后 secretInputs 必为空），
    // 强制退回 secrets 阶段要求重输（验收 m2-refresh 的「secrets 阶段要求重输」）。
    // Phase 2：按**用户内容选择裁剪后**的计划判断（用户已取消的插件不该再索要密钥）
    const missing = effectiveImportPlan(
      this.state.import.plan, this.state.import.zipPath, this.state.import.importSelection,
    )?.missingSecrets ?? []
    if (this.state.import.phase === 'confirm' && missing.length > 0) {
      this.state.import.phase = 'secrets'
    }
    // 冲突阶段：由恢复后的 plan + 决策重建 collector（刷新后实例必然丢失）
    const imp = this.state.import
    if (imp.phase === 'conflicts' && imp.plan !== null) {
      // Phase 2：冲突收集器必须基于**裁剪后**的计划，否则用户会被迫处理根本不导入的项的冲突
      imp.conflictCollector = rebuildConflictCollector(
        effectiveImportPlan(imp.plan, imp.zipPath, imp.importSelection) ?? imp.plan,
        imp.conflictResolutions,
      )
    }
  }

  /** 把非敏感状态写入 sessionStorage（白名单序列化；无存储时为空操作）。 */
  save(): void {
    if (this.storage === null) return
    try {
      this.storage.setItem(STATE_KEY, JSON.stringify(toPersistedState(this.state)))
    } catch {
      // 存储满/不可用：状态仍完整存在于内存，但**刷新即丢** —— 首次失败时经壳层注入的通道提示一次
      //（未注入则与改造前一致：静默）。绝不每次 patch 都弹（配额满时 patch 很频繁）。
      if (!this.saveFailureNotified) {
        this.saveFailureNotified = true
        try { this.saveErrorNotifier?.() } catch { /* 提示失败不影响主流程 */ }
      }
    }
  }

  /* ---------------------------------------------------- 控制器实例（缓存） */

  /** ExportFlow 控制器实例：懒创建 + 缓存（切 tab/关面板不重建）。 */
  exportFlow(api: ConfigManagerApi): ExportFlow {
    if (this.exportFlowInst === null) {
      if (this.apiRef === null) this.apiRef = api
      this.exportFlowInst = new ExportFlow({
        port: api,
        onProgress: (event) => { this.patch({ export: { progress: event } }) },
      })
    }
    return this.exportFlowInst
  }

  /** ImportWizard 控制器实例：懒创建 + 缓存；首次创建时从持久化快照 rehydrate。 */
  importWizard(api: ConfigManagerApi): ImportWizard {
    if (this.importWizardInst === null) {
      if (this.apiRef === null) this.apiRef = api
      const wizard = new ImportWizard({
        port: api,
        onProgress: (event) => { this.patch({ import: { progress: event } }) },
        defaultRollbackOnError: true,
      })
      // 刷新恢复：把持久化快照写回控制器（仅非敏感字段；secretInputs 置空）
      writeWizardSnapshot(wizard, this.state.import)
      this.importWizardInst = wizard
    }
    return this.importWizardInst
  }

  /* ------------------------------------------------- m2-resume：run 重订阅 */

  /**
   * 重新订阅进行中的 run：GET /runs 找回活跃 runId → 轮询 /progress 直到
   * 完成/失败，把 RunState.result 回填 store（导出结果 / 导入结果均可恢复）。
   * 返回是否有 run 被恢复。幂等：同一 runId 不会重复轮询。
   */
  async resume(api: ConfigManagerApi): Promise<boolean> {
    if (this.apiRef === null) this.apiRef = api
    let active: RunState[]
    try {
      active = await api.runs()
    } catch {
      // host 不可达：保持现状，不做破坏性重置
      return false
    }
    let resumed = false
    const exportRun = active.find((r) => r.kind === 'export')
    if (exportRun !== undefined) {
      resumed = true
      this.patch({
        export: {
          running: true,
          runId: exportRun.runId,
          progress: mapRunProgress('export', exportRun),
        },
      })
      this.pollRun(exportRun.runId, 'export')
    } else if (this.state.export.running) {
      // 持久化显示导出中，但 host 无活跃导出 run：请求已结束且响应丢失，不可恢复
      this.patch({
        export: {
          running: false,
          progress: null,
          runId: null,
          error: liveUiT('run.exportResultLost'),
        },
      })
    }

    const importRun = active.find((r) => r.kind === 'import')
    if (importRun !== undefined) {
      resumed = true
      this.patch({
        import: {
          running: true,
          runId: importRun.runId,
          step: 'importing',
          progress: mapRunProgress('import', importRun),
        },
      })
      this.pollRun(importRun.runId, 'import')
    } else if (this.state.import.step === 'importing') {
      // 持久化显示导入中，但 host 无活跃导入 run：任务已结束/被清理，结果不可恢复
      this.importWizardInst?.reset()
      this.patch({
        import: {
          step: 'select',
          phase: 'preview',
          runId: null,
          running: false,
          progress: null,
          conflictCollector: null,
          selectedFileName: null,
          // 结果不可恢复 ⇒ 这份备份的「体积」也不再成立（`step` 退回 select，分析步不再渲染）
          selectedSize: null,
          errors: [],
          error: liveUiT('run.importResultLost'),
        },
      })
    }
    return resumed
  }

  /** 停止全部轮询（视图卸载时调用；服务端执行不受影响，重开面板再 resume）。 */
  stopResume(): void {
    this.polling.clear()
    this.watchActive.clear()
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  /* ------------------------------------- m3：本次会话内启动 run 的实时轮询 */

  /**
   * 本次会话内启动的 run（POST /export 或 /execute 请求进行期间）的实时进度订阅。
   * 请求是同步的、响应到达才知 runId，所以先经 GET /runs 发现进行中的 run（500ms），
   * 发现后转入 /progress 轮询（同一间隔），done/failed 自动停止。
   *
   * 与 m2 resume 的收敛：两者共用 pollRun / polling / timers 同一套轮询器，
   * 只是间隔不同（resume 恢复 1s、本方法实时 500ms）且发现阶段不同
   * （resume 用 /runs 一次性找回 runId；本方法持续 /runs 直到出现活跃 run）。
   * 同一 runId 不会重复轮询（polling 集合防重）。
   */
  watchRunning(kind: RunKind, intervalMs?: number): void {
    if (this.watchActive.has(kind)) return
    this.watchActive.add(kind)
    const api = this.apiRef
    if (api === null) {
      this.watchActive.delete(kind)
      return
    }
    const interval = intervalMs ?? this.pollIntervalMs
    const tick = (): void => {
      if (!this.watchActive.has(kind)) return
      void api.runs().then(
        (active) => {
          if (!this.watchActive.has(kind)) return
          const run = active.find((r) => r.kind === kind && r.status === 'running')
          if (run === undefined) {
            // 请求尚未注册 run / 已瞬间结束：继续发现，直到视图 stop 或转入 /progress
            this.scheduleWatch(kind, tick, interval)
            return
          }
          // 发现进行中 run：停止发现，交给 /progress 轮询器（同一间隔）
          this.watchActive.delete(kind)
          this.patchProgress(kind, run)
          this.pollRun(run.runId, kind, interval)
        },
        () => {
          if (this.watchActive.has(kind)) this.scheduleWatch(kind, tick, interval)
        },
      )
    }
    this.scheduleWatch(kind, tick, interval)
  }

  /**
   * 停止某 kind 的「发现进行中 run」轮询（视图请求结束后调用；/progress 轮询自行结束）。
   *
   * 审计 P8-1：取消时那条挂起的 tick 还活着，只删标记会在 500ms 后醒来并**看似被取消**；
   * 所以取消必须同时撤回句柄。
   */
  stopRunWatch(kind: RunKind): void {
    this.watchActive.delete(kind)
    this.clearWatchTimer(kind)
  }

  /** 调度下一轮发现；每 kind 只保留一个挂起定时器。 */
  private scheduleWatch(kind: RunKind, tick: () => void, intervalMs: number): void {
    // 覆盖句柄前先清旧的：否则被覆盖的那个句柄再也不在 timers 里，clearAllTimers 也够不到它
    this.clearWatchTimer(kind)
    const timer = setTimeout(tick, intervalMs)
    this.timers.set(`watch:${kind}`, timer)
  }

  /** 撤回某 kind 的挂起发现定时器（不存在即 no-op）。 */
  private clearWatchTimer(kind: RunKind): void {
    const key = `watch:${kind}`
    const pending = this.timers.get(key)
    if (pending === undefined) return
    clearTimeout(pending)
    this.timers.delete(key)
  }

  private pollRun(runId: string, kind: RunKind, intervalMs?: number): void {
    if (this.polling.has(runId)) return
    this.polling.add(runId)
    const api = this.apiRef
    if (api === null) return
    const interval = intervalMs ?? this.pollIntervalMs
    const tick = (): void => {
      if (!this.polling.has(runId)) return
      void api.progress(runId).then(
        (state) => {
          if (!this.polling.has(runId)) return
          if (state.status === 'running') {
            this.patchProgress(kind, state)
            this.scheduleTick(runId, tick, interval)
          } else {
            this.polling.delete(runId)
            this.applySettled(kind, state)
          }
        },
        () => {
          // 404（过保留期）/网络错误：run 不可恢复，停止轮询并如实提示
          this.polling.delete(runId)
          this.applyGone(kind)
        },
      )
    }
    this.scheduleTick(runId, tick, interval)
  }

  /** 调度下一轮询；每 runId 只保留一个挂起定时器（fire 后由下一次调度覆盖）。 */
  private scheduleTick(runId: string, tick: () => void, intervalMs: number): void {
    const timer = setTimeout(tick, intervalMs)
    this.timers.set(runId, timer)
  }

  private patchProgress(kind: RunKind, state: RunState): void {
    const event = mapRunProgress(kind, state)
    if (kind === 'export') this.patch({ export: { progress: event } })
    else {
      // 同步写入 runId：watchRunning 发现活跃 import run 时立即填充——
      // 否则 fresh run（非刷新恢复）期间 store.runId 仍是上一次导入的陈旧值
      // （/execute 响应在整段导入完成后才带 runId），「跳过当前插件」会打到旧 run。
      this.patch({ import: { progress: event, runId: state.runId } })
    }
  }

  /** run 完成/失败：把 RunState.result 回填 store（并镜像回控制器）。 */
  private applySettled(kind: RunKind, state: RunState): void {
    if (kind === 'export') {
      const result = state.result as
        | { zipPath: string; manifest: Manifest; report: ExportRunResult['report'] }
        | undefined
      if (state.status === 'done' && result !== undefined && typeof result.zipPath === 'string') {
        this.patch({
          export: {
            running: false,
            progress: { stage: 'done', step: 1, total: 1 },
            result: { ...result, text: renderExportReport(result.report, liveUiT) },
            downloaded: false,
          },
        })
      } else {
        this.patch({
          export: {
            running: false,
            progress: null,
            result: null,
            downloaded: false,
            error: state.error ?? liveUiT('run.exportUnavailable'),
          },
        })
      }
      return
    }
    // import
    const result = state.result as ImportResult | undefined
    if (state.status === 'done' && result !== undefined && typeof result === 'object') {
      const wizard = this.importWizardInst
      if (wizard !== null) {
        const imp: ImportLiveState = {
          ...this.state.import,
          step: 'result',
          result,
          secretInputs: {},
          decryptPassword: '',
          decryptRefs: [],
          conflictCollector: null,
        }
        writeWizardSnapshot(wizard, imp)
      }
      this.patch({
        import: {
          step: 'result',
          result,
          running: false,
          progress: { stage: 'done', step: 1, total: 1 },
          error: null,
        },
      })
    } else {
      const wizard = this.importWizardInst
      // P0-8：失败后必须回到「可重试」的步骤 —— 不能停在 'importing'（视图按 step 分支
      // 渲染，只剩错误横幅、没有出口，用户只能刷新页面）。控制器是 step 的权威来源：
      // 它自己的 catch 已把 step 退回执行前步骤（正常是确认页 'preview'，结果页重试失败
      // 则回 'result'），这里镜像它；控制器尚未回退（轮询先于响应到达）或实例缺失时，
      // 兜底退回确认页（那里有「确认导入」与 ErrorBanner 的重试入口）。
      let stepAfterFailure: ImportWizardStep = 'preview'
      if (wizard !== null) {
        const restored = wizard.snapshot().step
        if (restored !== 'importing') stepAfterFailure = restored
        const internals = wizard as unknown as WizardInternals
        internals.errors = [...internals.errors, state.error ?? liveUiT('report.importFailed')]
      }
      this.patch({
        import: {
          step: stepAfterFailure,
          running: false,
          progress: null,
          error: state.error ?? liveUiT('report.importFailed'),
          errors: [...this.state.import.errors, state.error ?? liveUiT('report.importFailed')],
        },
      })
    }
  }

  /** run 消失（404/网络错误）：停止轮询并提示不可恢复。 */
  private applyGone(kind: RunKind): void {
    if (kind === 'export') {
      this.patch({
        export: {
          running: false,
          progress: null,
          runId: null,
          error: liveUiT('run.progressLost'),
        },
      })
    } else {
      this.importWizardInst?.reset()
      this.patch({
        import: {
          running: false,
          progress: null,
          runId: null,
          step: 'select',
          phase: 'preview',
          conflictCollector: null,
          selectedFileName: null,
          // 同上：进度丢失 ⇒ 这份备份的体积一并不再展示（避免下一个包看到上一个包的数字）
          selectedSize: null,
          errors: [],
          error: liveUiT('run.progressLost'),
        },
      })
    }
  }
}

/** 模块级单例（浏览器半所有视图共享；构造时自动 load()）。 */
export const runStore = new RunStore()
