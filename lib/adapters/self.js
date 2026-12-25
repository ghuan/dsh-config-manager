import { sectionMeta } from '../schema/section-registry.js';
import { isSec01SelfRel, SEC01_SELF_BLOCKED_RELS } from '../core/sec01.js';
import { FileCollectionAdapter } from './file-collection.js';
/**
 * self 分区白名单文件（相对 baseDir，即 $DSH_HOME/dsh-sync-lite/）。
 *
 * `sync/sync-config.json` 与 `sync/sync-autosync.json` **不在其中**（SEC-01）：同步目标与自动同步开关
 * 属于「目标机自己的决定」，跨机搬运等于让包决定把本机配置推到哪里。白名单只管导出侧；
 * 导入侧的包内容不受白名单约束，所以另有 `SELF_IMPORT_BLOCKED_RELS` 显式挡下。
 */
export const SELF_CONFIG_FILES = [
    'sync/sync-selection.json',
    'sync/ui-prefs.json',
    // P0-④：导出产物备注清单（exports/.backup-notes.json）——随 self 分区迁移，
    // 换机器后备份列表仍能看到手动导出时填写的备注
    'exports/.backup-notes.json',
];
/**
 * 导入侧**一律不写盘**的 rel（SEC-01）。
 *
 * 与白名单的关系：白名单管「导出带什么」，本清单管「包里有也绝不落地」。两者故意不共用一份
 * 数组 —— 白名单将来若因别的理由重新收进某个文件，也不该连带解除导入侧的保护。
 */
export const SELF_IMPORT_BLOCKED_RELS = SEC01_SELF_BLOCKED_RELS;
/** SEC-01 判据（单一入口）：精确 rel 或分档案作用域里的同语义文件，一律不落地。 */
export function isSelfImportBlocked(rel) {
    return isSec01SelfRel(rel);
}
/**
 * 拦截报告项里的**稳定机器码**前缀（`self-import-blocked:<rel>`）。
 *
 * 为什么要有码而不是只给文案：文案随语言/措辞变，调用方（报告、日志、将来的自动判定）需要
 * 一个能逐字比对的判据。
 */
export const SELF_IMPORT_BLOCKED_CODE = "self-import-blocked";
export class SelfAdapter extends FileCollectionAdapter {
    id = 'self';
    displayName = sectionMeta('self').displayName;
    defaultIncluded = true;
    portability = 'portable';
    /** 插件自身配置目录（相对 homeDir；宿主按 dataDir 解析注入，缺省 dsh-sync-lite） */
    baseDir;
    constructor(baseDir = 'dsh-sync-lite') {
        super();
        this.baseDir = baseDir;
    }
    /** self 的白名单文件彼此独立（同步配置 / 市场配置 / UI 偏好…），不构成 bundle
     *  → 覆写为「逐文件单元」，用户可以只带走其中几项。 */
    unitIdOf(relativePath) {
        return relativePath;
    }
    /**
     * 清单枚举 = **白名单文件**（覆写基类的目录递归）。
     *
     * 为什么必须覆写：self 目录下并存着插件自身的数据（snapshots/、config-snapshots/、
     * sync/work/ 的 Git 工作副本与远端快照、transactions/、exports/、遗留 profiles/），
     * 整目录递归会把它们全部当成「可勾选单元」（实测本机 2460 个文件 / 11.44 MB）。
     * 覆写后 export()（基类 collect，content 模式）与 preview()（size 模式）拿到**同一份清单**，
     * 选择器显示的条目/体积与真实导出逐项一致。
     *
     * 存在性判定优先 statSize（只 stat；白名单最多 7 个文件）；旧宿主未实现时退回读一次文件
     * （单文件代价可忽略，且 collect 之后还要读它）。读不到 / 未创建 → 跳过，
     * 与「文件不存在 = 非白名单命中」同语义（如从未配置市场/同步）。
     *
     * 路径一律用 POSIX 分隔符拼：relativePath 是**备份格式的一部分**（ZIP 内为 self/<rel>），
     * 同时是单元 id（self:<rel>）与 includeItems 的比对键 —— 不能随平台漂移成反斜杠。
     */
    async listRelPaths(ctx) {
        const empty = { paths: [], skippedLinks: [], skippedDepDirs: [], followedLinks: 0, unreadableDirs: [] };
        const found = [];
        for (const rel of SELF_CONFIG_FILES) {
            const full = `${this.baseDir}/${rel}`;
            try {
                if (ctx.fs.statSize !== undefined) {
                    if ((await ctx.fs.statSize(full)) === null)
                        continue;
                }
                else {
                    await ctx.fs.readFile(full);
                }
                found.push(full);
            }
            catch {
                // 未创建过的配置文件跳过
            }
        }
        return { ...empty, paths: found };
    }
    /**
     * 导入侧拦截（SEC-01）：包里带 `sync/sync-config.json` / `sync/sync-autosync.json` → 改判 Warning。
     *
     * 为什么必须在**计划阶段**改判而不是只在 applyItem 里拒绝：这两份文件是「同步目标」本身，
     * 一个把 repoUrl 指向攻击者仓库的包，导入完用户下一次同步就会把本机配置推过去 —— 而用户
     * 从来没被问过「要不要换同步目标」。去掉 `target` 后引擎不会为它登记快照、也不会调 applyItem；
     * 同时留下一项 report 级 warning（带稳定码 `self-import-blocked:<rel>`），让用户看得见
     * 「包里有这个文件、我没写」，绝不静默。
     */
    async analyzeImport(data, ctx) {
        const items = await super.analyzeImport(data, ctx);
        return items.map((item) => {
            const rel = item.target?.ref;
            if (rel === undefined || !isSelfImportBlocked(rel))
                return item;
            const blocked = {
                id: item.id,
                kind: 'Warning',
                adapter: this.id,
                description: ctx.msg('adapter.selfImportBlocked', { path: rel }),
                detail: `${SELF_IMPORT_BLOCKED_CODE}:${rel}`,
                severity: 'warning',
            };
            if (item.unitId !== undefined)
                blocked.unitId = item.unitId;
            return blocked;
        });
    }
    /**
     * 纵深防御（SEC-01）：即使有人绕过引擎直接把被拦项喂进 applyItem，也一字节都不写。
     * 报 warning=true（非致命、不触发整体回滚），与计划阶段的判定同源。
     */
    async applyItem(item, ctx) {
        const ref = item.target?.ref;
        if (ref !== undefined && isSelfImportBlocked(ref)) {
            return { ok: false, message: ctx.msg('adapter.selfImportBlocked', { path: ref }), warning: true };
        }
        return super.applyItem(item, ctx);
    }
}
//# sourceMappingURL=self.js.map