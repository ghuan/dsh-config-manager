/**
 * 统一同步命名空间 · 「重新开始（仅重置本机旧 v2 基线）」弹窗流程状态机（纯函数，node 可测）。
 *
 * 与迁移流程 `flow.ts` 完全独立：不复用迁移 planId、迁移弹窗状态或迁移文案。
 * 阶段：`confirm`（preview ready 才可确认）→ `applying`（apply 在途禁闭）→ 成功 done；
 * 409 plan-changed → `rechecking`（旧 preview 立即作废，不可再提交旧 planId）→ 新 preview 回 confirm
 * 或 blocked；preview/apply 其它失败 → blocked 或回 confirm（保留当前 preview 可重试）。
 * `rechecking` 允许关闭（调用方作废在途令牌并清 busy，迟到响应丢弃）。
 */
import type { SyncNamespaceBaselineResetPreview, SyncNamespaceChannel, SyncNamespaceTextKey } from './model.ts';
export type SyncBaselineResetPhase = 'confirm' | 'applying' | 'rechecking' | 'blocked';
export interface SyncBaselineResetNotice {
    kind: 'warn' | 'error';
    text: string;
}
export interface SyncBaselineResetDialog {
    channel: SyncNamespaceChannel;
    /** `rechecking` / 失败的 `blocked` 期间为 null：旧 preview 已作废 */
    preview: SyncNamespaceBaselineResetPreview | null;
    phase: SyncBaselineResetPhase;
    blockedReason: string | null;
    notice: SyncBaselineResetNotice | null;
}
export interface SyncBaselineResetState {
    checkingChannel: SyncNamespaceChannel | null;
    applyingChannel: SyncNamespaceChannel | null;
    dialog: SyncBaselineResetDialog | null;
}
export declare const SYNC_BASELINE_RESET_IDLE: SyncBaselineResetState;
export type SyncBaselineResetEvent = {
    type: 'preview-started';
    channel: SyncNamespaceChannel;
} | {
    type: 'preview-aborted';
} | {
    type: 'preview-ready';
    preview: SyncNamespaceBaselineResetPreview;
} | {
    type: 'preview-blocked';
    channel: SyncNamespaceChannel;
    blockedReason: string | null;
} | {
    type: 'confirm';
} | {
    type: 'apply-plan-changed';
    notice: SyncBaselineResetNotice;
} | {
    type: 'apply-other-failed';
    notice: SyncBaselineResetNotice;
} | {
    type: 'recheck-ready';
    preview: SyncNamespaceBaselineResetPreview;
    notice: SyncBaselineResetNotice;
} | {
    type: 'recheck-failed';
    notice: SyncBaselineResetNotice;
} | {
    type: 'close-dialog';
} | {
    type: 'done';
};
export declare function resetCanConfirm(dialog: SyncBaselineResetDialog | null): boolean;
export declare function resetCanClose(dialog: SyncBaselineResetDialog | null): boolean;
export declare function resetIsBusy(dialog: SyncBaselineResetDialog | null): boolean;
/** blocked 机器码 → 文案键（未知码通用文案，绝不渲染裸码）。 */
export declare function resetBlockedTextKey(code: string | null | undefined): SyncNamespaceTextKey;
export declare function reduceSyncBaselineReset(state: SyncBaselineResetState, event: SyncBaselineResetEvent): SyncBaselineResetState;
