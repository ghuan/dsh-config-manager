/**
 * 「保留的插件（N）+ 为什么没删」（issue #176）—— 同步确认/结果视图共用的只读小节。
 *
 * 口径在 `ui/plugin/kept-view.ts`（`buildPluginKeptView` 产出已本地化的展示模型），
 * 本组件只装配；空清单（`view.isEmpty`）整节消失。dsh-sync-lite 瘦身版把它从已删除的
 * `SyncRestoreViews.tsx` 里拆出来独立成文件：apply-items 结果的 pluginRemoval* 字段
 * 仍由 v1 引擎回传，这个展示位保留。
 */
import type { TranslateNS } from '../client-types.ts'
import { Button } from '../common/primitives/ui.tsx'
import { CopyButton } from '../common/primitives/CopyButton.tsx'
import type { PluginKeptView } from '../../ui/plugin/kept-view.ts'
import css from '../config-manager.module.css'

export interface PluginKeptSectionProps {
  /** 已本地化的展示模型（`buildPluginKeptView` 的产物）：空清单整节不渲染。 */
  view: PluginKeptView
  /** 复制回执（`CopyButton` 的 toast 文案）所在的 locale 命名空间。 */
  copyT: TranslateNS<'config-manager'>
  /** 可选：独立结果卡标题行右侧的关闭入口。 */
  onDismiss?: () => void
  dismissLabel?: string
}

export function PluginKeptSection({ view, copyT, onDismiss, dismissLabel }: PluginKeptSectionProps) {
  if (view.isEmpty) return null
  return (
    <div data-plugin-kept="section">
      <div className={css.statRow}>
        <span className={css.fieldLabel}>{view.title}</span>
        <CopyButton text={view.copyText} label={view.copyLabel} t={copyT} />
        {onDismiss !== undefined && dismissLabel !== undefined && (
          <Button variant="ghost" onClick={onDismiss}>{dismissLabel}</Button>
        )}
      </div>
      <ul className={css.reportList}>
        {view.rows.map((row) => (
          <li key={row.name} data-plugin-kept-row={row.reason}>{row.line}</li>
        ))}
      </ul>
      {view.summary === null ? null : <div className={css.hint}>{view.summary}</div>}
    </div>
  )
}
