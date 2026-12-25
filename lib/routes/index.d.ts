/**
 * 路由表装配点（瘦身版）：只保留「导入/恢复 + 远程同步 + 偏好 + 路径选择」四组。
 *
 * 原上游按 14 个域组装 99 条路由；fork 物理删除了 market / foreign / profiles / backup
 * （定时备份）/ recovery / audit / snapshots（产物库）/ session-export / sync-v2 / consult
 * 域后，只剩这四组。需要找回删掉的域时，从 git 历史按文件 cherry-pick。
 */
import type { WebRoute } from './kit.ts';
import type { RoutesEnv } from './context.ts';
export declare function buildRoutes(env: RoutesEnv): WebRoute[];
