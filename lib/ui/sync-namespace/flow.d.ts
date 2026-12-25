/**
 * 统一同步命名空间 · 迁移弹窗流程状态机（纯函数，node 可测）。
 *
 * 为什么单独下沉：409 `plan-changed` 后自动重新 preview 期间，旧 `planId` 已失效；
 * 若此时仍允许确认/关闭，会出现「用旧 planId 再次 apply」或「关闭后 applyingChannel 永远不清」
 * 的竞态。这里用显式 phase 把状态收敛：
 *
 *  - `confirm`    可确认（仅 preview.status==='ready' 且非 blocked）、可取消/关闭
 *  - `applying`   apply 在途：禁闭、禁确认
 *  - `rechecking` 409 plan-changed 后自动重新 preview：旧 preview 已作废（`preview=null`），不可确认；
 *                 允许取消/关闭，关闭由调用方作废在途请求令牌并清空 busy
 *  - `refreshing` 409 migration-blocked 后刷新命名空间取 blocked 原因：不可确认；允许取消/关闭（同上）
 *  - `blocked`    迁移未完成：只留关闭（`canConfirm=false`）
 *
 * 事件带前置 phase 守卫：迟到或错序事件不会把状态带坏（对同一状态返回原引用）。
 */
import type { SyncNamespaceChannel, SyncNamespaceMigrationPreview } from './model.ts';
export type SyncNamespaceFlowPhase = 'confirm' | 'applying' | 'rechecking' | 'refreshing' | 'blocked';
export interface SyncNamespaceFlowNotice {
    kind: 'warn' | 'error';
    text: string;
}
export interface SyncNamespaceFlowDialog {
    channel: SyncNamespaceChannel;
    /** `rechecking` / 重检失败的 `blocked` 期间为 null：旧 preview 已作废，不可再提交旧 planId */
    preview: SyncNamespaceMigrationPreview | null;
    phase: SyncNamespaceFlowPhase;
    notice: SyncNamespaceFlowNotice | null;
}
export interface SyncNamespaceMigrateState {
    checkingChannel: SyncNamespaceChannel | null;
    applyingChannel: SyncNamespaceChannel | null;
    dialog: SyncNamespaceFlowDialog | null;
}
export declare const SYNC_NAMESPACE_MIGRATE_IDLE: SyncNamespaceMigrateState;
/** 只有 `confirm` 且持有 ready preview 才允许发 migrate-apply（重检中/阻塞态/刷新中一律拒绝）。 */
export declare function flowCanConfirm(dialog: SyncNamespaceFlowDialog | null): boolean;
/** `applying` 在途禁止关闭；`rechecking` / `refreshing` 允许关闭（调用方负责作废令牌并清 busy）。 */
export declare function flowCanClose(dialog: SyncNamespaceFlowDialog | null): boolean;
/** 正在途（卡片行 busy / 弹窗禁确认）。 */
export declare function flowIsBusy(dialog: SyncNamespaceFlowDialog | null): boolean;
export type SyncNamespaceFlowBusyKey = 'syncV2.namespace.migrating' | 'syncV2.namespace.rechecking' | 'syncV2.namespace.checking';
/** 确认按钮在途时的文案键：apply 在途「正在迁移…」；重检「正在重新检查…」；刷新 blocked 原因「正在检查…」。 */
export declare function flowBusyTextKey(dialog: SyncNamespaceFlowDialog | null): SyncNamespaceFlowBusyKey | null;
export type SyncNamespaceMigrateEvent = {
    type: 'preview-started';
    channel: SyncNamespaceChannel;
} | {
    type: 'preview-aborted';
} | {
    type: 'preview-ready';
    preview: SyncNamespaceMigrationPreview;
} | {
    type: 'confirm';
} | {
    type: 'apply-plan-changed';
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'apply-blocked';
} | {
    type: 'apply-other-failed';
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'recheck-ready';
    preview: SyncNamespaceMigrationPreview;
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'recheck-blocked';
    preview: SyncNamespaceMigrationPreview;
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'recheck-failed';
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'refresh-blocked';
    notice: SyncNamespaceFlowNotice;
} | {
    type: 'close-dialog';
} | {
    type: 'done';
};
/** 纯 reducer：事件只在对应 phase 生效，其余情况返回原状态。 */
export declare function reduceSyncNamespaceMigrate(state: SyncNamespaceMigrateState, event: SyncNamespaceMigrateEvent): SyncNamespaceMigrateState;
