/**
 * sharedAgents 分区 adapter：同步与迁移系统主目录下的共享 Agents 目录（`~/.agents/**`）。
 *
 * 为什么单独成分区而不是塞进 `skills` / `agentInstructions`：
 *  1. 落盘根不同：`~/.agents` 位于系统主目录（`ctx.homeFs`），而非 `$DSH_HOME`（`ctx.fs`）；
 *  2. 共享归属不同：`~/.agents` 同时被 DSH、Codex、Claude Code / skills CLI 等工具共用，
 *     必须默认不勾选（`defaultIncluded = false`），由用户在同步设置或自定义导出里显式启用
 *     （`syncOptIn = 'auto'`，勾选后手动与自动同步均生效）；
 *  3. 同步 `~/.agents` 下的全部文件（`skills/**`、`AGENTS.md`、`.skill-lock.json` 等），
 *     仅排除 OS 垃圾文件（`.DS_Store` / `Thumbs.db` / `desktop.ini`）与凭据/私钥类敏感文件。
 */
import path from 'node:path';
import { FileCollectionAdapter } from '../file-collection.js';
import { listFilesDetailed } from '../link-report.js';
import { engineMsg } from '../messages.js';
import { isSensitiveFileName } from '../../core/backup-plan.js';
import { sectionMeta } from '../../schema/section-registry.js';
import { isENOENT } from '../../utils/guards.js';
import { isPathSafe, isSensitiveHomeRel, normalizePath, normalizePathIdentity } from '../../utils/paths.js';
/** 忽略的 OS 垃圾文件名（不进备份、不触发同步噪声） */
const IGNORED_BASENAMES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
/**
 * 判断一条分区内相对路径（相对 `~/.agents/`）是否允许收集/写回：
 * 放行 `~/.agents/` 下的任意安全相对路径，拒绝目录穿越、OS 垃圾文件与凭据/私钥类敏感文件。
 */
export function isAllowedSharedAgentsRel(relativePath) {
    if (relativePath === '' || relativePath.endsWith('/') || relativePath.endsWith('\\'))
        return false;
    const norm = normalizePath(relativePath);
    if (norm === '' || !isPathSafe(norm))
        return false;
    const base = norm.slice(norm.lastIndexOf('/') + 1);
    if (base === '' || IGNORED_BASENAMES.has(base))
        return false;
    if (isSensitiveHomeRel(norm) || isSensitiveFileName(norm))
        return false;
    return true;
}
export class SharedAgentsAdapter extends FileCollectionAdapter {
    id = 'sharedAgents';
    displayName = sectionMeta('sharedAgents').displayName;
    defaultIncluded = sectionMeta('sharedAgents').defaultIncluded;
    portability = sectionMeta('sharedAgents').portability;
    baseDir = '.agents';
    /** 共享技能目录名（相对 `~/.agents`，用于按单个技能划分单元） */
    static SKILLS_DIR = 'skills';
    /** 把 `ctx.fs` 切换到 `ctx.homeFs`（`osHome` 根分区，缺门面绝不回落 `$DSH_HOME`）。 */
    withHomeFs(ctx) {
        if (ctx.homeFs === undefined)
            return null;
        return { ...ctx, fs: ctx.homeFs };
    }
    /**
     * 单元 id 规则：
     *  - `skills/<name>/...` → `skills/<name>`（按技能目录成组，与 `SkillsAdapter` 同一粒度）；
     *  - `skills/<flat>.md` → `skills/<flat>.md`（平铺技能文件自身）；
     *  - 其余路径（如 `AGENTS.md`、`.skill-lock.json`、其它顶层子目录）走基类缺省规则（首个路径段）。
     */
    unitIdOf(relativePath) {
        const norm = normalizePathIdentity(relativePath);
        if (norm.startsWith(`${SharedAgentsAdapter.SKILLS_DIR}/`)) {
            const rest = norm.slice(SharedAgentsAdapter.SKILLS_DIR.length + 1);
            const sep = rest.indexOf('/');
            const head = sep === -1 ? rest : rest.slice(0, sep);
            return `${SharedAgentsAdapter.SKILLS_DIR}/${head}`;
        }
        return super.unitIdOf(norm);
    }
    /**
     * 递归枚举整个 `~/.agents/**`（走 `ctx.homeFs`），自动跳过 `node_modules`、OS 垃圾文件与敏感文件。
     */
    async listRelPaths(ctx) {
        const empty = { paths: [], skippedLinks: [], skippedDepDirs: [], followedLinks: 0, unreadableDirs: [] };
        const facade = ctx.homeFs;
        if (facade === undefined)
            return empty;
        try {
            const walked = await listFilesDetailed(facade, this.baseDir);
            return {
                ...walked,
                paths: walked.paths.filter((p) => isAllowedSharedAgentsRel(this.relPathOf(p))),
            };
        }
        catch (err) {
            if (isENOENT(err))
                return empty;
            throw err;
        }
    }
    async export(ctx, options) {
        const homeCtx = this.withHomeFs(ctx);
        if (homeCtx === null) {
            return {
                sectionId: this.id,
                data: { version: 1, files: [] },
                counts: { files: 0 },
                warnings: [engineMsg('adapter.sharedAgentsNoOsHome')],
            };
        }
        return super.export(homeCtx, options);
    }
    async preview(ctx, options) {
        const homeCtx = this.withHomeFs(ctx);
        if (homeCtx === null) {
            return {
                section: {
                    sectionId: this.id,
                    data: { version: 1, files: [] },
                    counts: { files: 0 },
                    warnings: [engineMsg('adapter.sharedAgentsNoOsHome')],
                },
                sizeBytes: 0,
                items: [],
            };
        }
        return super.preview(homeCtx, options);
    }
    async analyzeImport(data, ctx) {
        const homeTarget = this.withHomeFs(ctx.target);
        if (homeTarget === null) {
            return data.files.map((file) => ({
                id: `${this.id}:${file.relativePath}`,
                unitId: `${this.id}:${this.unitIdOf(file.relativePath)}`,
                kind: 'Error',
                adapter: this.id,
                description: engineMsg('adapter.sharedAgentsNoOsHome'),
                severity: 'error',
            }));
        }
        const allowed = [];
        const rejected = [];
        for (const file of data.files) {
            if (!isAllowedSharedAgentsRel(file.relativePath)) {
                rejected.push({
                    id: `${this.id}:${file.relativePath}`,
                    unitId: `${this.id}:${this.unitIdOf(file.relativePath)}`,
                    kind: 'Error',
                    adapter: this.id,
                    description: engineMsg('adapter.sharedAgentsPathNotAllowed', { path: file.relativePath }),
                    severity: 'error',
                });
                continue;
            }
            allowed.push(file);
        }
        if (allowed.length === 0)
            return rejected;
        const analyzed = await super.analyzeImport({ ...data, files: allowed }, { ...ctx, target: homeTarget });
        return [...rejected, ...analyzed];
    }
    async applyItem(item, ctx) {
        const ref = item.target?.ref;
        if (!ref)
            return { ok: false, message: ctx.msg('adapter.missingTargetRef') };
        if (!isAllowedSharedAgentsRel(ref)) {
            return { ok: false, message: engineMsg('adapter.sharedAgentsPathNotAllowed', { path: ref }) };
        }
        const homeTarget = this.withHomeFs(ctx.target);
        if (homeTarget === null) {
            return { ok: false, message: engineMsg('adapter.sharedAgentsNoOsHome') };
        }
        // 纵深防御：ensure ref 与 baseDir 拼接不越界
        const resolvedRel = normalizePath(path.join(this.baseDir, ref));
        if (!resolvedRel.startsWith(`${this.baseDir}/`)) {
            return { ok: false, message: engineMsg('adapter.sharedAgentsPathNotAllowed', { path: ref }) };
        }
        return super.applyItem(item, { ...ctx, target: homeTarget });
    }
}
//# sourceMappingURL=index.js.map