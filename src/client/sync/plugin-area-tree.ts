/**
 * pluginData / pluginAssets 区域树 —— dsh-sync-lite 瘦身版的客户端本地实现。
 *
 * 上游把这份纯函数放在 `src/ui/backup-schedule.ts`（定时备份分区选择器与同步设置弹窗共用）；
 * 该文件随「定时备份」功能一起从宿主删除了，而同步设置弹窗仍需要这三件纯函数：
 *  - `buildBackupAreaTree()`：区域单元 → 按插件归组的叶子树；
 *  - `PLUGIN_TREE_CHILD_SECTIONS`：归入「插件」父树下的分区集合；
 *  - `combineTreeCheckStates()`：子节点三态 → 父节点三态。
 *
 * 判据与上游逐字一致（树的形状 = `ui/selection-model.ts` 的 `pluginTree()` 投影，
 * 认领规则 = 插件清单条目 `relatedAreas` 声明；未认领单元按 `unit.group` 归组或进 ungrouped）。
 * 本文件零 React、零 node 依赖，可 node 单测。
 */
import type { ExportUnit } from '../../core/types.ts';
import type { SectionId } from '../../schema/types.ts';
import { pluginTree, type SelectionSection } from '../../ui/selection-model.ts';

/** pluginData / pluginAssets 两个「带区域明细」的分区。 */
export type BackupAreaSection = 'pluginData' | 'pluginAssets';

/** 区域树叶子：一条可勾选的区域单元（或「盘上已不存在」的占位）。 */
export interface BackupAreaTreeLeaf {
  unitId: string
  /** 显示名（区域声明方的 name，缺省回落 relPath） */
  displayName: string
  /** home 相对路径（tooltip / 缺省显示名） */
  relPath: string
  /** 这条区域由哪个档案里装的插件声明（内置来源没有） */
  profile?: string
  /** 单元副标题（版本等） */
  detail?: string
  sizeBytes: number
  state: 'present' | 'absent'
}

/** 按插件归组的区域树分组。 */
export interface BackupAreaTreeGroup {
  key: string
  label: string
  leaves: BackupAreaTreeLeaf[]
  /** present 的叶子 id（组级批量勾选吃它） */
  presentIds: string[]
}

/** 三态判定：某组/分区在当前勾选集合下的状态（checked / indeterminate / unchecked）。 */
export type BackupTreeCheckState = 'checked' | 'indeterminate' | 'unchecked'

/** 归入「插件」父树下的分区集合（其余同组分区如 self / extras 留在外层同级）。 */
export const PLUGIN_TREE_CHILD_SECTIONS: ReadonlySet<SectionId> = new Set([
  'plugins',
  'pluginFiles',
  'pluginData',
  'pluginAssets',
])

/** 汇总多个子节点三态为父节点三态：全选 → checked、全未选 → unchecked、其余 → indeterminate。 */
export function combineTreeCheckStates(states: readonly BackupTreeCheckState[]): BackupTreeCheckState {
  if (states.length === 0) return 'unchecked'
  if (states.every((s) => s === 'checked')) return 'checked'
  if (states.every((s) => s === 'unchecked')) return 'unchecked'
  return 'indeterminate'
}

/**
 * 区域单元 → 按插件归组的叶子树（上游 `buildBackupAreaTree` 的逐字移植）。
 *
 * `pluginUnits` 非空时先挂「plugins」节点：插件清单条目经 `relatedAreas` 认领
 * pluginData/pluginAssets 的单元；没被认领的单元按 `unit.group` 归组，没有 group 的进 ungrouped。
 */
export function buildBackupAreaTree(
  sec: BackupAreaSection,
  units: readonly ExportUnit[],
  pluginUnits: readonly ExportUnit[] = [],
): {
  groups: BackupAreaTreeGroup[]
  ungrouped: BackupAreaTreeLeaf[]
} {
  const secNode: SelectionSection = {
    section: sec,
    count: units.length,
    sizeBytes: units.reduce((acc, u) => acc + u.sizeBytes, 0),
    units: [...units],
    unitsUnread: false,
  }
  const nodes: SelectionSection[] = [secNode]
  if (pluginUnits.length > 0) {
    nodes.unshift({
      section: 'plugins',
      count: pluginUnits.length,
      sizeBytes: pluginUnits.reduce((acc, u) => acc + u.sizeBytes, 0),
      units: [...pluginUnits],
      unitsUnread: false,
    })
  }

  const tree = pluginTree(nodes)
  const groups: BackupAreaTreeGroup[] = []
  const claimedIds = new Set<string>()

  for (const entry of tree.entries) {
    const matched = entry.areas.filter((a) => a.section === sec)
    if (matched.length === 0) continue
    const leaves: BackupAreaTreeLeaf[] = matched.map((a) => {
      claimedIds.add(a.unitId)
      return {
        unitId: a.unitId,
        displayName: a.name ?? a.label,
        relPath: a.label,
        ...(a.source !== undefined ? { profile: a.source.profile } : {}),
        ...(a.detail !== undefined ? { detail: a.detail } : {}),
        sizeBytes: a.sizeBytes,
        state: a.state === 'present' ? 'present' : 'absent',
      }
    })
    const presentIds = leaves.filter((l) => l.state === 'present').map((l) => l.unitId)
    groups.push({ key: entry.name, label: entry.name, leaves, presentIds })
  }

  // 未被已安装插件认领的单元（例如 dsh-storages 或已卸载插件残留）：按 unit.group 归组或放 ungrouped
  const extraByGroup = new Map<string, BackupAreaTreeLeaf[]>()
  const ungrouped: BackupAreaTreeLeaf[] = []
  for (const u of units) {
    if (claimedIds.has(u.id)) continue
    const leaf: BackupAreaTreeLeaf = {
      unitId: u.id,
      displayName: u.label,
      relPath: u.label,
      ...(u.detail !== undefined ? { detail: u.detail } : {}),
      sizeBytes: u.sizeBytes,
      state: 'present',
    }
    const g = u.group?.trim()
    if (g === undefined || g === '') {
      ungrouped.push(leaf)
    } else {
      const bucket = extraByGroup.get(g)
      if (bucket === undefined) extraByGroup.set(g, [leaf])
      else bucket.push(leaf)
    }
  }
  for (const [label, leaves] of extraByGroup.entries()) {
    groups.push({
      key: `group:${label}`,
      label,
      leaves,
      presentIds: leaves.map((l) => l.unitId),
    })
  }
  return { groups, ungrouped }
}
