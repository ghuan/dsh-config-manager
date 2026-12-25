/**
 * 统一同步命名空间 · 界面纯逻辑（零 React / 零 DOM，node 可测）。
 *
 * 口径来自 `docs/plans/2026-12-22-sync-git-shared-branch/implementation_plan.md` §6 与
 * `docs/plans/2026-12-22-sync-cloud-unified-namespace/implementation_plan.md` §6（用户方案 1：
 * 单通道紧凑单行；多通道按 Git → WebDAV → S3 → Gist 每行一个已配置通道，各自状态/blocked 原因/迁移入口）。
 *
 * 这里只做：解析（兼容旧单 view 与新 `{views:[…]}`）、排序/过滤、行展示模型（文案键）、
 * blocked 机器码映射、计数格式、迁移错误归类、Git 分支校验（与后端 `normalizeGitBranch` 同规则）。
 * 网络、Toast、弹窗状态由 React 壳（`use-sync-namespace.ts`）装配。
 */
import { SYNC_CHANNELS } from '../../utils/shared-constants.js';
/** 已配置通道的固定展示顺序（未配置通道不显示）；复用唯一事实源 `SYNC_CHANNELS`，不另立镜像。 */
export const SYNC_NAMESPACE_CHANNEL_ORDER = SYNC_CHANNELS;
export const CHANNEL_SHORT_NAMES = {
    git: 'Git',
    webdav: 'WebDAV',
    s3: 'S3',
    gist: 'Gist',
};
export const CHANNEL_NAME_KEYS = {
    git: 'channel.git',
    webdav: 'channel.webdav',
    s3: 'channel.s3',
    gist: 'channel.gist',
};
export function namespaceChannelShort(channel) {
    return CHANNEL_SHORT_NAMES[channel];
}
export function namespaceChannelNameKey(channel) {
    return CHANNEL_NAME_KEYS[channel];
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
export function namespaceCardEnabled(status) {
    if (status === null || status === undefined)
        return false;
    if (status.configured === true)
        return true;
    return Array.isArray(status.configIssues) && status.configIssues.length > 0;
}
/**
 * 成功同步后的显式刷新 token 判定：仅当 `enabled` 且 `refreshNonce` 相对上一次确实变化时，
 * 才应发起一次新的 namespace 读取。不看 `refreshSignal` 上升沿、也不看是否有请求在途
 * （调用方的 `loadSeqRef` 负责丢弃迟到响应）。
 */
export function namespaceNonceChanged(previous, next, enabled) {
    if (!enabled)
        return false;
    if (next === undefined)
        return false;
    return previous !== next;
}
/* ------------------------------------------------------------ 解析 / 归一 */
const CHANNELS = SYNC_CHANNELS;
const LOCATION_KINDS = ['git-branch', 'webdav-collection', 's3-prefix'];
const MODES = ['unified', 'legacy', 'unsupported', 'error'];
const BASELINE_STATES = ['matched', 'none', 'unowned'];
function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function parseLocation(raw) {
    if (!isRecord(raw))
        return null;
    const kind = raw['kind'];
    if (typeof kind !== 'string' || !LOCATION_KINDS.includes(kind))
        return null;
    const label = raw['label'];
    if (typeof label !== 'string' || label.trim() === '')
        return null;
    const branch = raw['branch'];
    const path = raw['path'];
    return {
        kind: kind,
        label,
        ...(typeof branch === 'string' && branch !== '' ? { branch } : {}),
        ...(typeof path === 'string' && path !== '' ? { path } : {}),
    };
}
function parseLegacy(raw) {
    if (!isRecord(raw))
        return null;
    const location = parseLocation(raw['location']);
    if (location === null || typeof raw['present'] !== 'boolean')
        return null;
    const reason = raw['reason'];
    return {
        present: raw['present'],
        location,
        canMigrate: raw['canMigrate'] === true,
        ...(typeof reason === 'string' && reason !== '' ? { reason } : {}),
    };
}
function normalizeView(raw) {
    if (!isRecord(raw))
        return null;
    const channel = raw['channel'];
    if (typeof channel !== 'string' || !CHANNELS.includes(channel))
        return null;
    const rawMode = raw['mode'];
    const knownMode = typeof rawMode === 'string' && MODES.includes(rawMode);
    const rawReason = raw['reason'];
    const reason = typeof rawReason === 'string' && rawReason.trim() !== '' ? rawReason.trim() : undefined;
    const configuredBranch = raw['configuredBranch'];
    const rawInitialized = raw['initialized'];
    // 旧宿主缺 initialized 时按 true（不把已初始化误报成「尚无 v2 数据」）。
    const initialized = typeof rawInitialized === 'boolean' ? rawInitialized : true;
    const rawBaseline = raw['baseline'];
    // 旧宿主缺 baseline 时按 'none'（不误报「本机有旧 v2 基线」）。
    const baseline = typeof rawBaseline === 'string'
        && BASELINE_STATES.includes(rawBaseline)
        ? rawBaseline
        : 'none';
    return {
        channel: channel,
        // 未知 mode 按读取失败兜底（不冒充「统一」也不冒充「未配置」）。
        mode: knownMode ? rawMode : 'error',
        ...(knownMode ? (reason === undefined ? {} : { reason }) : { reason: 'invalid-mode' }),
        initialized,
        baseline,
        active: parseLocation(raw['active']),
        target: parseLocation(raw['target']),
        configuredBranch: typeof configuredBranch === 'string' ? configuredBranch : null,
        legacy: parseLegacy(raw['legacy']),
    };
}
function candidatesOf(payload) {
    if (Array.isArray(payload))
        return payload;
    if (!isRecord(payload))
        return [];
    if ('views' in payload) {
        const views = payload['views'];
        if (Array.isArray(views))
            return views;
        if (isRecord(views))
            return Object.values(views);
        return [];
    }
    if (typeof payload['channel'] === 'string')
        return [payload];
    // 宽松兜底：无 `views` 包装的「通道 → view」映射（仅当至少看起来像 view 时）。
    const values = Object.values(payload);
    return values.some((value) => isRecord(value) && typeof value['channel'] === 'string') ? values : [];
}
/**
 * 解析 `GET /sync/v2/namespace` 的 `data`：
 *  - 新形状 `{ views: SyncV2NamespaceView[] }`（或映射）；
 *  - 旧形状：单个 `SyncV2NamespaceView`（带 `channel` 的载荷）；
 *  - 裸数组（宽松兼容）。
 * 结果按 Git → WebDAV → S3 → Gist 排序、同通道去重（保留首项）；
 * `channel-unconfigured` 不展示（数据位置卡只呈现已配置通道）；空/缺 views 返回 `[]` 不崩。
 */
export function parseSyncNamespaceViews(payload) {
    const byChannel = new Map();
    for (const candidate of candidatesOf(payload)) {
        const view = normalizeView(candidate);
        if (view === null)
            continue;
        if (view.reason === 'channel-unconfigured')
            continue;
        if (!byChannel.has(view.channel))
            byChannel.set(view.channel, view);
    }
    return SYNC_NAMESPACE_CHANNEL_ORDER
        .map((channel) => byChannel.get(channel))
        .filter((view) => view !== undefined);
}
const BLOCKED_KEYS = {
    'branch-explicit': {
        full: 'syncV2.namespace.blocked.branchExplicit',
        short: 'syncV2.namespace.blocked.branchExplicitShort',
    },
    'default-branch-unknown': {
        full: 'syncV2.namespace.blocked.defaultBranchUnknown',
        short: 'syncV2.namespace.blocked.defaultBranchUnknownShort',
    },
    'target-has-different-v2': {
        full: 'syncV2.namespace.blocked.targetHasDifferentV2',
        short: 'syncV2.namespace.blocked.targetHasDifferentV2Short',
    },
    'target-has-other-data': {
        full: 'syncV2.namespace.blocked.targetHasOtherData',
        short: 'syncV2.namespace.blocked.targetHasOtherDataShort',
    },
    'legacy-missing': {
        full: 'syncV2.namespace.blocked.legacyMissing',
        short: 'syncV2.namespace.blocked.legacyMissingShort',
    },
    'channel-unsupported': {
        full: 'syncV2.namespace.blocked.channelUnsupported',
        short: 'syncV2.namespace.blocked.channelUnsupportedShort',
    },
    'channel-unconfigured': {
        full: 'syncV2.namespace.blocked.channelUnconfigured',
        short: 'syncV2.namespace.blocked.channelUnconfiguredShort',
    },
};
/** 机器码 → 文案；未知码/缺省给通用文案（绝不渲染裸码）。 */
export function namespaceBlockedText(code, t, variant = 'full') {
    const keys = code === undefined || code === null ? undefined : BLOCKED_KEYS[code];
    if (keys !== undefined)
        return t(keys[variant]);
    return t(variant === 'short' ? 'syncV2.namespace.blocked.genericShort' : 'syncV2.namespace.blocked.generic');
}
/** 位置摘要：Git `分支 <branch> · <path>`；WebDAV `路径 <path>`；S3 `前缀 <path>`（通用按 kind/label/path）。 */
export function namespaceLocationText(location, channel, t) {
    if (location === null) {
        const unknown = t('syncV2.namespace.unknown');
        return { text: unknown, title: unknown };
    }
    if (channel === 'git' || location.kind === 'git-branch') {
        const branch = location.branch ?? location.label;
        const path = location.path ?? '';
        const text = path === ''
            ? t('syncV2.namespace.loc.gitNoPath', { branch })
            : t('syncV2.namespace.loc.git', { branch, path });
        return { text, title: text };
    }
    const path = location.path ?? location.label;
    const text = channel === 's3' || location.kind === 's3-prefix'
        ? t('syncV2.namespace.loc.s3', { path })
        : t('syncV2.namespace.loc.webdav', { path });
    return { text, title: text };
}
const MODE_BADGE = {
    unified: { key: 'syncV2.namespace.mode.unified', kind: 'ok' },
    legacy: { key: 'syncV2.namespace.mode.legacy', kind: 'warn' },
    unsupported: { key: 'syncV2.namespace.mode.unsupported', kind: 'neutral' },
    error: { key: 'syncV2.namespace.mode.error', kind: 'error' },
};
/** 单行展示模型：纯函数，调用方只渲染。 */
export function namespaceRowModel(view, t) {
    const channel = view.channel;
    const badge = MODE_BADGE[view.mode];
    const legacy = view.legacy;
    const activeLocation = view.active ?? (view.mode === 'legacy' ? legacy?.location ?? null : null);
    const loc = namespaceLocationText(activeLocation, channel, t);
    const migrateLabelKey = channel === 'git'
        ? 'syncV2.namespace.migrate'
        : 'syncV2.namespace.migrateCloud';
    let branchChip = null;
    let branchChipKey = null;
    let branchChipTitleKey = null;
    if (channel === 'git' && view.mode === 'unified' && view.active !== null) {
        const explicit = view.configuredBranch !== null && view.configuredBranch.trim() !== '';
        branchChip = explicit ? 'explicit' : 'auto';
        branchChipKey = explicit ? 'syncV2.namespace.branch.explicit' : 'syncV2.namespace.branch.auto';
        branchChipTitleKey = explicit ? 'syncV2.namespace.branch.explicitTitle' : 'syncV2.namespace.branch.autoTitle';
    }
    let hint = null;
    let hintTitle = null;
    let action = { kind: 'none' };
    let tone = 'normal';
    if (view.mode === 'legacy') {
        tone = 'warn';
        if (legacy?.canMigrate === true) {
            hint = t('syncV2.namespace.legacyNoticeShort');
            hintTitle = t('syncV2.namespace.legacyNotice');
            action = { kind: 'migrate', labelKey: migrateLabelKey, title: hintTitle };
        }
        else {
            hint = namespaceBlockedText(legacy?.reason, t, 'short');
            hintTitle = namespaceBlockedText(legacy?.reason, t, 'full');
            action = { kind: 'blocked', labelKey: migrateLabelKey, title: hintTitle };
        }
    }
    else if (view.mode === 'unified') {
        if (view.initialized === false && view.baseline === 'unowned') {
            // 远端尚无 v2 清单 + 本机存在无主旧 v2 基线：给出显式「重新开始…」入口（只重置本机旧基线，远端不动）。
            tone = 'warn';
            hint = t('syncV2.namespace.baselineUnownedHint');
            hintTitle = t('syncV2.namespace.baselineUnownedHintTitle');
            action = { kind: 'reset-baseline', labelKey: 'syncV2.namespace.resetBaseline', title: hintTitle };
        }
        else if (view.initialized === false) {
            hint = t('syncV2.namespace.mode.unifiedUninitialized');
            hintTitle = hint;
        }
        else if (legacy?.present === true && legacy.reason !== 'already-unified') {
            tone = 'warn';
            hint = t('syncV2.namespace.legacyLeftover');
            hintTitle = t('syncV2.namespace.legacyLeftoverTitle');
        }
        if (view.initialized !== false && legacy?.canMigrate === true) {
            hint ??= t('syncV2.namespace.legacyNoticeShort');
            hintTitle ??= t('syncV2.namespace.legacyNotice');
            action = { kind: 'migrate', labelKey: migrateLabelKey, title: hintTitle };
        }
    }
    else if (view.mode === 'unsupported') {
        hint = t('syncV2.namespace.unsupportedNotice');
        hintTitle = hint;
    }
    else {
        tone = 'error';
        if (view.reason === 'config-invalid') {
            // 同步队多通道 API：已配置但配置读取/校验失败的通道返回 mode:'error' reason:'config-invalid'（不得静默消失）。
            hint = t('syncV2.namespace.error.configInvalid');
            hintTitle = t('syncV2.namespace.error.configInvalidTitle');
        }
        else {
            hint = t('syncV2.namespace.rowReadFailed');
            hintTitle = hint;
        }
    }
    return {
        channel,
        channelShort: namespaceChannelShort(channel),
        channelNameKey: namespaceChannelNameKey(channel),
        mode: view.mode,
        tone,
        badgeKey: view.mode === 'unified' && view.initialized === false
            ? 'syncV2.namespace.mode.unifiedUninitialized'
            : badge.key,
        badgeKind: badge.kind,
        location: loc.text,
        locationTitle: loc.title,
        branchChip,
        branchChipKey,
        branchChipTitleKey,
        hint,
        hintTitle,
        action,
    };
}
/* ------------------------------------------------------------ 计数 / 错误 */
/** `内容` 行的对象数/字节：null = 未知（0 是有效值）；两者都未知只显示「未知」。 */
export function namespaceCountsText(objects, bytes, t, formatBytes) {
    const hasObjects = typeof objects === 'number' && Number.isFinite(objects);
    const hasBytes = typeof bytes === 'number' && Number.isFinite(bytes);
    if (!hasObjects && !hasBytes)
        return t('syncV2.namespace.unknown');
    const objectsText = hasObjects ? t('syncV2.namespace.objectsCount', { objects: String(objects) }) : t('syncV2.namespace.objectsUnknown');
    const bytesText = hasBytes ? formatBytes(bytes) : t('syncV2.namespace.bytesUnknown');
    return `${objectsText} · ${bytesText}`;
}
/**
 * 迁移请求错误归类：同时接受 `SyncV2Result` 的 unavailable 分支 `{available:false, reason, detail}` 与
 * 抛出的 `ConfigManagerApiError`（`status` / `message`）。未知形态归 `other`，由调用方 redact 后展示。
 */
export function namespaceMigrationErrorKind(error) {
    if (error === null || error === undefined)
        return 'other';
    const rec = typeof error === 'object' ? error : null;
    const detail = rec !== null && typeof rec['detail'] === 'string' ? rec['detail'] : '';
    const message = rec !== null && typeof rec['message'] === 'string'
        ? rec['message']
        : typeof error === 'string'
            ? error
            : '';
    if (detail === 'plan-changed' || /plan-changed/i.test(message))
        return 'plan-changed';
    if (detail === 'migration-blocked')
        return 'blocked';
    if (detail === 'channel-unsupported')
        return 'unsupported';
    if (detail === 'channel-unconfigured')
        return 'unconfigured';
    return 'other';
}
/** 错误里可展示的诊断片段（调用方必须再经 redact）。 */
export function namespaceErrorDetail(error) {
    if (error === null || error === undefined)
        return '';
    if (typeof error === 'string')
        return error;
    if (typeof error === 'object') {
        const rec = error;
        for (const key of ['detail', 'message', 'reason']) {
            if (typeof rec[key] === 'string' && rec[key] !== '')
                return rec[key];
        }
    }
    return String(error);
}
/**
 * Git 分支名校验（与后端 `src/sync/sync-config.ts` 的 `normalizeGitBranch` 逐条同规则）：
 * trim 后空 = 自动；≤200 字符；不以 `-` 开头、不为 `@`；不含空白/控制字符/`..`/`@{`/`~^:?*[\\`；
 * 每段非空、非 `.`/`..`、不以 `.` 开头、不以 `.` 或 `.lock` 结尾；末尾不为 `/` 或 `.`。
 */
export function validateGitBranchInput(raw) {
    if (raw === undefined || raw === null)
        return { ok: true, value: '' };
    if (typeof raw !== 'string')
        return { ok: false, reason: 'gitBranchInvalid' };
    const p = raw.trim();
    if (p === '')
        return { ok: true, value: '' };
    if (p.length > 200 || p.startsWith('-') || p === '@')
        return { ok: false, reason: 'gitBranchInvalid' };
    if (/[\s\u0000-\u001f\u007f]/.test(p) || p.includes('..') || p.includes('@{'))
        return { ok: false, reason: 'gitBranchInvalid' };
    if (/[~^:?*[\\]/.test(p))
        return { ok: false, reason: 'gitBranchInvalid' };
    for (const seg of p.split('/')) {
        if (seg === '' || seg === '.' || seg === '..')
            return { ok: false, reason: 'gitBranchInvalid' };
        if (seg.startsWith('.') || seg.endsWith('.') || seg.endsWith('.lock'))
            return { ok: false, reason: 'gitBranchInvalid' };
    }
    if (p.endsWith('/') || p.endsWith('.'))
        return { ok: false, reason: 'gitBranchInvalid' };
    return { ok: true, value: p };
}
//# sourceMappingURL=model.js.map