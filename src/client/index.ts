/**
 * dsh-sync-lite 浏览器半入口 —— 运行在 dsh web GUI 内。
 *
 * 注册：
 *  1. `config-manager` locale 字典（zh 主源 / en 镜像）；
 *  2. `config-manager-sync` 独立字典（远程同步页）；
 *  3. `settings.section` 设置页（id: config-manager, label: 备份与迁移 / Backup & Migration）。
 *
 * 挂载方式：settings.section 是官方 Slot（list/root，owner props 为 { close }），
 * 经 `ctx.slots.inject(...)` 声明感知注册。
 *
 * dsh-sync-lite 瘦身版：手动导出 / 导入 / 远程同步 三页。市场、档案（环境）、
 * 事故恢复（recovery/incident）、迁移历史、聊天回退入口、Sync v2 与关于页
 * 已随宿主功能裁剪一并移除 —— 这里不再注册它们的企业面与 locale。
 *
 * 导出纪律（dsh-ssh packages/client 规则）：/client 面只携带 cordis 装载所需 +
 * 类型；所有值导出保持内部。
 */
import type { ClientContext } from './client-types.ts'
// Type-only：拉入 ctx.locale 的 Context 合并（dsh-client-locale）。
import type {} from '@deepseek-ai/dsh-client-locale/client'
// Type-only：拉入 settings.section 的 SlotMap 合并（dsh-client-ui-settings）。
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
// Type-only：拉入 SlotMap / LocaleNamespaceMap 合并表（dsh-client-ui-slots）。
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import { makeDshDirectoryPicker } from './import/dsh-directory-pick.ts'
import type { DesktopDirectoryPicker } from './import/dsh-directory-pick.ts'
import { ConfigManagerApi } from './api.ts'
import { ConfigManagerSection } from './ConfigManagerSection.tsx'
import { en, zh, type ConfigManagerKey } from './locales.ts'
import { makeLiveUiT, setUiLanguageSource, type UiT } from '../ui/i18n.ts'
import { SyncApi } from './sync/sync-api.ts'
import { en as syncEn, zh as syncZh, type SyncKey } from './sync/sync-locales.ts'

/** 本插件拥有的 locale namespace。 */
const NS = 'config-manager'
/** 远程同步设置区块的独立 locale namespace（独立字典文件，不与共享 locales.ts 冲突）。 */
const SYNC_NS = 'config-manager-sync'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Config Manager 表面文案。 */
    'config-manager': ConfigManagerKey
    /** 远程同步设置区块文案。 */
    'config-manager-sync': SyncKey
  }
}

/** 必需服务（fiber inject 等待 —— slots/locale 必须先就绪）。 */
export const inject = ['slots', 'locale']

/** 类型面（导出纪律：除插件契约外无值导出）。 */
export type { ConfigManagerSectionProps } from './ConfigManagerSection.tsx'
export type { ExportViewProps } from './export/ExportView.tsx'
export type { ImportWizardViewProps } from './import/ImportWizardView.tsx'
export type { SyncPanelProps } from './sync/SyncPanel.tsx'
export type { ConfigManagerApiError, DownloadResult, ServiceStatus, UploadResponse } from './api.ts'
export type { ConfigManagerKey } from './locales.ts'
export type { SyncKey } from './sync/sync-locales.ts'

/**
 * 注册 Config Manager 设置页。
 * @param ctx - client root context（slots + locale 服务）。
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'config-manager: dictionaries')
  ctx.effect(() => ctx.locale.register(SYNC_NS, { zh: syncZh, en: syncEn }), 'config-manager: sync dictionaries')

  const t = ctx.locale.bind(NS)
  // 客户端展示层（报告/错误/进度/sync-view）翻译器：**每次取文案时**读当前 DSH locale。
  // 非 'zh' 的语言一律回落 en（英文界面不得回落中文）。
  const readLanguage = (): string => ctx.locale.getLocale().active
  // 模块级单例（runStore 等）用同一个活源：它们没有调用方可以传 UiT。
  setUiLanguageSource(readLanguage)
  const uiT: UiT = makeLiveUiT(readLanguage)
  // DSH 自带的目录选择器（「选择工作区目录」那个原生窗口）：**点击那一刻**才读全局/服务，
  // 装载期快照会在宿主重连/服务重建后失效。解析顺序与降级见 import/dsh-directory-pick.ts
  // （真机取证：服务名是 uiWorkspace，不是 workspaces；桌面壳还会挂全局 __DSH_DIRECTORY_PICKER__）。
  const pickDshDirectory = makeDshDirectoryPicker({
    get desktop() {
      return (globalThis as { __DSH_DIRECTORY_PICKER__?: DesktopDirectoryPicker }).__DSH_DIRECTORY_PICKER__
    },
    getService: (name) => ctx.get(name),
  })
  const api = new ConfigManagerApi(uiT, pickDshDirectory)
  const syncT = ctx.locale.bind(SYNC_NS)
  // SYNC-LOCK-03：sync 域翻译器一并注入，423 出口才能按 suggestedActionKey 分开说
  // 「SAFE MODE」与「等一会就好」（两档各有自己的文案）。不传则回退 hintKey 白名单。
  const syncApi = new SyncApi(uiT, syncT)

  // 单一 settings.section：备份与迁移页（瘦身版：导出 / 导入 / 同步 三页 + Task 流程面板）。
  // 避免第二个 settings.section 注册在目标 DSH 渲染 section 列表时抛错导致整页空白。
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'config-manager',
    order: 60,
    label: () => t('section.label'),
    locale: NS,
    inject: () => ({ api, syncApi, syncT, uiT }),
  }, ConfigManagerSection))
}
