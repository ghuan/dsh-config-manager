/**
 * 路由表装配点（瘦身版）：只保留「导入/恢复 + 远程同步 + 偏好 + 路径选择」四组。
 *
 * 原上游按 14 个域组装 99 条路由；fork 物理删除了 market / foreign / profiles / backup
 * （定时备份）/ recovery / audit / snapshots（产物库）/ session-export / sync-v2 / consult
 * 域后，只剩这四组。需要找回删掉的域时，从 git 历史按文件 cherry-pick。
 */
import type { WebRoute } from './kit.ts'
import type { RoutesEnv } from './context.ts'
import { importRoutes } from './import.ts'
import { syncRoutes } from './sync.ts'
import { pathBrowseRoutes } from './path-browse.ts'
import { scheduleAttachmentRefWarmup } from '../adapters/attachments.ts'

export function buildRoutes(env: RoutesEnv): WebRoute[] {
  // 挂载时在后台预热「附件引用面」索引（见 adapters/attachments.ts 的 scheduleAttachmentRefWarmup）：
  // 它是预览里唯一要整份解压会话日志的一段（本机约 7–9 s），落在用户第一次打开「历史对话」时
  // 就是一次明显的卡顿。这里只排期、不等待，失败静默；`DCM_DISABLE_PREVIEW_WARMUP=1` 可关。
  scheduleAttachmentRefWarmup(env.host)
  return [
    ...importRoutes(env),
    ...syncRoutes(env),
    ...pathBrowseRoutes(env),
  ]
}
