export const SYNC_NAMESPACE_MIGRATE_IDLE = {
    checkingChannel: null,
    applyingChannel: null,
    dialog: null,
};
/** 只有 `confirm` 且持有 ready preview 才允许发 migrate-apply（重检中/阻塞态/刷新中一律拒绝）。 */
export function flowCanConfirm(dialog) {
    return dialog !== null
        && dialog.phase === 'confirm'
        && dialog.preview !== null
        && dialog.preview.status === 'ready';
}
/** `applying` 在途禁止关闭；`rechecking` / `refreshing` 允许关闭（调用方负责作废令牌并清 busy）。 */
export function flowCanClose(dialog) {
    return dialog === null || dialog.phase !== 'applying';
}
/** 正在途（卡片行 busy / 弹窗禁确认）。 */
export function flowIsBusy(dialog) {
    if (dialog === null)
        return false;
    return dialog.phase === 'applying' || dialog.phase === 'rechecking' || dialog.phase === 'refreshing';
}
/** 确认按钮在途时的文案键：apply 在途「正在迁移…」；重检「正在重新检查…」；刷新 blocked 原因「正在检查…」。 */
export function flowBusyTextKey(dialog) {
    if (dialog === null)
        return null;
    if (dialog.phase === 'applying')
        return 'syncV2.namespace.migrating';
    if (dialog.phase === 'rechecking')
        return 'syncV2.namespace.rechecking';
    if (dialog.phase === 'refreshing')
        return 'syncV2.namespace.checking';
    return null;
}
/** 纯 reducer：事件只在对应 phase 生效，其余情况返回原状态。 */
export function reduceSyncNamespaceMigrate(state, event) {
    switch (event.type) {
        case 'preview-started':
            if (state.checkingChannel !== null || state.applyingChannel !== null || state.dialog !== null)
                return state;
            return { ...state, checkingChannel: event.channel };
        case 'preview-aborted':
            return state.checkingChannel === null ? state : { ...state, checkingChannel: null };
        case 'preview-ready':
            if (state.checkingChannel === null)
                return state;
            return {
                checkingChannel: null,
                applyingChannel: null,
                dialog: { channel: event.preview.channel, preview: event.preview, phase: 'confirm', notice: null },
            };
        case 'confirm': {
            const dialog = state.dialog;
            if (!flowCanConfirm(dialog) || dialog === null)
                return state;
            return {
                ...state,
                applyingChannel: dialog.channel,
                dialog: { ...dialog, phase: 'applying', notice: null },
            };
        }
        case 'apply-plan-changed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'applying')
                return state;
            return {
                ...state,
                dialog: { ...dialog, phase: 'rechecking', preview: null, notice: event.notice },
            };
        }
        case 'apply-blocked': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'applying')
                return state;
            return {
                ...state,
                dialog: { ...dialog, phase: 'refreshing', notice: null },
            };
        }
        case 'apply-other-failed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'applying')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, phase: 'confirm', notice: event.notice },
            };
        }
        case 'recheck-ready': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'rechecking')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, preview: event.preview, phase: 'confirm', notice: event.notice },
            };
        }
        case 'recheck-blocked': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'rechecking')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, preview: event.preview, phase: 'blocked', notice: event.notice },
            };
        }
        case 'recheck-failed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'rechecking')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, preview: null, phase: 'blocked', notice: event.notice },
            };
        }
        case 'refresh-blocked': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'refreshing')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, phase: 'blocked', notice: event.notice },
            };
        }
        case 'close-dialog': {
            const dialog = state.dialog;
            if (dialog === null || !flowCanClose(dialog))
                return state;
            return { ...SYNC_NAMESPACE_MIGRATE_IDLE };
        }
        case 'done':
            return { ...SYNC_NAMESPACE_MIGRATE_IDLE };
        default:
            return state;
    }
}
//# sourceMappingURL=flow.js.map