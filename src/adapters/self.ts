/**
 * self 分区 adapter（插件自身配置，设计「self 分区」）：
 * 数据源 = $DSH_HOME/dsh-sync-lite/ 下的插件自身配置文件（白名单收集，非递归）：
 *   - sync/sync-selection.json  同步分区选择（默认/高级模式 + 勾选分区）
 *   - sync/ui-prefs.json        插件 UI 偏好（如上次选择的同步通道；从 localStorage 迁入）
 *   - sync/backup-schedule.json 备份调度配置
 *   - market/market-config.json 配置市场配置
 *   - exports/.backup-notes.json 导出产物备注清单
 *
 * **可信边界（SEC-01）**：`sync/sync-config.json` 与 `sync/sync-autosync.json` 是「同步目标」本身，
 * 永不可由**包**决定 —— 一个把 repoUrl 指向攻击者仓库的包，导入完用户下一次同步就把家目录配置
 * 推过去。它们不在白名单里（不导出），导入侧另由 `SELF_IMPORT_BLOCKED_RELS` 显式挡下并留 warning。
 *
 * 排除项：sync/sync-history.json（执行记录，属数据非配置）、market/cache/（缓存）、
 * snapshots/（快照）、tmp/ exports/（临时/导出产物）、rollback-points/（回滚点库——磁盘体检
 * 会统计它，但它是**数据**不是配置）、checkpoints/（遗留旧检查点库，已不再读取，也不删）
 * ——只备份「配置」，不备份数据。
 *
 * 与磁盘体检（`src/core/disk-usage.ts`）的关系：那边新增统计 `rollback-points` / 遗留
 * `checkpoints` **不改变本分区的载荷**——本清单是白名单（`SELF_CONFIG_FILES`），
 * 被统计的目录一律不在其中，既不重复也不遗漏（守卫见 `self.test.ts`）。
 *
 * 实现：继承 FileCollectionAdapter 复用 analyzeImport/applyItem/validate（幂等 hash 比对、
 * 快照/回滚路径一致）；**清单来自覆写的 listRelPaths()（白名单），export() 与 preview() 都经
 * 基类 collect()**（self 目录内存在大量非配置子目录，不能像 skills/sessions 那样整体递归）。
 *
 * **例外：两个调度配置的身份字节见覆写的 comparableContent()** —— sync-autosync.json /
 * backup-schedule.json 内含每次执行收尾都被改写的运行态字段（lastRunAt / lastRunStatus /
 * lastRunHistoryId / consecutiveFailures …），整文件哈希会恒判 Conflict（每轮同步都重现，
 * 用户点「应用」还会把远端陈旧运行态倒灌回本机；issue #73）；同一批字段还会让 self 分区
 * 的 hashSection 每轮都变 —— 自动同步的「本地有改动」检测因此**永远为真**，每次远端轮询
 * （缺省 60s）都真推一个新快照（issue #127：真机 41 次/天、内容仅差一个 lastRunAt）。
 * 现在这份字节同时用于导出载荷与哈希（见基类 collect()），运行态只留在本机文件里。
 *
 * 为什么必须靠 listRelPaths() 而不是覆写 export() 来收窄（2026-10 真机报告）：
 * `preview()` / `listRelPaths()` 是后来才加进基类的。本类此前只覆写 export()，于是只读预览
 * 落到基类的目录递归 —— 把整个 $DSH_HOME/dsh-sync-lite（快照、config-snapshots、
 * sync/work 的 Git 工作副本与远端快照、transactions、exports、遗留 profiles）都当成该分区的
 * 可勾选单元：实测 2460 个文件 / 11.44 MB，而真实导出只有 6 个文件 / 1936 B；界面上
 * 「插件自身配置 已选 2460/2460 11.5 MB」即由此而来。同款缺陷已在 agent-instructions.ts 踩过
 * 并修复（那边 baseDir='' 时更夸张：把整个 home 当该分区）。覆写 listRelPaths() 让两条路径
 * 共用同一份清单 —— 这正是基类 preview() 存在的意义。
 *
 * relativePath 一律是「相对 baseDir」的路径（如 sync/sync-config.json），与
 * FileCollectionAdapter 的基准目录语义一致：导入时按 path.join(baseDir, rel) 写回
 * $DSH_HOME/dsh-sync-lite/<rel>；ZIP 内位于 self/<rel>。
 *
 * 安全不变量：配置文件本身不含凭据值（同步凭据走 DSH credentials 槽位引用），
 * 且文件类分区不进 SecretScanner（与 pluginFiles/skills 同语义）。
 */
import type { ApplyResult, HostContext, ImportContext, PlanItem } from '../core/types.ts';
import type { FilesSection } from '../schema/types.ts';
import type { RecursiveListing } from '../utils/recursive-walk.ts';
import { sectionMeta } from '../schema/section-registry.ts';
import { isSec01SelfRel, SEC01_SELF_BLOCKED_RELS } from '../core/sec01.ts';
import { FileCollectionAdapter } from './file-collection.ts';

/**
 * self 分区白名单文件（相对 baseDir，即 $DSH_HOME/dsh-sync-lite/）。
 *
 * `sync/sync-config.json` 与 `sync/sync-autosync.json` **不在其中**（SEC-01）：同步目标与自动同步开关
 * 属于「目标机自己的决定」，跨机搬运等于让包决定把本机配置推到哪里。白名单只管导出侧；
 * 导入侧的包内容不受白名单约束，所以另有 `SELF_IMPORT_BLOCKED_RELS` 显式挡下。
 */
export const SELF_CONFIG_FILES: readonly string[] = [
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
export const SELF_IMPORT_BLOCKED_RELS: readonly string[] = SEC01_SELF_BLOCKED_RELS;

/** SEC-01 判据（单一入口）：精确 rel 或分档案作用域里的同语义文件，一律不落地。 */
export function isSelfImportBlocked(rel: string): boolean {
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
  readonly id = 'self' as const;
  readonly displayName = sectionMeta('self').displayName;
  readonly defaultIncluded = true;
  readonly portability = 'portable' as const;
  /** 插件自身配置目录（相对 homeDir；宿主按 dataDir 解析注入，缺省 dsh-sync-lite） */
  readonly baseDir: string;

  constructor(baseDir = 'dsh-sync-lite') {
    super();
    this.baseDir = baseDir;
  }

  /** self 的白名单文件彼此独立（同步配置 / 市场配置 / UI 偏好…），不构成 bundle
   *  → 覆写为「逐文件单元」，用户可以只带走其中几项。 */
  protected override unitIdOf(relativePath: string): string {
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
  protected override async listRelPaths(ctx: HostContext): Promise<RecursiveListing> {
    const empty: RecursiveListing = { paths: [], skippedLinks: [], skippedDepDirs: [], followedLinks: 0, unreadableDirs: [] };
    const found: string[] = [];
    for (const rel of SELF_CONFIG_FILES) {
      const full = `${this.baseDir}/${rel}`;
      try {
        if (ctx.fs.statSize !== undefined) {
          if ((await ctx.fs.statSize(full)) === null) continue;
        } else {
          await ctx.fs.readFile(full);
        }
        found.push(full);
      } catch {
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
  override async analyzeImport(data: FilesSection, ctx: ImportContext): Promise<PlanItem[]> {
    const items = await super.analyzeImport(data, ctx);
    return items.map((item) => {
      const rel = item.target?.ref;
      if (rel === undefined || !isSelfImportBlocked(rel)) return item;
      const blocked: PlanItem = {
        id: item.id,
        kind: 'Warning',
        adapter: this.id,
        description: ctx.msg('adapter.selfImportBlocked', { path: rel }),
        detail: `${SELF_IMPORT_BLOCKED_CODE}:${rel}`,
        severity: 'warning',
      };
      if (item.unitId !== undefined) blocked.unitId = item.unitId;
      return blocked;
    });
  }

  /**
   * 纵深防御（SEC-01）：即使有人绕过引擎直接把被拦项喂进 applyItem，也一字节都不写。
   * 报 warning=true（非致命、不触发整体回滚），与计划阶段的判定同源。
   */
  override async applyItem(item: PlanItem, ctx: ImportContext): Promise<ApplyResult> {
    const ref = item.target?.ref;
    if (ref !== undefined && isSelfImportBlocked(ref)) {
      return { ok: false, message: ctx.msg('adapter.selfImportBlocked', { path: ref }), warning: true };
    }
    return super.applyItem(item, ctx);
  }
}