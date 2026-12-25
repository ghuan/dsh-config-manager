import { FileCollectionAdapter } from '../file-collection.ts';
import type { ApplyResult, ExportOptions, ExportSection, HostContext, ImportContext, PlanItem, SectionPreview } from '../../core/types.ts';
import type { FilesSection } from '../../schema/types.ts';
import type { RecursiveListing } from '../../utils/recursive-walk.ts';
/**
 * 判断一条分区内相对路径（相对 `~/.agents/`）是否允许收集/写回：
 * 放行 `~/.agents/` 下的任意安全相对路径，拒绝目录穿越、OS 垃圾文件与凭据/私钥类敏感文件。
 */
export declare function isAllowedSharedAgentsRel(relativePath: string): boolean;
export declare class SharedAgentsAdapter extends FileCollectionAdapter {
    readonly id: 'sharedAgents';
    readonly displayName: string;
    readonly defaultIncluded: boolean;
    readonly portability: import("../../schema/section-registry.ts").SectionPortability;
    readonly baseDir = ".agents";
    /** 共享技能目录名（相对 `~/.agents`，用于按单个技能划分单元） */
    static readonly SKILLS_DIR = "skills";
    /** 把 `ctx.fs` 切换到 `ctx.homeFs`（`osHome` 根分区，缺门面绝不回落 `$DSH_HOME`）。 */
    private withHomeFs;
    /**
     * 单元 id 规则：
     *  - `skills/<name>/...` → `skills/<name>`（按技能目录成组，与 `SkillsAdapter` 同一粒度）；
     *  - `skills/<flat>.md` → `skills/<flat>.md`（平铺技能文件自身）；
     *  - 其余路径（如 `AGENTS.md`、`.skill-lock.json`、其它顶层子目录）走基类缺省规则（首个路径段）。
     */
    protected unitIdOf(relativePath: string): string;
    /**
     * 递归枚举整个 `~/.agents/**`（走 `ctx.homeFs`），自动跳过 `node_modules`、OS 垃圾文件与敏感文件。
     */
    protected listRelPaths(ctx: HostContext): Promise<RecursiveListing>;
    export(ctx: HostContext, options: ExportOptions): Promise<ExportSection<FilesSection>>;
    preview(ctx: HostContext, options: ExportOptions): Promise<SectionPreview<FilesSection>>;
    analyzeImport(data: FilesSection, ctx: ImportContext): Promise<PlanItem[]>;
    applyItem(item: PlanItem, ctx: ImportContext): Promise<ApplyResult>;
}
