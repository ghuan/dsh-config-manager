/**
 * Config Manager 设置页（settings.section 入口）—— Workbench Shell（瘦身版）。
 *
 * 三个一级页面：导出 / 导入 / 同步（导航测量在 `shell/use-nav-overflow.ts`）；
 * 「运行中心」由快捷菜单与状态栏以 Task 面板承载（`shell/RunsCenter.tsx`）。
 * 顶部导航与底部状态栏在 `shell/ShellNavBar.tsx` / `shell/ShellStatusBar.tsx`。
 *
 * dsh-sync-lite 瘦身版：首页 / 产物库 / 环境 / 市场 / 关于 / 迁移历史 / 外部导入 /
 * 版本不匹配横幅 / Star·更新弹窗已随宿主功能裁剪一并移除。
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ConfigManagerSectionInjected, TranslateNS } from './client-types.ts'
import { runStore, type PanelId, type TaskState } from './run-store.ts'
import { toast } from './common/feedback/toast-store.ts'
import { CommandPalette } from './common/primitives/CommandPalette.tsx'
import type { CommandContext, CommandItem } from '../ui/commands.ts'
import { TaskShell } from './shell/TaskShell.tsx'
import { ExportView } from './export/ExportView.tsx'
import { ImportWizardView } from './import/ImportWizardView.tsx'
import { SyncPanel } from './sync/SyncPanel.tsx'
import { RunsCenter } from './shell/RunsCenter.tsx'
import { isStaleResponse, runsPollIntervalMs } from './shell/runs-center-view.ts'
import type { RunState } from '../core/run-registry.ts'
import { statusBarRunningModel, type RunCardTarget } from '../ui/runs-view.ts'
import { MODAL_ROOT_ID } from './common/primitives/Modal.tsx'
import { useNavDirection } from './common/primitives/Motion.tsx'
import { ToastViewport } from './common/feedback/ToastViewport.tsx'
import { NAV_ITEMS, NAV_TAB_ID, PAGE_PANEL_ID, useNavOverflow } from './shell/use-nav-overflow.ts'
import { ShellNavBar, ShellNavMeasure } from './shell/ShellNavBar.tsx'
import { ShellStatusBar } from './shell/ShellStatusBar.tsx'
import css from './config-manager.module.css'

/** 构建期由 tsdown define 注入；单测/未构建环境回落 undefined。 */
declare const __DCM_CLIENT_VERSION__: string | undefined

export type ConfigManagerSectionProps =
  & PropsRuntime<'settings.section'>
  & ConfigManagerSectionInjected
  & { t: TranslateNS<'config-manager'> }

const NAV_PANEL_ORDER: readonly PanelId[] = NAV_ITEMS.map((item) => item.id)
type CmKey = Parameters<TranslateNS<'config-manager'>>[0]

/**
 * 命令面板的瘦身版注册表（上游全量注册表在 `ui/commands.ts`；这里只留三页可达去处）。
 * 文案键复用导航与任务面板已有的键 —— 用户在导航条/面板标题上学到的名字，命令面板里仍能用。
 */
const SHELL_COMMANDS: readonly CommandItem[] = [
  { id: 'go.export', group: 'navigate', titleKey: 'nav.export', keywords: ['export', '导出', '备份', 'backup'] },
  { id: 'go.import', group: 'navigate', titleKey: 'nav.import', keywords: ['import', '导入', 'restore', '恢复'] },
  { id: 'go.sync', group: 'navigate', titleKey: 'nav.sync', keywords: ['sync', '同步', 'git', 'push', 'pull'] },
  { id: 'activity.open', group: 'view', titleKey: 'task.title.runs', keywords: ['runs', 'activity', '活动', '运行', '任务'] },
]

export function ConfigManagerSection({ api, syncApi, syncT, uiT, t }: ConfigManagerSectionProps) {
  const state = useSyncExternalStore(runStore.subscribe, runStore.getSnapshot)
  const panel: PanelId = state.panel
  const task = state.task
  const mainRef = useRef<HTMLElement | null>(null)
  const panelDir = useNavDirection(panel, NAV_PANEL_ORDER)

  const { navRef, navMeasureRef, visibleNav, overflowNav } = useNavOverflow(t)

  const [paletteOpen, setPaletteOpen] = useState(false)
  const [exitingTask, setExitingTask] = useState<TaskState | null>(null)
  const [hostRuns, setHostRuns] = useState<RunState[]>([])

  // 换页时把主滚动区归零，避免前一页的滚动位置残留到新页面
  useEffect(() => {
    if (mainRef.current !== null) mainRef.current.scrollTop = 0
  }, [panel])

  useEffect(() => {
    void runStore.resume(api)
    return () => { runStore.stopResume() }
  }, [api])

  /** 底部状态栏宿主 `/runs` 轮询间隔：与运行中心共用活动/空闲档位（有运行中任务时 500ms）。 */
  const hostRunsPollMs = runsPollIntervalMs(hostRuns)
  useEffect(() => {
    let cancelled = false
    let seq = 0
    let appliedSeq = 0
    const poll = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      seq += 1
      const currentSeq = seq
      api.runs().then(
        (list) => {
          if (cancelled || isStaleResponse(appliedSeq, currentSeq)) return
          appliedSeq = currentSeq
          setHostRuns(list)
        },
        () => { /* 轮询失败静默保留上次状态，等下一轮自愈 */ },
      )
    }
    const onVisibilityChange = (): void => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') poll()
    }
    poll()
    const timer = setInterval(poll, hostRunsPollMs)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    return () => {
      cancelled = true
      clearInterval(timer)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange)
      }
    }
  }, [api, hostRunsPollMs])

  useEffect(() => {
    runStore.setSaveErrorNotifier(() => { toast.warn(t('common.saveFailed')) })
    return () => { runStore.setSaveErrorNotifier(null) }
  }, [t])

  const goto = (id: PanelId): void => { runStore.patch({ panel: id }) }

  const openTask = (kind: TaskState['kind'], payload?: unknown): void => {
    const origin: PanelId = panel
    runStore.patch({ panel: origin, task: { kind, origin, ...(payload === undefined ? {} : { payload }) } })
  }

  const closeTask = (): void => { runStore.patch({ task: null }) }

  const navigateRunCard = (target: RunCardTarget): void => {
    if (target.type === 'task') {
      // 三页直接承载导出/导入视图：卡片跳转 = 切到对应页（'history' 已随迁移历史裁剪 → 落导入页）
      if (target.kind === 'history') { goto('import'); return }
      goto(target.kind === 'export' ? 'export' : 'import')
      return
    }
    // 旧宿主的卡片 target 仍可能是四页模型的旧面板值：认得出的照搬，认不出落导出页
    const mapped = target.panel === 'sync' ? 'sync' : 'export'
    runStore.patch({ panel: mapped, task: null })
  }

  const runningModel = statusBarRunningModel(hostRuns, {
    export: state.export.running,
    import: state.import.running,
    sync: state.sync.busy !== null,
    // 快照恢复 / 事故恢复已随宿主功能裁剪：恒无本地在途标记
    restore: false,
    recovery: false,
  })
  const runningCount = runningModel.count
  const runningLabels = runningModel.labelKeys.map((key) => t(key as CmKey))
  const statusKind: 'ok' | 'info' = runningCount > 0 ? 'info' : 'ok'
  const statusText = runningCount > 0 ? t('shell.status.running', { count: String(runningCount) }) : t('shell.status.idle')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      const target = event.target
      if (target instanceof HTMLElement
        && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      event.preventDefault()
      setPaletteOpen((prev) => !prev)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => { window.removeEventListener('keydown', onKeyDown) }
  }, [])

  const commandCtx: CommandContext = { recoveryRequired: false, runningCount }

  const runCommand = (id: string): void => {
    switch (id) {
      case 'go.export': goto('export'); return
      case 'go.import': goto('import'); return
      case 'go.sync': goto('sync'); return
      case 'activity.open': openTask('runs'); return
      default: return
    }
  }

  let page: ReactNode
  switch (panel) {
    case 'export':
      page = <ExportView api={api} t={t} uiT={uiT} />
      break
    case 'import':
      page = <ImportWizardView api={api} t={t} />
      break
    case 'sync':
      page = <SyncPanel api={syncApi} t={syncT} cmT={t} />
      break
  }

  const activeTask = task !== null && task.origin === panel ? task : null
  const prevActiveTaskRef = useRef<TaskState | null>(activeTask)
  if (prevActiveTaskRef.current !== activeTask) {
    const prev = prevActiveTaskRef.current
    prevActiveTaskRef.current = activeTask
    if (activeTask !== null && exitingTask !== null) {
      setExitingTask(null)
    } else if (activeTask === null && prev !== null) {
      setExitingTask(prev)
    }
  }
  const renderedTask = activeTask ?? exitingTask
  const taskClosing = activeTask === null && exitingTask !== null
  const handleTaskCloseEnd = useCallback(() => {
    setExitingTask(null)
  }, [])

  const taskOriginNav = renderedTask === null ? undefined : NAV_ITEMS.find((item) => item.id === renderedTask.origin)
  const taskOriginLabel = taskOriginNav === undefined
    ? t('section.label')
    : t(taskOriginNav.label as Parameters<TranslateNS<'config-manager'>>[0])

  return (
    <div className={css.section} id={MODAL_ROOT_ID}>
      <ShellNavBar
        panel={panel}
        activeTaskKind={activeTask?.kind ?? null}
        visibleNav={visibleNav}
        overflowNav={overflowNav}
        navRef={navRef}
        onGoto={goto}
        onOpenPalette={() => { setPaletteOpen(true) }}
        onOpenTask={(kind) => { openTask(kind) }}
        t={t}
      />

      <div className={css.shellContent}>
        <main
          ref={mainRef}
          className={css.shellMain}
          id={PAGE_PANEL_ID}
          role="tabpanel"
          aria-labelledby={NAV_TAB_ID(panel)}
          tabIndex={-1}
        >
          <div
            className={css.pagePad}
            key={panel}
            data-dir={panelDir === 'none' ? undefined : panelDir}
          >
            {page}
          </div>
        </main>
        {renderedTask !== null && (
          <TaskShell
            title={t(`task.title.${renderedTask.kind}`)}
            backLabel={t('task.back', { page: taskOriginLabel })}
            onBack={closeTask}
            escToClose={renderedTask.kind === 'runs'}
            resetKey={renderedTask.kind}
            closing={taskClosing}
            onCloseEnd={handleTaskCloseEnd}
          >
            {renderedTask.kind === 'runs' && (
              <RunsCenter
                api={api}
                t={t}
                defaultRollbackOnError={state.import.rollbackOnError}
                onNavigate={navigateRunCard}
              />
            )}
          </TaskShell>
        )}
      </div>

      <ShellStatusBar
        statusKind={statusKind}
        statusText={statusText}
        runningCount={runningCount}
        runningLabels={runningLabels}
        onOpenRuns={() => { openTask('runs') }}
        t={t}
      />

      <ShellNavMeasure navMeasureRef={navMeasureRef} t={t} />

      <CommandPalette
        open={paletteOpen}
        onClose={() => { setPaletteOpen(false) }}
        commands={SHELL_COMMANDS}
        ctx={commandCtx}
        onRun={runCommand}
        t={t}
      />

      <ToastViewport t={t} />
    </div>
  )
}
