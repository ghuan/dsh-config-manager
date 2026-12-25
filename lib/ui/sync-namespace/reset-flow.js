export const SYNC_BASELINE_RESET_IDLE = {
    checkingChannel: null,
    applyingChannel: null,
    dialog: null,
};
export function resetCanConfirm(dialog) {
    return dialog !== null
        && dialog.phase === 'confirm'
        && dialog.preview !== null
        && dialog.preview.status === 'ready'
        && typeof dialog.preview.planId === 'string'
        && dialog.preview.planId !== '';
}
export function resetCanClose(dialog) {
    return dialog === null || dialog.phase !== 'applying';
}
export function resetIsBusy(dialog) {
    if (dialog === null)
        return false;
    return dialog.phase === 'applying' || dialog.phase === 'rechecking';
}
/** blocked 机器码 → 文案键（未知码通用文案，绝不渲染裸码）。 */
export function resetBlockedTextKey(code) {
    switch (code) {
        case 'no-legacy-baseline': return 'syncV2.namespace.resetBlocked.noLegacyBaseline';
        case 'remote-has-v2': return 'syncV2.namespace.resetBlocked.remoteHasV2';
        case 'baseline-corrupt': return 'syncV2.namespace.resetBlocked.baselineCorrupt';
        default: return 'syncV2.namespace.resetBlocked.generic';
    }
}
export function reduceSyncBaselineReset(state, event) {
    switch (event.type) {
        case 'preview-started':
            if (state.checkingChannel !== null || state.applyingChannel !== null || state.dialog !== null)
                return state;
            return { ...state, checkingChannel: event.channel };
        case 'preview-aborted':
            return state.checkingChannel === null ? state : { ...state, checkingChannel: null };
        case 'preview-ready': {
            if (state.checkingChannel === null)
                return state;
            const preview = event.preview;
            if (preview.status === 'blocked') {
                return {
                    checkingChannel: null,
                    applyingChannel: null,
                    dialog: { channel: preview.channel, preview: null, phase: 'blocked', blockedReason: preview.blockedReason ?? null, notice: null },
                };
            }
            return {
                checkingChannel: null,
                applyingChannel: null,
                dialog: { channel: preview.channel, preview, phase: 'confirm', blockedReason: null, notice: null },
            };
        }
        case 'preview-blocked':
            if (state.checkingChannel === null)
                return state;
            return {
                checkingChannel: null,
                applyingChannel: null,
                dialog: { channel: event.channel, preview: null, phase: 'blocked', blockedReason: event.blockedReason, notice: null },
            };
        case 'confirm': {
            const dialog = state.dialog;
            if (dialog === null || !resetCanConfirm(dialog))
                return state;
            return { ...state, applyingChannel: dialog.channel, dialog: { ...dialog, phase: 'applying', notice: null } };
        }
        case 'apply-plan-changed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'applying')
                return state;
            return { ...state, dialog: { ...dialog, phase: 'rechecking', preview: null, notice: event.notice } };
        }
        case 'apply-other-failed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'applying')
                return state;
            return { ...state, applyingChannel: null, dialog: { ...dialog, phase: 'confirm', notice: event.notice } };
        }
        case 'recheck-ready': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'rechecking')
                return state;
            if (event.preview.status === 'blocked') {
                return {
                    ...state,
                    applyingChannel: null,
                    dialog: {
                        ...dialog,
                        preview: null,
                        phase: 'blocked',
                        blockedReason: event.preview.blockedReason ?? null,
                        notice: event.notice,
                    },
                };
            }
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, preview: event.preview, phase: 'confirm', blockedReason: null, notice: event.notice },
            };
        }
        case 'recheck-failed': {
            const dialog = state.dialog;
            if (dialog === null || dialog.phase !== 'rechecking')
                return state;
            return {
                ...state,
                applyingChannel: null,
                dialog: { ...dialog, preview: null, phase: 'blocked', blockedReason: null, notice: event.notice },
            };
        }
        case 'close-dialog': {
            const dialog = state.dialog;
            if (dialog === null || !resetCanClose(dialog))
                return state;
            return { ...SYNC_BASELINE_RESET_IDLE };
        }
        case 'done':
            return { ...SYNC_BASELINE_RESET_IDLE };
        default:
            return state;
    }
}
//# sourceMappingURL=reset-flow.js.map