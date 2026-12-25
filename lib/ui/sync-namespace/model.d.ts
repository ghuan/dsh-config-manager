export type SyncNamespaceChannel = 'git' | 'webdav' | 's3' | 'gist';
export type SyncNamespaceMode = 'unified' | 'legacy' | 'unsupported' | 'error';
/** 已配置通道的固定展示顺序（未配置通道不显示）；复用唯一事实源 `SYNC_CHANNELS`，不另立镜像。 */
export declare const SYNC_NAMESPACE_CHANNEL_ORDER: readonly SyncNamespaceChannel[];
export interface SyncNamespaceLocation {
    readonly kind: 'git-branch' | 'webdav-collection' | 's3-prefix';
    readonly label: string;
    readonly branch?: string;
    readonly path?: string;
}
export interface SyncNamespaceLegacy {
    readonly present: boolean;
    readonly location: SyncNamespaceLocation;
    readonly canMigrate: boolean;
    readonly reason?: string;
}
export interface SyncNamespaceView {
    readonly channel: SyncNamespaceChannel;
    readonly mode: SyncNamespaceMode;
    readonly reason?: string;
    /** 当前远端位置是否存在 v2 清单（旧响应缺省按 true：不误报未初始化） */
    readonly initialized: boolean;
    /** 当前 origin 的本机 baseline 状态（旧响应缺省按 'none'：不误报 unowned） */
    readonly baseline: SyncNamespaceBaselineState;
    readonly active: SyncNamespaceLocation | null;
    readonly target: SyncNamespaceLocation | null;
    readonly configuredBranch: string | null;
    readonly legacy: SyncNamespaceLegacy | null;
}
export type SyncNamespaceBaselineState = 'matched' | 'none' | 'unowned';
/** `POST /sync/v2/namespace` baseline-reset-preview 的载荷。 */
export interface SyncNamespaceBaselineResetPreview {
    readonly channel: SyncNamespaceChannel;
    readonly status: 'ready' | 'blocked';
    readonly blockedReason?: string;
    readonly planId?: string;
}
/** `POST /sync/v2/namespace` baseline-reset-apply 的载荷。 */
export interface SyncNamespaceBaselineResetResult {
    readonly channel: SyncNamespaceChannel;
    readonly status: 'reset';
    readonly reset: true;
}
export interface SyncNamespaceMigrationPreview {
    readonly planId: string;
    readonly channel: SyncNamespaceChannel;
    readonly from: SyncNamespaceLocation;
    readonly to: SyncNamespaceLocation;
    readonly status: 'ready' | 'already-unified' | 'blocked';
    readonly blockedReason?: string;
    readonly objects: number | null;
    readonly bytes: number | null;
}
export interface SyncNamespaceMigrationResult {
    readonly channel: SyncNamespaceChannel;
    readonly from: SyncNamespaceLocation;
    readonly to: SyncNamespaceLocation;
    readonly migrated: boolean;
    readonly status: 'migrated' | 'already-unified';
    readonly objects: number | null;
    readonly bytes: number | null;
    readonly legacyKept: true;
}
/** 界面用到的同步命名空间文案键（全部在 `src/client/sync/sync-locales.ts` 的 zh/en 成对登记）。 */
export type SyncNamespaceTextKey = 'channel.git' | 'channel.webdav' | 'channel.s3' | 'channel.gist' | 'syncV2.namespace.unknown' | 'syncV2.namespace.mode.unified' | 'syncV2.namespace.mode.legacy' | 'syncV2.namespace.mode.unsupported' | 'syncV2.namespace.mode.error' | 'syncV2.namespace.mode.unifiedUninitialized' | 'syncV2.namespace.baselineUnownedHint' | 'syncV2.namespace.baselineUnownedHintTitle' | 'syncV2.namespace.resetBaseline' | 'syncV2.namespace.resetTitle' | 'syncV2.namespace.resetIntro' | 'syncV2.namespace.resetConfirm' | 'syncV2.namespace.resetSuccess' | 'syncV2.namespace.resetTitleBlocked' | 'syncV2.namespace.resetApplying' | 'syncV2.namespace.resetRechecking' | 'syncV2.namespace.resetPlanChanged' | 'syncV2.namespace.resetFailed' | 'syncV2.namespace.resetBlocked.noLegacyBaseline' | 'syncV2.namespace.resetBlocked.remoteHasV2' | 'syncV2.namespace.resetBlocked.baselineCorrupt' | 'syncV2.namespace.resetBlocked.generic' | 'syncV2.namespace.branch.auto' | 'syncV2.namespace.branch.explicit' | 'syncV2.namespace.branch.autoTitle' | 'syncV2.namespace.branch.explicitTitle' | 'syncV2.namespace.loc.git' | 'syncV2.namespace.loc.gitNoPath' | 'syncV2.namespace.loc.webdav' | 'syncV2.namespace.loc.s3' | 'syncV2.namespace.legacyNoticeShort' | 'syncV2.namespace.legacyNotice' | 'syncV2.namespace.legacyLeftover' | 'syncV2.namespace.legacyLeftoverTitle' | 'syncV2.namespace.unsupportedNotice' | 'syncV2.namespace.rowReadFailed' | 'syncV2.namespace.error.configInvalid' | 'syncV2.namespace.error.configInvalidTitle' | 'syncV2.namespace.rechecking' | 'syncV2.namespace.migrate' | 'syncV2.namespace.migrateCloud' | 'syncV2.namespace.objectsCount' | 'syncV2.namespace.objectsUnknown' | 'syncV2.namespace.bytesUnknown' | 'syncV2.namespace.blocked.branchExplicit' | 'syncV2.namespace.blocked.branchExplicitShort' | 'syncV2.namespace.blocked.defaultBranchUnknown' | 'syncV2.namespace.blocked.defaultBranchUnknownShort' | 'syncV2.namespace.blocked.targetHasDifferentV2' | 'syncV2.namespace.blocked.targetHasDifferentV2Short' | 'syncV2.namespace.blocked.targetHasOtherData' | 'syncV2.namespace.blocked.targetHasOtherDataShort' | 'syncV2.namespace.blocked.legacyMissing' | 'syncV2.namespace.blocked.legacyMissingShort' | 'syncV2.namespace.blocked.channelUnsupported' | 'syncV2.namespace.blocked.channelUnsupportedShort' | 'syncV2.namespace.blocked.channelUnconfigured' | 'syncV2.namespace.blocked.channelUnconfiguredShort' | 'syncV2.namespace.blocked.generic' | 'syncV2.namespace.blocked.genericShort';
export type SyncNamespaceText = (key: SyncNamespaceTextKey, params?: Record<string, string>) => string;
export declare const CHANNEL_SHORT_NAMES: Record<SyncNamespaceChannel, string>;
export declare const CHANNEL_NAME_KEYS: Record<SyncNamespaceChannel, SyncNamespaceTextKey>;
export declare function namespaceChannelShort(channel: SyncNamespaceChannel): string;
export declare function namespaceChannelNameKey(channel: SyncNamespaceChannel): SyncNamespaceTextKey;
/** 数据位置卡的启用判定来源（`/sync/status` 的最小子集；结构类型，旧宿主缺省安全）。 */
export interface NamespaceCardStatusLike {
    configured?: boolean;
    configIssues?: readonly unknown[] | null;
}
/**
 * 数据位置卡是否应启用（读取 namespace 并渲染）：
 *  - `configured === true`：有已保存且可读的通道配置；
 *  - 或 `configIssues` 非空：存在已配置但读取/校验失败的通道（单通道被 SEC-01 拒绝时宿主返回
 *    `configured:false` + `configIssues:[…]`，namespace 会给出 `mode:'error'`/`reason:'config-invalid'` 行，
 *    不能整卡静默消失）。
 *
 * 只读取 `configIssues.length` 是否非零，绝不消费条目的 message 字段（可能含被拒 URL/路径）。
 */
export declare function namespaceCardEnabled(status: NamespaceCardStatusLike | null | undefined): boolean;
/**
 * 成功同步后的显式刷新 token 判定：仅当 `enabled` 且 `refreshNonce` 相对上一次确实变化时，
 * 才应发起一次新的 namespace 读取。不看 `refreshSignal` 上升沿、也不看是否有请求在途
 * （调用方的 `loadSeqRef` 负责丢弃迟到响应）。
 */
export declare function namespaceNonceChanged(previous: number | undefined, next: number | undefined, enabled: boolean): boolean;
/**
 * 解析 `GET /sync/v2/namespace` 的 `data`：
 *  - 新形状 `{ views: SyncV2NamespaceView[] }`（或映射）；
 *  - 旧形状：单个 `SyncV2NamespaceView`（带 `channel` 的载荷）；
 *  - 裸数组（宽松兼容）。
 * 结果按 Git → WebDAV → S3 → Gist 排序、同通道去重（保留首项）；
 * `channel-unconfigured` 不展示（数据位置卡只呈现已配置通道）；空/缺 views 返回 `[]` 不崩。
 */
export declare function parseSyncNamespaceViews(payload: unknown): SyncNamespaceView[];
export interface SyncNamespaceBlockedKeys {
    full: SyncNamespaceTextKey;
    short: SyncNamespaceTextKey;
}
/** 机器码 → 文案；未知码/缺省给通用文案（绝不渲染裸码）。 */
export declare function namespaceBlockedText(code: string | null | undefined, t: SyncNamespaceText, variant?: 'full' | 'short'): string;
export interface SyncNamespaceLocationText {
    text: string;
    title: string;
}
/** 位置摘要：Git `分支 <branch> · <path>`；WebDAV `路径 <path>`；S3 `前缀 <path>`（通用按 kind/label/path）。 */
export declare function namespaceLocationText(location: SyncNamespaceLocation | null, channel: SyncNamespaceChannel, t: SyncNamespaceText): SyncNamespaceLocationText;
export type SyncNamespaceRowAction = {
    kind: 'migrate';
    labelKey: SyncNamespaceTextKey;
    title: string;
} | {
    kind: 'blocked';
    labelKey: SyncNamespaceTextKey;
    title: string;
} | {
    kind: 'reset-baseline';
    labelKey: SyncNamespaceTextKey;
    title: string;
} | {
    kind: 'none';
};
export interface SyncNamespaceRowModel {
    channel: SyncNamespaceChannel;
    channelShort: string;
    channelNameKey: SyncNamespaceTextKey;
    mode: SyncNamespaceMode;
    tone: 'normal' | 'warn' | 'error';
    badgeKey: SyncNamespaceTextKey;
    badgeKind: 'ok' | 'warn' | 'neutral' | 'error';
    location: string;
    locationTitle: string;
    branchChip: 'auto' | 'explicit' | null;
    branchChipKey: SyncNamespaceTextKey | null;
    branchChipTitleKey: SyncNamespaceTextKey | null;
    hint: string | null;
    hintTitle: string | null;
    action: SyncNamespaceRowAction;
}
/** 单行展示模型：纯函数，调用方只渲染。 */
export declare function namespaceRowModel(view: SyncNamespaceView, t: SyncNamespaceText): SyncNamespaceRowModel;
/** `内容` 行的对象数/字节：null = 未知（0 是有效值）；两者都未知只显示「未知」。 */
export declare function namespaceCountsText(objects: number | null | undefined, bytes: number | null | undefined, t: SyncNamespaceText, formatBytes: (bytes: number) => string): string;
export type SyncNamespaceMigrationErrorKind = 'plan-changed' | 'blocked' | 'unsupported' | 'unconfigured' | 'other';
/**
 * 迁移请求错误归类：同时接受 `SyncV2Result` 的 unavailable 分支 `{available:false, reason, detail}` 与
 * 抛出的 `ConfigManagerApiError`（`status` / `message`）。未知形态归 `other`，由调用方 redact 后展示。
 */
export declare function namespaceMigrationErrorKind(error: unknown): SyncNamespaceMigrationErrorKind;
/** 错误里可展示的诊断片段（调用方必须再经 redact）。 */
export declare function namespaceErrorDetail(error: unknown): string;
export type GitBranchInputCheck = {
    ok: true;
    value: string;
} | {
    ok: false;
    reason: 'gitBranchInvalid';
};
/**
 * Git 分支名校验（与后端 `src/sync/sync-config.ts` 的 `normalizeGitBranch` 逐条同规则）：
 * trim 后空 = 自动；≤200 字符；不以 `-` 开头、不为 `@`；不含空白/控制字符/`..`/`@{`/`~^:?*[\\`；
 * 每段非空、非 `.`/`..`、不以 `.` 开头、不以 `.` 或 `.lock` 结尾；末尾不为 `/` 或 `.`。
 */
export declare function validateGitBranchInput(raw: unknown): GitBranchInputCheck;
