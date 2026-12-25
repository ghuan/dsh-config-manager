window.__ModuleLoader__.load({
	id: "dsh-sync-lite",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;

/**
 * dsh-sync-lite 浏览器半入口 —— 运行在 dsh web GUI 内。
 *
 * 注册：
 *  1. `config-manager` locale 字典（zh 主源 / en 镜像）；
 *  2. `dsh-sync-lite-sync` 独立字典（远程同步页）；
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
import { PropsRuntime, TranslateNS } from "@deepseek-ai/dsh-client-ui-slots";
/**
 * 核心领域类型（Export Schema v1 的纯类型定义）。
 *
 * 对齐 Docs/design/architecture.md §13.1 —— m3/m5 的共同契约。
 * 本文件只含与 DSH 运行时无关的纯数据形状；DSH Service 门面类型见 src/core/types.ts。
 */
/** 运行平台（等价 NodeJS.Platform，但保持类型自包含，可在浏览器侧引用） */
type Platform = 'win32' | 'darwin' | 'linux' | 'freebsd' | 'openbsd' | 'aix' | 'sunos' | 'android' | 'cygwin' | 'haiku' | 'netbsd' | 'other';
/**
 * 分区标识，与 ZIP 目录结构、manifest.sections 键一一对应。
 * 明确不实现的分区（keybindings/workflows/commands）不在此列；
 * rules 已由 agentInstructions（~/.dsh/AGENTS.md，dsh-agent-instructions 全局指令）承接。
 */
type SectionId = 'settings' | 'ui' | 'providers' | 'plugins' | 'mcp' | 'prompts' | 'skills' | 'agentPresets' | 'agentInstructions' | 'workspaces' | 'pluginFiles' | 'credentialsStatus' | 'secrets' | 'sessions' | 'self' | 'pluginData' | 'pluginAssets' | 'attachments' | 'extras' | 'sharedAgents';
/** 加密备份的算法参数（非秘密：salt/iv/authTag 仅用于解密与完整性校验） */
interface EncryptionInfo {
  algorithm: 'aes-256-gcm';
  kdf: 'scrypt';
  kdfParams: {
    N: number;
    r: number;
    p: number;
    keyLength: number;
  };
  salt: string;
  iv: string;
  authTag: string;
  version: number;
}
/**
 * **外部来源包**的溯源块（manifest.foreign，2026-10-18 新增，纯 additive）。
 *
 * 为什么需要它：外部来源（Claude Code / Hermes / …）合成的包是**标准 bundle v1**，
 * 落盘后与 DSH 自产备份**逐字同构** —— 事后无法复核「这包从哪来」。本块把来源标识、
 * 读取位置、项目根、插件元数据与跳过聚合写进 manifest，供用户与界面核对。
 *
 * 三条纪律（与 src/foreign/types.ts 的 ForeignOrigin 同口径）：
 *  ① **只放标识与计数，绝不放值**（凭据只有引用名，诊断只有机器码，无一字配置内容）；
 *  ② 向后兼容：旧包没有该字段 ⇒ 缺省即合法；本字段的存在**绝不能**让旧/新包被拒；
 *  ③ 缺字段即「不知道」，绝不填默认值假装知道。
 */
interface ManifestForeignOrigin {
  /** 来源 agent id（稳定机器标识，如 claude-code / hermes；不随文案变化） */
  agent: string;
  /** 实际读取的位置（相对 home 的 POSIX 路径；不含任何值） */
  locations?: string[];
  /** 来源侧版本标记（读不到即省略） */
  sourceVersion?: string;
  /** 被扫描的项目根绝对路径（仅溯源，供用户核对；绝不进任何分区载荷） */
  projects?: string[];
  /** 插件清单（名称 / 版本 / 市场 / 来源仓库 / ref / 组件种类；**不含凭据**） */
  plugins?: {
    name: string;
    version?: string;
    marketplace?: string;
    repo?: string;
    ref?: string;
    components?: string[];
  }[];
  /** 跳过与诊断汇总（机器码 + 条数，**不含任何值**） */
  skipped?: {
    code: string;
    count: number;
  }[];
  /** 需要用户在目标机补录的凭据引用名（只有名字，**没有任何值**） */
  credentialRefs?: string[];
}
/**
 * `manifest.extrasSkipped` 的单项：**路径 + 体积 + 原因（机器码）**，不含任何内容。
 * 附加文件分区（extras）导出时被体积/条目预算挡下的条目落在这里，供缺口清单与结果页计数。
 */
interface ManifestExtrasSkipped {
  path: string;
  bytes: number;
  reason: string;
}
/** 每个导出 ZIP 根部的 manifest.json */
/**
 * 文件类分区凭据处理的原因码（issue #164/#165）。
 *
 * 只有机器码，**不含值**；报告与界面各自映射成文案（`export.fileSectionReason.*`）。
 */
type FileSectionExclusionReason = 'oauth-token-file' | 'credentials-file' | 'unsupported-file-type' | 'file-too-large';
/**
 * 文件类分区里一个文件的凭据处理记录（issue #164/#165）。
 *
 * 只记**路径 + 动作 + 原因码**：脱敏清单要能让目标机判断「这一行被剥空」还是「本来就没有」，
 * 同时绝不携带任何被命中的值（值只存在于包内已被改写的字节里）。
 */
interface FileSectionSecretRecord {
  /** 分区内相对路径（恒正斜杠，已按 `toPosixRel` 归一） */
  path: string;
  /** `redacted` = 文本级脱敏后仍入包；`excluded` = 整文件不进包 */
  action: 'redacted' | 'excluded';
  /** 仅 `excluded` 有：为什么排除（机器码） */
  reason?: FileSectionExclusionReason;
}
/** 同一条记录 + 所属分区（manifest 是跨分区清单，必须能归属到分区） */
interface FileSectionSecretManifestEntry extends FileSectionSecretRecord {
  section: SectionId;
}
/**
 * 包内区域清单的一条（`P1-3`）。
 *
 * 只描述身份与位置，**不含任何内容**：`identity` 是导出机算出的数据身份（`id:<pkg>/<areaId>`），
 * 导入侧据此判断「包里的这块数据在本机对应哪个区域」，`relPath` 是导出时的物理位置（仅供说明）。
 */
interface ManifestArea {
  section: SectionId;
  /** 命名空间：声明来源是 npm 包名，内置来源是来源 id */
  pkg: string;
  areaId: string;
  root: 'osHome' | 'dshHome' | 'absolute';
  /** 导出时的物理位置（home 相对；absolute 根下为归一绝对路径） */
  relPath: string;
  /** 数据身份（与路径解耦的那一半） */
  identity: string;
}
interface Manifest {
  schemaVersion: number;
  exporter: {
    name: string;
    version: string;
  };
  source: {
    dshVersion: string;
    platform: Platform;
    arch: string;
  };
  exportedAt: string;
  /**
   * **导出机的 DSH home 绝对路径**（如 /opt/dsh/.dsh、C:\Users\x\.dsh）；旧包没有这个字段。
   *
   * 用途：跨机导入时**自动重定基** —— 备份里位于「导出机基础路径」之下的绝对路径（会话首帧 cwd、
   * 工作区 path、mcp cwd…）一律改成「本机基础路径 + 同一后缀」。基础路径是机器身份、本机可精确
   * 得知，因此比让用户手填自由前缀映射更安全可控；用户映射仍在其后依次生效（可覆盖本规则）。
   *
   * 宽容读取：非字符串/缺失一律按「未知」处理（不重定基，不报错）。
   */
  sourceHome?: string;
  /**
   * **外部来源包的溯源块**（见 ManifestForeignOrigin）；DSH 自产备份没有该字段。
   *
   * 宽容读取：缺省 = 旧包（合法）；存在但形状/字段类型不对 = 仅 warning（绝不因此拒绝导入）。
   */
  foreign?: ManifestForeignOrigin;
  /**
   * **附加文件（extras）被预算挡下的条目**（可选；旧包没有该字段）。
   *
   * 宽容读取：缺省 = 旧包（合法）；存在但形状/字段类型不对 = 仅 warning（绝不因此拒绝导入）。
   * 只有路径、体积与机器码原因，**不含任何内容**。
   */
  extrasSkipped?: ManifestExtrasSkipped[];
  /**
   * **文件类分区的凭据处理清单**（issue #164 起；旧包没有该字段）。
   *
   * 每个入包时被脱敏或排除的文件一条：只有分区、路径、动作与原因码，**不含任何值**。
   * 宽容读取：缺省 = 旧包（合法）；存在但形状不对 = 仅告警，绝不因此拒绝导入。
   */
  fileSectionRedactions?: FileSectionSecretManifestEntry[];
  /**
   * **包内区域清单**（`P1-3`；旧包没有这个字段）。
   *
   * 让「这块数据属于哪个插件、哪个区域」随包走，导入侧不必只靠本机声明重算：目标机没装该插件、
   * 或声明已被作者改过时，仍能说出「这个包里有这块数据」。
   *
   * 宽容读取：缺省 = 旧包（合法，按本机白名单重算并标「该包无区域清单」）；形状不对 = 仅告警，
   * **绝不因此拒绝导入**。两阶段上线：本版只写不读（读侧校验同时在 `plugin-data.ts` 落地，
   * 但任何一条都不构成整包拒收）。
   */
  areas?: ManifestArea[];
  sections: Record<SectionId, boolean>;
  security: {
    containsSecrets: boolean;
    encrypted: boolean;
    encryption: EncryptionInfo | null;
  };
}
/**
 * 删除墓碑（tombstone）机制（F4）：记录用户明确删除的条目，
 * 导入/恢复时据此过滤，防止「旧备份复活已删条目」。
 *
 * 设计（借鉴 uagent-sync workspace-state-codec）：墓碑按 kind+id 去重，
 * 过滤时把恢复数据里的条目映射为 {kind, id} 键，命中墓碑的条目剔除。
 *
 * 持久化：<dataDir>/tombstones.json（self 分区数据目录 $DSH_HOME/dsh-sync-lite/ 下）。
 * 本模块零依赖（不 import node 模块 / 核心层类型），fs 由调用方注入，
 * 纯逻辑可独立测试；dataDir 与文件名形态由调用方保持一致。
 *
 * 安全语义：墓碑文件缺失/损坏一律安全降级为空列表（尽力而为的过滤，
 * 绝不因墓碑文件问题阻塞导入主流程）。
 */
/** 墓碑条目类型：插件 / 技能（skills 分区文件）/ 整个分区 / 其他文件（agentPresets 等文件类分区） */
type TombstoneKind = 'plugin' | 'skill' | 'section' | 'file';
interface PathMapping {
  oldPrefix: string;
  newPrefix: string;
  appliesTo: ('workspaces' | 'mcp' | 'pluginConfig' | 'skills')[];
}
interface ExportOptions {
  /** 是否包含真实秘密（必须配合 encryption 提供者；缺省 false = 只导状态） */
  includeSecrets: boolean;
  /** 仅导出指定分区（缺省 = 全部默认包含分区） */
  only?: SectionId[];
  /**
   * 条目级选择（Phase 1）：分区 → 允许导出的「最小可拆单元」id 白名单。
   *
   * 语义（三分，必须严格区分）：
   *  - 键**缺省** → 该分区全量导出（向后兼容：旧调用方零改动，行为与改造前完全一致）；
   *  - 键存在且为**空数组** → 该分区整体不导出（等价于未勾选该分区；Exporter 在选定阶段即剔除，
   *    不会产出空载荷分区，manifest.sections 相应为 false）；
   *  - 键存在且非空 → 只导出白名单内的单元，其余单元被剔除。
   *
   * 单元 id 由 ConfigAdapter.listUnits() 声明（规则见 adapters/units.ts）——
   * 未实现 listUnits 的分区不可细分，传入白名单一律忽略（保持全量）。
   */
  includeItems?: Partial<Record<SectionId, string[]>>;
  /**
   * 会话分区按数量筛选（issue #39 Feature 1；**键缺省 = 现有行为**，旧调用方零改动）。
   *
   * 语义（档位与宿主界面一致）：
   *  - 键存在且 `limit` 缺省 / 非整数 → 显式选中 sessions 分区，但不施加数量限制（全带）；
   *  - `limit === 0` → 整个 sessions 分区不带（等价于未勾选）；
   *  - `limit < 0` → 全带（并显式选中该分区）；
   *  - `limit > 0` → 只带「最新 N 个会话」。
   *
   * 「最新」= 该会话目录下**会话日志文件**的最新 mtime（不用目录 mtime：增量写入时不可靠）。
   * 单位是**会话目录**（`<projectKey>/<sessionId>`）——同一会话的新旧日志必须一起走；
   * 文件名判据与排序见 `core/session-select.ts`（不写死文件名）。
   */
  sessions?: {
    limit?: number;
  };
  /**
   * 会话日志重打包（**键缺省 / false = 现有行为**，字节与改造前逐字节相同）。
   *
   * 语义：开启后导出侧把每份会话日志的**首帧逐字节原样**保留、其余数据帧合并成 4 MiB 明文块重编码
   * （zstd L9 + checksum），实测包体积降到约 0.5×；任何无法自证的形态整文件原样搬运并计数（导出
   * 不中断），收益与降级条数写进该分区的 `warnings`。
   *
   * 谁开：只有用户手点的导出（宿主侧）传 `true`。同步快照、定时备份、agent 工具与离线 CLI 一律
   * 不传 —— 它们的产物要与既有字节口径保持一致（判据见计划 A8）。导入侧对重打包包是透明的：事件
   * 逐条一致，比对结论仍是 `identical`（展示上按 D6 改判 Skip）。
   */
  compressSessions?: boolean;
  /** 导出文件路径（缺省自动生成 dsh-config-<date>.zip） */
  outPath?: string;
  /** 导出备注（P0-④：host 写入 exports/.backup-notes.json，随 self 分区迁移；非敏感） */
  note?: string;
  /** P2-8 / F4-04：收集途中增量字节通知（内存闸门前移至单分区收集期间） */
  onBytes?: (deltaBytes: number, entryBytes: number) => void;
  /** P2-7 / F4-11 · F4-12：可选取消信号与单次 I/O 超时 ms（缺省不生效） */
  signal?: AbortSignal;
  ioTimeoutMs?: number;
}
/** 报告里的结构化诊断条目（P2-1 / F1-15 / P1-4：机器可检索、绝不含凭据值） */
interface ReportDiagnostic {
  readonly code: string;
  readonly severity?: 'error' | 'warning' | 'info';
  readonly section?: SectionId;
  readonly packageName?: string;
  readonly areaId?: string;
  readonly field?: string;
  readonly detail?: Readonly<Record<string, string | number | boolean>>;
  readonly message?: string;
}
/**
 * 「数据没进备份」的结构化原因（P1-12）。
 *
 * 三种 kind 对应用户能采取的三类动作，**界面文案由字典决定**（`src/ui/i18n.ts` 的
 * `hint.dataDir.*`），这里只带事实：
 *  - `droppedRule`：声明里的某条子规则写法不合法被丢弃 ⇒ 用户改 `field`；
 *  - `envOverride`：区域位置被环境变量改写 ⇒ 用户改/删 `envVar`；
 *  - `notAuthorized`：位置在主目录之外且未授权 ⇒ 用户加 `allowOutsideHome`。
 */
type DataDirHintKind = 'droppedRule' | 'envOverride' | 'notAuthorized';
/** 一条「数据没进备份」的结构化原因（见 `DataDirHintKind`） */
interface DataDirHint {
  kind: DataDirHintKind;
  /** 声明方（包名；内置来源用来源 id）——界面第一句就要点名是谁 */
  plugin: string;
  /** 出问题的区域（声明里的 `path` 或区域 id；`droppedRule` 可缺省） */
  area?: string;
  /** 用户要改的字段 / 开关：`excludeRel` / `allowOutsideHome: true` / 声明里的 key */
  field?: string;
  /** 环境变量名（`envOverride` 必填） */
  envVar?: string;
  /** 当前指向的位置（沿用既有 `clipReportValue` 截断口径，绝不带凭据值） */
  target?: string;
  /** 被丢弃的原值（仅 `droppedRule`） */
  value?: string;
}
/**
 * 分区内「可单独勾选的最小单元」（Phase 1 条目级导出选择）。
 *
 * 单元是**语义整体、不可再拆**：一个技能目录 bundle、一个会话目录、一个插件包。
 * 由 ConfigAdapter.listUnits() 声明；id 命名空间与导入侧 PlanItem.id 一致，
 * 保证「导出时勾选的单元」将来能直接映射到「导入时排除的条目」。
 */
interface ExportUnit {
  /** 全局唯一 id（`<section>:<单元路径>` / `plugin:<包名>` / `workspace:<id>` …） */
  id: string;
  /** 展示名（包名 / 目录名 / 工作区标题） */
  label: string;
  /** 副标题补充（版本 / 绝对路径等自行格式化的信息；**不要放 UI 文案模板**，文案由 i18n 负责） */
  detail?: string;
  /** 成员文件数（文件类单元用；UI 据此渲染「N 个文件」） */
  fileCount?: number;
  /** 单元体积（字节；文件类 = 成员文件合计） */
  sizeBytes: number;
  /**
   * 超大单元标记（计划 §3o RT16-6）：adapter 侧给出的**可判定**判据，界面据此决定要不要弹确认框。
   *
   * 为什么不在 adapter 里弹窗：host 侧不碰界面；而「整棵顶层目录一次点击授权」这件事的确认属于
   * 视图层（S8/S9）。这里只提供事实（文件数 + 体积），阈值判据留在产生它的 adapter 里。
   */
  needsConfirm?: {
    fileCount: number;
    sizeBytes: number;
  };
  /** 原子组：必须与本单元同进同出的其它单元 id（如 pnpm-workspace.yaml ↔ patch 文件） */
  lockedWith?: string[];
  /**
   * 本单元**拥有的会话 id**（工作区单元专用；issue #45）。
   *
   * 用途：勾选联动 —— 勾了会话就自动勾上它所属的工作区，取消工作区就取消它的会话。
   * 取值 = 工作区记录 sessionIds 原样（`session-<uuid>` 形态，与会话单元 id 的末段目录名归一化后配对），
   * 不翻译路径（跨机时路径不可靠）。
   */
  sessionIds?: string[];
  /**
   * 本单元 **path 的 cwd 目录键**（`projectKeyOf(path)`；工作区单元专用；issue #45）。
   *
   * 为什么需要第二判据：DSH 的 `sessionIds` **只登记了一部分会话**（真机实测：一次可选择 570 条会话里
   * 只有 23 条落在 sessionIds 内），而 DSH 自己按「会话 cwd 的目录键 == 工作区 path 的目录键」把会话显示在
   * 工作区下。勾选联动必须与**显示口径**一致，否则用户在界面上看到对话挂在某工作区下、勾它却不联动。
   */
  projectKey?: string;
  /**
   * 分组名（同分区内的二级分组；如 sessions 按工作区聚合——用户要求「按工作区分类对话」）。
   *
   * 语义：**纯展示层分组**，不参与勾选/导出契约（契约只认 id）。缺省 = 该单元按现有方式
   * 平铺渲染（skills / pluginFiles 等分区行为逐像素不变）。分组名是宿主直出的原始字符串
   * （工作区标题 / 项目键），UI 渲染前同样要过 redact()。
   */
  group?: string;
  /**
   * 本单元**挂在哪些父单元下面**（跨分区的展示嵌套；附件单元专用）。
   *
   * 用途：导出选择器把附件渲染成「会话行下面的子行」（用户要求：历史会话 > 工作区 > 会话 > 附件）。
   * 取值是**完整单元 id**（`sessions:<projectKey>/<sessionId>`），由 `enrichUnits()` 在预览期填；
   * 同一附件被多条会话引用时给出多个父 id（每个父下面都出现一次）。
   *
   * 与勾选契约的关系：**纯展示**。子行仍属自己那个分区，勾选照旧落到 `includeItems[父分区]`
   * ⇒ 导出请求不需要新字段（`buildExportRequest` 只按分区归集 id）。
   * 缺省 ≠ 空数组：缺省 = 不知道归属（扁平渲染），空数组不该出现（无父的单元不设该字段）。
   */
  parentUnitIds?: string[];
  /**
   * 父对话的会话裸键（`sessionIdKey(目录名)`；**只有 `origin='subagent'` 的子代理会话才有值**）。
   *
   * 用途：导出选择器里的「父 ↔ 子会话」勾选联动（勾父自动勾上它的子代理会话；勾子自动带上父）。
   * 为什么必须由宿主下发：父子关系只存在于 DSH 的会话存储里（`SessionStoreFacade.parentRelations()`），
   * 浏览器侧无从推断 —— 不下发时联动静默失效，界面勾选与包内容就会不一致（用户实测：勾 2 条、
   * 包里 41 条）。非 sessions 分区 / 非子代理会话一律不设该字段（不猜）。
   */
  parentSessionId?: string;
  /**
   * 空白会话（**从未提问过**；只有 sessions 分区的单元可能有值）。
   *
   * 用途：DSH 自己给这类会话的标题就是本地化的「新会话」（`session.new`），没有标题可显示。
   * 只下发**事实**，不下发文案 —— 界面按当前语言显示（与 DSH 同口径），绝不用 uuid 冒充标题。
   */
  blank?: boolean;
  /**
   * 该插件**声明的第三方数据区域**（只有 \`plugin:<包名>\` 单元可能有值；导出选择器「按插件看」用）。
   *
   * 用途：选择器要在**不读任何数据目录**的前提下画出「插件 → 数据目录 / 大文件」的树骨架 ——
   * 区域清单来自来源注册表（内置来源表 + 插件自述 dsh.dataDirs），是静态知识，零额外 I/O；
   * 体积与「实际有没有内容」等该分区的清单到货后再填。
   *
   * 语义：**纯展示**，不参与勾选/导出契约（契约只认 id）。这里是「注册表说它应该在哪儿」，
   * **不是**「磁盘上确实有」—— 界面必须把两者分开渲染（unread / 无内容 / 已读到）。
   */
  relatedAreas?: readonly PluginAreaRef[];
}
/** 声明来源：这条区域是被「哪个档案里安装的插件」声明出来的（内置来源没有这个字段）。 */
interface PluginSourceRef {
  readonly packageName: string;
  readonly profile: string;
}
/** 插件数据区域引用（pluginData / pluginAssets；只读展示用，不参与勾选契约）。 */
interface PluginAreaRef {
  section: 'pluginData' | 'pluginAssets';
  /** 区域所在的根（缺省按 osHome）：dshHome 区域的单元 id 必须带 `@$` 前缀，否则树里恒判 absent */
  root?: 'osHome' | 'dshHome' | 'absolute';
  /** home 相对 POSIX 路径 —— 就是该分区单元的 id 后缀（\`pluginData:storages/schedule.json\` 的末段） */
  relPath: string;
  /** 区域角色：config 归 pluginData，assets 归 pluginAssets */
  role: 'config' | 'assets';
  /** 声明方给的显示名（缺省 = 没写）。展示用，绝不参与勾选/导出契约。 */
  label?: string;
  /**
   * 声明方给的稳定身份（`dsh.dataDirs[].id`）。给了它，单元 id 用它而不是路径 —— 目录改名
   * 不会让用户的勾选悄悄漂走。展示用之外**只**影响单元 id，不进包、不参与冲突判定。
   */
  areaId?: string;
  /**
   * 这条区域来自哪份「已安装插件」的声明（档案名 + 包名）。**展示用**：数据本身在系统主目录、
   * 与档案无关，换档案后同一份数据仍在这里；界面必须说清它属于哪个档案，别让用户以为当前档案在用它。
   */
  source?: PluginSourceRef;
}
type PlanItemKind = 'Create' | 'Update' | 'Skip' | 'Conflict' | 'Install' | 'MissingSecret' | 'MissingDependency' | 'PathMapping' | 'Warning' | 'Error';
type ItemResolution = 'keepCurrent' | 'useImported' | 'review';
type GlobalConflictStrategy = 'merge' | 'replace' | 'skipExisting';
/**
 * 会话格式处置（T1）：导入/同步遇到「本机读不了的会话」时怎么办。
 *
 * 是 client ↔ host 的**线上契约**（请求体字段 `sessionFormatDisposition`），因此登记在 core
 * （与 ItemResolution / GlobalConflictStrategy 同级），由 `src/ui/session-format-disposition.ts`
 * 提供判定与展示逻辑；core 引擎本身不消费它（由路由在计划阶段判定，core 只负责把
 * 「哪条会话读不了」标到 PlanItem.formatUnsupported 上）。
 */
type SessionFormatDisposition = 'abort' | 'skip' | 'guide';
interface ConflictDecision {
  itemId: string;
  resolution: ItemResolution;
  /**
   * 这条裁决是**谁**下的（issue #136 A）：
   * - `'item'`：用户对该计划项逐项决策（`decisions.resolutions[id]`，含导入页的逐行确认）——
   *   适配器可把它当作「我确实要这一行按导入值写」的确认。
   * - `'section'`：由**分区级**裁决换算而来（合并落地 `planMergeApply` 的 second pass 把
   *   「该分区已裁决」逐项注入成 `useImported`）。分区级裁决决定「分区是否应用」，
   *   不构成对某一行值的确认，写回守卫不得据此清空本机明文。
   * - 缺省：未标注来源。写回守卫按**未确认**处理（默认拒绝清空）—— 忘了标注只会少清空，
   *   不会误清空；确认必须显式写明来源。
   */
  decidedBy?: 'item' | 'section';
}
interface PathIssue {
  kind: 'missing' | 'platformMismatch' | 'homeMismatch';
  value: string;
  mappedTo?: string;
  /**
   * 这条路径来自哪个分区（目前只有 workspaces / mcp 会被探测出路径问题）。
   *
   * 为什么要有它：导入向导的路径映射页必须**只问这次真的会写盘的路径** ——
   * 用户没勾「工作区」时不该被要求为工作区路径指定新位置（真机反馈：明明没选工作区，
   * 却被列了 7 条工作区路径）。core 只负责如实标注来源，是否要问由调用方结合本次选择决定。
   * 缺省 = 来源未知（旧宿主未回传该字段）→ 调用方按「保守显示」处理。
   */
  section?: SectionId;
}
interface SnapshotTarget {
  adapter: SectionId;
  ref: string;
  /**
   * patch 行类目标的**所在层**（相对 homeDir 的 POSIX 路径，见 core/patch-layers.ts）。
   *
   * 为什么必须带上：patch 行有两层（home 层 + profile 层），同一 `ref`（lineId）在两层的
   * 原值不同、写入位置也不同。缺省 = 用户层（`cordis.patch.yml`），保持旧调用方行为不变。
   */
  file?: string;
}
interface PlanItem {
  id: string;
  /**
   * 「最小可拆单元」id（Phase 2 条目级导入选择，可选）。
   *
   * 为什么需要它：导入选择器不能按裸计划项勾选 —— skills/sessions 的计划项是**逐文件**的
   * （`skills:bar/SKILL.md`、`skills:bar/ref.md`），而用户心智里是一个技能/一次会话。
   * 由适配器用与导出侧 `listUnits()` **同一套** unitIdOf 规则声明单元 id，两端因此自动对齐
   * （排除 `skills:bar` 即排除其全部成员项），UI 无需猜前缀。
   *
   * 缺省 = 本项自身即一个单元（插件包、工作区记录、patch 行等）。
   */
  unitId?: string;
  /**
   * 单元的**展示名**（可选；宿主在计划生成后填充，如 sessions 的「会话标题」）。
   *
   * 为什么由宿主填：会话标题在 DSH 自己的存储里（`$DSH_HOME/storages/session_projcache.json`），
   * 引擎看不到也不该猜。缺省 = UI 退回用单元 id（会话目录名）显示 —— 用户实测「导入页只显示
   * 文件名」就是这个缺省态。纯展示字段：不参与勾选/执行契约。
   */
  label?: string;
  /** 单元的**二级分组名**（可选，同 `/export-preview` 的 `ExportUnit.group` 语义；纯展示）。 */
  group?: string;
  /** 空白会话（从未提问；同 `ExportUnit.blank`，只下发事实、文案由界面本地化）。 */
  blank?: boolean;
  /** 本项对应的**工作区记录拥有的会话 id**（工作区计划项专用；issue #45 勾选联动）。 */
  sessionIds?: string[];
  /** 本工作区计划项 **path 的 cwd 目录键**（`projectKeyOf(path)`；issue #45 勾选联动第二判据）。 */
  projectKey?: string;
  /**
   * 本单元挂在哪些父单元下面（跨分区展示嵌套；**目前只有附件计划项会带**）。
   *
   * 与 `ExportUnit.parentUnitIds` 同义，只是数据来源相反：导出侧由 `enrichUnits()` 读**本机**
   * 会话日志算归属，导入侧由 `AttachmentsAdapter.analyzeImport()` 读**包内** sessions 日志算
   * （`refsOfLogBytes()` 同一份解析口径）。缺省 = 归属不可知（解析失败 / 无 sessions 分区 / 日志
   * 超上限），UI 退回扁平渲染；**不在清单里的父 id** 由 UI 过滤掉，不猜归属。
   */
  parentUnitIds?: string[];
  /**
   * 父对话的会话裸键（只有子代理会话的计划项可能有值）。
   *
   * 与 `ExportUnit.parentSessionId` 同义（勾选联动「勾子带父、勾父带子树」）。导入侧由包内
   * sessions 的分区数据算出；算不出就不设字段（不猜）。
   */
  parentSessionId?: string;
  /**
   * 本插件声明的关联数据区域（`plugin:<包名>` 计划项专用；与 `ExportUnit.relatedAreas` 同源）。
   *
   * 导入预览页的「按插件看」树依赖它把 `pluginData` / `pluginAssets` 单元挂到对应插件名下；
   * 缺省 = 该插件无关联区域，纯展示字段，不参与执行契约。
   */
  relatedAreas?: readonly PluginAreaRef[];
  kind: PlanItemKind;
  adapter: SectionId;
  description: string;
  detail?: string;
  severity: 'info' | 'warning' | 'error';
  /**
   * 本项对应的会话单元**本机读不了**（格式版本高于本机 DSH 支持的版本）。
   *
   * 语义：DSH 读会话时对非本 build 的 `header.version` 直接拒绝，而会话列表静默跳过
   * → 这一项即使写入成功，用户在 DSH 里也看不到这条对话。UI 据此提供「中止 / 跳过 / 引导升级」。
   */
  formatUnsupported?: {
    version: number;
    target: number;
  };
  /**
   * P3：本项对应的会话单元**与本机同名会话的逐条比对结论**（展示字段；唯一会动 kind 的场合见下）。
   *
   * 为什么必须下沉到计划项：用户勾选/取消的是计划项，而「这一条会把本机多出来的 40 条消息
   * 覆盖掉」这句话只有挂在这一项上才指认得清。缺失 = 未比对（本机没有同名会话 / 未跑比对）。
   *
   * 唯一例外（D6）：导出侧重打包过的会话日志「字节不同、事件逐条一致」，文件哈希判等必然判
   * 冲突；此时 `verdict === 'identical'` 且两侧都没有单边领先的事件条数 → 该项被改判 `Skip`
   * （不写入任何内容），description 换成 `import.sessionIdentical`。判定只在
   * `session-verdict-plan.ts` 一处，且不碰 `Error` 项与其它分区。
   */
  sessionVerdict?: SessionVerdictFlag;
  conflict?: ConflictDecision;
  /** 冲突项的两方/三方展示快照（纯展示字段；由适配器填充，出口须脱敏，不参与执行契约）。 */
  conflictPreview?: {
    local?: unknown;
    remote?: unknown;
    ancestor?: unknown;
    diff?: string;
  };
  pathMapping?: PathMapping;
  missingDependency?: string;
  target?: SnapshotTarget;
}
/**
 * 同名会话的比对结论。
 *
 * - `new`：本机没有这条会话（导入 = 新增，不覆盖任何东西）；
 * - `identical`：逐条一致（含「只差 bookkeeping 事件」）；
 * - `packAhead`：包内是本机的延长 → 导入后本机多出 N 条；
 * - `localAhead`：本机是包内的延长 → **导入会覆盖掉本机多出的 N 条**；
 * - `diverged`：前缀之后两边都有内容（分叉；导入按包为准）；
 * - `unreadable`：本机那一份读不出来（日志损坏/门面不可用）→ 不猜，不算一致。
 */
type SessionVerdict = 'new' | 'identical' | 'packAhead' | 'localAhead' | 'diverged' | 'unreadable';
/** 单个会话单元的比对结果（unitId 与计划项同形：`<projectKey>/<会话目录>`）。 */
interface SessionCompareRow {
  unitId: string;
  verdict: SessionVerdict;
  /** 包内该单元的事件条数（多份日志累加） */
  packEvents: number;
  /** 本机同名单位的事件条数 */
  localEvents: number;
  /** 包比本机多出的条数（packAhead / diverged 时给出） */
  packAheadBy?: number;
  /** 本机比包多出的条数（localAhead / diverged 时给出；diverged = 会被覆盖掉的条数） */
  localAheadBy?: number;
  /** 首个不一致位置（0 起；diverged 时给出） */
  divergedAt?: number;
  /** 会话标题（读得到时给；读不到不猜） */
  title?: string;
}
/** 体检摘要：逐条明细 + 附件缺口 + 抽样情况。 */
interface SessionCompareSummary {
  /** 真正比对过的会话单元**
   *  （受条数/字节预算约束；未比对的不进 rows） */
  rows: SessionCompareRow[];
  /** 因预算未比对的单元数（>0 时报告必须写明「另有 N 条未比对」） */
  skipped: number;
  /** 包内会话日志引用到的附件 id 总数（含重复去重后） */
  attachmentsReferenced: number;
  /** 被引用但**包内没有**该对象的附件 id（导入后会显示为缺失） */
  attachmentsMissing: string[];
}
/** 计划项上的比对标记（只读展示用；不含本机事件正文）。 */
interface SessionVerdictFlag {
  verdict: SessionVerdict;
  packEvents: number;
  localEvents: number;
  /** 本机比包多出的条数（>0 时 UI 必须明说「会覆盖掉」） */
  localAheadBy?: number;
  packAheadBy?: number;
}
interface ImportAnalysis {
  valid: boolean;
  errors: string[];
  warnings: string[];
  compatibility: 'excellent' | 'good' | 'partial' | 'unsupported';
  /**
   * 兼容性判定的**结构化原因**（可选；旧调用方缺省即不展示 —— 界面按原因解释评分，
   * 见 `CompatibilityReason`）。与 `compatibility` 同源，永不单独维护。
   */
  compatibilityReasons?: CompatibilityReason[];
  /**
   * 备份侧事实（可选）：来源 DSH 版本 / 平台 / schema 版本。
   * 界面用它解释「为什么是部分兼容」（例如跨平台、来源更旧/更新）。
   */
  source?: {
    dshVersion: string;
    platform: string;
    schemaVersion: number;
  };
  /** 本机侧对照（可选）：当前 DSH 版本 / 平台。与 `source` 成对展示，缺省则界面不显示对照行。 */
  target?: {
    dshVersion: string;
    platform: string;
  };
  sectionsInZip: SectionId[];
  /**
   * 备份 manifest 声明启用、但**本版本不认识**的分区 id（不在 `SECTION_IDS` 中）。
   *
   * 语义（G-01/G-02/G-03）：这些分区的数据被跳过、未导入，且**绝不**计入
   * `missingSections` —— 它们并非「备份声明了但文件缺失」，而是「本插件不认识」。
   *
   * 当前用户可见路径是 `warnings` 里的文案键 `import.unsupportedSections`
   * （`ImportWizardView` 直接渲染 `analysis.warnings`）；本字段供第三方实现者与
   * 后续 UI 做结构化展示（例如把「未知分区」与「版本过高」分列）。**尚无 UI 消费点。**
   */
  unsupportedSections: string[];
  /**
   * 已知分区、但其数据 `version` **高于**本版本支持的 1 → 该分区已被跳过（G-05）。
   *
   * 与 `unsupportedSections` 的区别：那个是「本插件不认识这个分区」，这个是
   * 「认识这个分区，但它来自更新的格式」。两者都只告警、不阻断整个 bundle。
   *
   * 当前用户可见路径是 `warnings` 里的文案键 `import.unsupportedSectionVersion`；
   * 本字段供第三方实现者与后续 UI 与 `unsupportedSections` 分列展示。**尚无 UI 消费点。**
   */
  unsupportedVersions: {
    section: SectionId;
    version: number;
  }[];
  pluginSummary: {
    installed: number;
    toInstall: number;
  };
  pathIssues: PathIssue[];
  secretCount: number;
  dependencyIssues: {
    item: string;
    dependency: string;
  }[];
  /** 备份是否加密（manifest.security.encrypted）：加密备份的凭据必须用解密密码恢复 */
  encrypted: boolean;
  /**
   * 会话格式体检摘要（可选；宿主未注入探针 / 本机版本解析不到时为 undefined）。
   *
   * `unreadable` 只含**明确判定读不了**的会话单元（version > 本机支持版本）；
   * `target` 为 null 表示本机版本无法判定（此时不猜、不判读不了）。
   */
  sessionFormats?: {
    target: number | null;
    unreadable: {
      unitId: string;
      version: number;
    }[];
    sampled: number;
    skipped: number;
  };
  /**
   * P3：会话逐条比对摘要（可选；包里没有会话 / 本机读不到会话目录时为 undefined）。
   *
   * 与 `sessionFormats` 互补：格式体检回答「本机读不读得了」，本字段回答「导入会覆盖掉什么」。
   */
  sessionCompare?: SessionCompareSummary;
  /**
   * 凭据可恢复性摘要（issue #39 Feature 2；**可选字段**，旧调用方零改动）。
   *
   * 目的：让宿主不必自己解开 `security/secrets.enc` 再解析 `.credentials.yaml` 才能
   * 判断「包里的凭据能不能自动回填」（那等于把 `.credentials.yaml` 的布局知识复制到
   * 每个宿主，正是 issue #39 的坑）。**只回传 ref 名，永远不回传任何值。**
   *
   *  - `inArchive`：归档声明携带真实凭据值（`manifest.security.containsSecrets`）；
   *  - `refs`：本次分析**实际解出**的凭据 ref 名（宿主未提供解密结果时为 `[]`；
   *    即「包含密码」这一前提不具备时，只能给出 `inArchive=true` 而不能给出名字）；
   *  - `satisfied`：`refs` 中**本机已配置**的子集（无需回填、也无需人工补录）。
   */
  credentials?: {
    inArchive: boolean;
    refs: string[];
    satisfied: string[];
  };
}
interface ImportDecisions {
  strategy: GlobalConflictStrategy;
  resolutions: Record<string, ItemResolution>;
  pathMappings: PathMapping[];
  /**
   * P4「导入到 <目录>」：把包内每个工作区放到该目录下的同名子目录里（重名顺延 -2 / -3）。
   *
   * 缺省/空 = 不推导（工作区路径仍由基础路径重定基与用户映射决定，行为与改造前一致）。
   * 推导结果以 PathMapping（appliesTo: ['workspaces']）形式并入计划，排在基础路径重定基**之前**，
   * 因此它覆盖「导出机 home → 本机 home」的自动重定基；用户手填的工作区映射仍然最优先（被跳过的源路径不推导）。
   */
  workspaceRoot?: string;
}
interface ImportPlan {
  items: PlanItem[];
  globalStrategy: GlobalConflictStrategy;
  pathMappings: PathMapping[];
  /**
   * 本次**自动**加入的基础路径重定基规则（导出机 DSH home → 本机 DSH home；issue #45）。
   *
   * 只读展示用：它已被并入 pathMappings（排在最前，用户映射随后生效）。缺省 = 两边基础路径相同
   * 或旧包没带 sourceHome（此时不做任何自动改写，行为与改造前一致）。
   */
  automaticMappings?: PathMapping[];
  missingSecrets: {
    ref: string;
    required: boolean;
  }[];
  needsRestart: boolean;
  estimatedActions: Record<SectionId, number>;
  /** F4：被删除墓碑（tombstone）过滤掉的计划项（缺省/空数组 = 无过滤；UI 据此提示用户） */
  skippedTombstoned?: SkippedTombstone[];
}
/** F4：被墓碑过滤的计划项记录（条目级：kind+id；分区级：kind='section'，id=分区 id） */
interface SkippedTombstone {
  kind: TombstoneKind;
  id: string;
  adapter: SectionId;
}
interface ExecutedItem {
  itemId: string;
  /** warning = 未应用但非致命（目标不可达等），不计入失败、不触发回滚 */
  status: 'ok' | 'skipped' | 'warning' | 'failed';
  message?: string;
  /** 用户主动跳过（导入中点击「跳过当前插件」）：status 为 skipped 且此标记为 true。
   * 结果页据此区分「用户跳过」与「引擎跳过」，并提供重试入口。 */
  skippedByUser?: boolean;
  /** 失败类别（透传自 `ApplyResult.category`；缺省 = 该项所属适配器没给出类别） */
  category?: string;
}
/**
 * 本次导入「没有生效」的计划项（`status: 'warning'`：非致命失败，未触发回滚也不计入失败）。
 *
 * 为什么必须单独成一个字段（issue #56 的第二条线）：插件安装失败是**刻意**的 warning
 * （一个装不上的插件不该拖垮已成功的其余配置，§34.17），但结果对象里只有 `ok: true` 与
 * 一串 warnings —— 同步/导入的上层据此只报「成功」，用户看到的是「同步完成」，
 * 而**排在它后面的步骤根本没执行**（真机：插件安装排在凭据之前，于是密钥没导进来，
 * 用户是靠事后翻日志才发现）。本字段让「哪一项没生效」成为结果的一部分，
 * 由上层如实展示，而不是埋在告警列表里。
 *
 * `adapter` 是自由字符串（**刻意不声明为 SectionId**）：warning 项也可能来自分区收尾
 * （itemId 形如 `plugins:finalize`），此处只作展示用的分类标签。
 */
interface ImportIneffectiveItem {
  /** 计划项 id（含收尾项 `<adapter>:finalizeImport`） */
  itemId: string;
  /** 分区/步骤分类（展示用） */
  adapter: string;
  /** 如实原因（已含可复制的手动修复提示） */
  message?: string;
  /**
   * 失败类别（issue #154）：插件通道用 `'plugin-install'` / `'plugin-update'` /
   * `'plugin-remove'`；缺省 = 适配器没给出类别（不猜、不按 itemId 前缀推导）。
   *
   * 上层据此把「N 条同质告警」折成「N 个安装失败、N 个更新失败」，
   * 并让「部分应用不得回推」有稳定判据（谁没落地、落的是哪一类）。
   */
  category?: string;
  /**
   * 该项**真正所属的分区 id**（issue #154）：插件项恒为 `'plugins'`。
   *
   * 必须与 `adapter` 分开：`adapter` 是展示字符串（插件项取到的是 `'plugin'`），
   * 不能当分区 id 用（`plugin` 不是 `SectionId`）。这里取「当前正在执行的那个适配器」
   * 的 `id`，不从 `itemId` 前缀猜。
   */
  sectionId?: SectionId;
}
interface ImportResult {
  ok: boolean;
  executed: ExecutedItem[];
  needsRestart: boolean;
  missingSecrets: string[];
  warnings: string[];
  rollback: RollbackReport | null;
  snapshotId: string | null;
  /**
   * 未生效项（status='warning'；字段只增不改，旧调用方忽略即可）。
   *
   * 与 `ok` 的关系：**不改变** ok 语义（warning 仍不算失败、不触发回滚）——
   * 这里只是把「部分成功」从「一串文字」升级为「可判定的结论」。
   * 空数组时省略该字段（旧行为逐字节不变）。
   */
  ineffective?: ImportIneffectiveItem[];
  /** F4：本次导入被删除墓碑过滤掉的条目（缺省/空 = 无过滤；UI 据此提示用户） */
  skippedTombstoned?: SkippedTombstone[];
  /**
   * issue #39：本次导入**从加密归档内解出并回填本机**的凭据条数（字段只增不改）。
   * 缺省 = 未经归档恢复（普通备份 / 用户手工补录），此时不出现该字段。
   * 只回传条数，绝不回传 ref 名或值——结果会进 run 账并回传浏览器。
   */
  credentialsRestored?: number;
  /**
   * 用户在运行中心终止了本次导入（宿主 /runs/cancel 在**计划项边界**协作式取消）。
   * true 时 executed 只覆盖已尝试的项，且 keptPartial 表明用户如何处置已应用部分。
   */
  cancelled?: boolean;
  /**
   * 终止时用户选择「保留已应用项」（cancelled=true 时才有意义）。
   * 保留 = 在安全点停下 + 跑完分区收尾 + 未执行项在 journal 里显式标 skipped。
   * 此时快照**保持可用**（不标 done / 不标 rolled-back），用户可事后在「备份」页手动回滚。
   */
  keptPartial?: boolean;
  /**
   * keptPartial=true 时的启动自洽审计结论（缺省 = 未审计，UI 必须如实说「未验证」）。
   * 字段只增不改：旧客户端忽略它即可。
   */
  bootSafety?: {
    verdict: 'safe' | 'repaired' | 'unsafe';
    issues: {
      id: string;
      severity: 'warn' | 'error';
      detail: string;
      fixed: boolean;
    }[];
    prunedBundles: {
      name: string;
      reason: string;
    }[];
    unchecked: string[];
  };
  /**
   * 本轮 executed 的 `itemId` → 分区 id（含 `<adapter>:finalize` / `:finalizeImport` 这类收尾项）。
   * 缺省 = 老结果无此信息（调用方按「映射不到」的保守侧处理）。
   *
   * 为什么必须由 analyzer 透出：收尾项不在 `plan.items` 里，只按计划建表必然把它们判成
   * 「无法归属」⇒ 整轮 applied 全记未落地；按 itemId 前缀反推分区会误判（`plugins:install:xxx`）。
   * 字段只增不改：旧调用方忽略即可。
   */
  executedSectionIds?: ReadonlyMap<string, SectionId>;
}
interface RollbackReport {
  full: boolean;
  restored: string[];
  failed: {
    item: string;
    reason: string;
    manualHint?: string;
  }[];
}
/**
 * 兼容性判定的**结构化原因**（2026-09：把「为什么是这个评分」暴露给 UI）。
 *
 * 为什么需要：此前只有一档总分（excellent/good/partial/unsupported），用户看到
 * 「部分兼容」却不知道该处理什么；core 里唯一能解释的 `describeCompatibility()`
 * 是**硬编码中文**的整句（不能进 i18n 字典，界面也不该直接渲染）。
 *
 * 约定：这里只产出**语义 + 数据**，文案由界面按 kind 查字典（zh/en 各自解析）；
 * `sourceDsh`/`targetDsh`/`sourcePlatform`/`targetPlatform` 是给界面填入文案的**原始事实**，
 * 不是可展示文本。
 */
type CompatibilityReason = {
  kind: 'schemaUnsupported';
  schemaVersion: number;
} | {
  kind: 'crossPlatform';
  sourcePlatform: string;
  targetPlatform: string;
} | {
  kind: 'missingSections';
  sections: SectionId[];
} | {
  kind: 'sourceNewer';
  sourceDsh: string;
  targetDsh: string;
} | {
  kind: 'sourceOlder';
  sourceDsh: string;
  targetDsh: string;
};
interface ExportReport {
  included: {
    section: SectionId;
    counts: Record<string, number>;
  }[];
  excluded: SectionId[];
  security: {
    secretsExcluded: boolean;
    containsSecrets: boolean;
    encrypted: boolean;
    redactedHits: number;
    /** 本次导出镜像到本机 vault 的敏感文件数（文件级 vault；0 或缺失 = 未镜像） */
    vaultRefreshed?: number;
  };
  file: {
    name: string;
    sizeBytes: number;
  };
  warnings: string[];
  diagnostics?: ReportDiagnostic[];
}
/** 推不出分区的条目归到这里（渲染时排在已知分区之后）。 */
declare const UNKNOWN_SECTION: 'unknown';
/** 条目所属分区：注册表里的分区 id，或 `'unknown'`。 */
type ExecutableSectionId = SectionId | typeof UNKNOWN_SECTION;
/**
 * 归档内一个可执行条目：分区归属 + ZIP 内相对路径。
 *
 * `path` 是**折叠 `.`/`..` 之后**的相对路径（大小写原样保留）；折叠后仍越根的条目
 * 在 `executableEntriesOf()` 里就被丢掉，所以这里不会出现 `../` 开头的幻影路径。
 */
interface ExecutableEntry {
  section: ExecutableSectionId;
  path: string;
}
/**
 * 端口层的**消费侧口径**（`ImportPort.analyzeImport`）：清单可以缺席 ——
 * 旧版本落盘的分析结果（sessionStorage 里的旧对象）、以及测试夹具里的 `ImportAnalysis` 字面量都没有它。
 *
 * 因此消费方禁止直接下标访问，必须先过 `executableEntriesFromAnalysis()`（缺失 ⇒ 空数组）。
 * 生产侧仍用上面的严格类型，让「分析器忘了附清单」在编译期就暴露，而不是靠运行时兜底掩盖。
 */
type ImportAnalysisPortResult = ImportAnalysis & {
  executableEntries?: ExecutableEntry[];
};
/** 迁移预览（计划 §6.2 决策点：列出将获新身份 / 将映射 / 无法映射的数量） */
interface IdentityMigrationPreview {
  readonly reidentified: number;
  readonly mappedSelections: number;
  readonly unmappedSelections: number;
}
/**
 * run 类型：导出 / 导入 / 自动同步 / 一键同步逐项应用 / 定时备份 / 快照恢复 / 配置档案切换 / recovery 恢复 /
 * 通用写操作（`operation`：持环境锁的其余写入口，具体是哪一个写在 `RunState.op`）。
 */
type RunKind = 'export' | 'import' | 'autosync' | 'sync-apply' | 'backup-schedule' | 'restore' | 'profile-switch' | 'recovery' | 'operation';
/** run 状态：进行中 / 完成 / 失败。 */
type RunStatus = 'running' | 'done' | 'failed';
/** 单个 run 的实时状态（/progress 返回体；纯 JSON 可序列化）。 */
interface RunState {
  /** 不可猜测的 run id（32 hex 字符）。 */
  runId: string;
  kind: RunKind;
  status: RunStatus;
  /** 当前分区（adapter id 或导入阶段名）；无则 null。 */
  section: string | null;
  /** 分区总数（导出 = 选中分区数；导入无此语义 = null）。 */
  sectionTotal: number | null;
  /** 已完成的内部计数（导出 = 当前分区序号；导入 = 已处理计划项数）。 */
  item: number | null;
  /** 内部计数总数（导出 = 分区总数；导入 = 计划项总数）。 */
  itemTotal: number | null;
  /** 非敏感进度摘要（当前分区 / 当前计划项 id）。 */
  detail: string | null;
  /** 执行日志行（导入为逐计划项操作 + 子进程命令；append-only，封顶 MAX_RUN_LOG_LINES）。
   * 只存非敏感文本（命令/操作摘要），绝不写入密钥、密码、秘密补录值。 */
  log: string[];
  /** 完成时的业务结果（仅 JSON 可序列化、不含秘密值）。 */
  result?: unknown;
  /** 失败时的错误消息（非敏感）。 */
  error?: string;
  /**
   * 「已暂停，等待用户决策」（用户终止导入后，宿主等 /runs/cancel/decision）。
   * 非 null 时 UI 必须弹出「回滚 / 保留已应用项」选择；轮询方据此区分
   * 「run 卡住了」与「run 在等人」——没有这个字段，界面只能干等。
   */
  pendingDecision?: 'cancel' | null;
  /**
   * 终止请求到达时刻（毫秒；null/缺省 = 未请求终止）。
   * 终止是**协作式**的：请求先到、真正生效要等当前计划项结束。等多久用户必须看得见 ——
   * 没有这个时间戳，界面只能说一句「完成当前任务后终止」，用户无从判断是「在装插件（正常）」
   * 还是「卡死了（要重启）」。
   */
  cancelRequestedAt?: number | null;
  /**
   * 通用写操作的入口名（= 环境锁的 op，如 `sync-push` / `profile-delete`；只在 kind=`operation` 时出现）。
   * 只是机器名，不含路径/目标等任何用户数据。
   */
  op?: string;
  /**
   * 自动同步的**触发来源**（只在 kind=`autosync` 时出现；登记时写入，运行中一样可见）。
   *
   * 为什么必须在 register 时写：运行中的轮次还没有 result，若只在收尾写标记，运行中心与
   * 底部状态栏在「正在跑」的那几秒照样闪一次 —— 那正是用户抱怨的形态（2026-12-14 真机）。
   */
  trigger?: string;
  createdAt: number;
  updatedAt: number;
}
/** 列举失败的原因码（客户端按它选字典键）。 */
type BrowseErrorCode = 'not-found' | 'denied' | 'failed' | 'not-absolute';
/** 一条条目：目录（可进入）或文件（可选中）。 */
interface BrowseEntry {
  /** 末段名字（驱动器根即盘符本身，如 `D:\\`）。 */
  name: string;
  /** 绝对路径（客户端原样回填输入框）。 */
  path: string;
  kind: 'dir' | 'file';
}
/** 列举结果。 */
interface BrowseResult {
  /** 当前列出的目录；空串 = 「此电脑」（Windows 的盘符根列表）。 */
  path: string;
  /** 上一级；已是根时为 null。 */
  parent: string | null;
  /** 用户主目录（界面上的快捷入口；不随 path 变化）。 */
  home: string;
  entries: BrowseEntry[];
  /** 命中 {@link BROWSE_ENTRY_LIMIT} 被截断。 */
  truncated: boolean;
  /** 失败原因码；成功为 null。 */
  error: BrowseErrorCode | null;
}
type NativePickReason = 'canceled' | 'unsupported' | 'failed';
type NativePickResult = {
  ok: true;
  path: string;
} | {
  ok: false;
  reason: NativePickReason;
  detail?: string;
};
/**
 * 客户端展示层（src/ui/*、src/client/common/*）的渲染文案目录（zh 源语言 / en 镜像）。
 *
 * 与 core 的 messages.ts 分工：本目录负责「客户端纯渲染层」（ReportView / ErrorBanner /
 * ProgressBar / sync-view）产生的中文文案；core 侧引擎消息已随 API 数据源翻译。
 * 这些纯函数原先直接内嵌中文，现经 UiDict 注入：Client 挂载时按 ctx.locale 提供。
 *
 * 纪律：
 *  - TextKey 类型 = keyof typeof uiZh，en 缺键/多键即编译错误；
 *  - {param} 插值，缺参原样保留。
 */
declare const uiZh: {
  readonly commonClose: '关闭';
  readonly commonCancel: '取消';
  readonly commonRetry: '重试';
  readonly commonUnknownError: '未知错误';
  readonly 'export.download': '下载备份文件';
  readonly 'export.run': '开始导出';
  readonly 'export.selectionWarnings': '以下分区为设备相关数据，跨设备导入时可能不适用：';
  readonly 'export.included': '已包含';
  readonly 'export.excluded': '未包含';
  readonly 'export.unknownSection': '未知分区：{id}';
  readonly 'export.deviceSpecific': '{label} 为设备相关数据（{portability}），跨设备导入时可能不适用';
  readonly 'export.crossVersionHint': '本次包含第三方插件数据 / 插件资源：目标机没装对应插件时，这些文件不会有插件来认领';
  readonly 'hint.dataDir.droppedRule': '{plugin} 的声明里 {field} 有一条写法不合法（{value}），已忽略这条规则；改好 {field} 再导出，这部分数据才会按你的意图收录';
  readonly 'hint.dataDir.envOverride': '{plugin} 的 {area} 位置由环境变量 {envVar} 决定，当前指向 {target}；要回到声明里的位置，删掉或改正这个变量';
  readonly 'hint.dataDir.notAuthorized': '{plugin} 的 {area} 在系统主目录之外（{target}），未授权，所以这次没有收录；在声明里给这个区域加 {field} 才会收录';
  readonly 'hint.dataDir.more': '另有 {count} 条同类提示未展开';
  readonly 'hint.dataDir.group': '这些数据没进备份';
  readonly 'hint.identityMigration.mapped': '{count} 个勾选会跟着数据走（这块数据换了身份，勾选不会丢）';
  readonly 'hint.identityMigration.unmapped': '{count} 个勾选无法映射（对应的插件或区域可能已被卸载）；确认后再导出';
  readonly 'hint.identityMigration.group': '勾选迁移';
  readonly 'report.backupCreated': '备份已创建';
  readonly 'report.importComplete': '导入完成';
  readonly 'report.importFailed': '导入失败';
  readonly 'report.tombstonedSkipped': '已按删除记录跳过 {count} 项';
  readonly 'report.included': '已包含：';
  readonly 'report.excluded': '未包含：';
  readonly 'report.security': '安全：';
  readonly 'report.apiKeysExcluded': 'API 密钥已排除：';
  readonly 'report.containsSecrets': '包含密钥：';
  readonly 'report.encrypted': '已加密：';
  readonly 'report.redacted': '{count} 个敏感字段已脱敏';
  readonly 'report.file': '文件：';
  readonly 'report.yes': '是';
  readonly 'report.yesEncrypted': '是（加密）';
  readonly 'report.no': '否';
  readonly 'report.importedRestored': '已导入/恢复';
  readonly 'report.skipped': '跳过';
  readonly 'report.needAttention': '需注意';
  readonly 'report.failed': '失败';
  readonly 'report.noChanges': '无变更';
  readonly 'report.reason': '原因';
  readonly 'report.note': '说明';
  readonly 'report.unknownReason': '未知原因';
  readonly 'report.problems': '需要你关注（{count}）';
  readonly 'report.sectionDetail': '分区明细';
  readonly 'report.other': '其它';
  readonly 'report.fullText': '完整文本报告（含逐项原因）';
  readonly 'report.secrets': '密钥：';
  readonly 'report.credentialsNeedEntry': '{count} 个凭据需要补录';
  readonly 'report.restartPluginsMcp': '插件/MCP 更改将在重启 DSH 后生效';
  readonly 'report.rollbackFull': '回滚：已完整恢复导入前的配置。';
  readonly 'report.rollbackPartial': '回滚部分完成。';
  readonly 'report.rollbackManual': '以下项目可能需要人工恢复：';
  readonly 'report.restored': '已恢复：{count} 项';
  readonly 'report.includedCount': '已包含 {count}';
  readonly 'report.excludedCount': '未包含 {count}';
  readonly 'report.badgeEncrypted': '已加密';
  readonly 'report.badgeNoSecrets': '不含密钥';
  readonly 'report.badgeRedacted': '{count} 项已脱敏';
  readonly 'report.rollback': '回滚';
  readonly 'report.action.fixIssues': '查看失败项';
  readonly 'report.includedSections': '已包含的分区';
  readonly 'report.excludedSections': '未包含的分区';
  readonly 'report.warnings': '注意事项';
  readonly 'report.unit.namespaces': '个命名空间';
  readonly 'report.unit.files': '个文件';
  readonly 'report.unit.servers': '个服务器';
  readonly 'report.unit.providers': '个 Provider';
  readonly 'report.unit.plugins': '个插件';
  readonly 'report.unit.patchLines': '行补丁';
  readonly 'report.unit.patchFiles': '个补丁文件';
  readonly 'report.unit.localTarballs': '个本地包';
  readonly 'report.unit.prompts': '条提示词';
  readonly 'report.unit.workspaces': '个工作区';
  readonly 'report.unit.credentials': '项凭据状态';
  readonly 'report.unit.notes': '条说明';
  readonly 'error.notMounted': 'config-manager 服务未挂载（插件未加载）：请确认 profile 中已安装 dsh-sync-lite 并重启 DSH';
  readonly 'error.apiPathMissed': '接口路径未命中（HTTP {status}）：请求前缀为 {base}，但该路径没有返回 JSON —— 若你经反向代理挂在子路径下，请检查代理是否转发了这个前缀（issue #108）';
  readonly 'error.httpInvalidJson': 'HTTP {status}: 无效的 JSON 响应';
  readonly 'error.mutationLockedHint': '另一个写操作正在执行（或安全模式 / 残留锁在保护中）：等它结束后重试；一直不恢复时，到「环境」页处理环境锁或解除安全模式。';
  readonly 'error.transactionRecoveryHint': '上一次写操作没有收尾：先在「环境」页完成事故恢复，再重试。';
  readonly 'error.fallback': '操作失败';
  readonly 'error.requestTimeout': '请求超时（{seconds} 秒）：未在时限内收到宿主响应，请重试';
  readonly 'error.downloadFailed': '下载失败：HTTP {status}';
  readonly 'error.exportTimeout': '导出超时（{minutes} 分钟）：导出过程未完成，请重试；若反复超时请检查 DSH 状态';
  readonly 'error.syncTimeout': '同步请求超时（{minutes} 分钟）：请检查网络与仓库可达性后重试';
  readonly 'error.recoveryTimeout': '恢复请求超时（{minutes} 分钟）：过程可能仍在后台进行，请先刷新预览确认；确实未完成再重试';
  readonly 'error.settingsConflict.title': '配置已被并发修改';
  readonly 'error.settingsConflict.action': '目标 DSH 的该配置在导入期间被其他进程修改，为避免覆盖请重新导出或手动核对后再试。';
  readonly 'error.notConfirmed.title': '导入未确认';
  readonly 'error.notConfirmed.action': '请在预览页确认导入内容后重试。';
  readonly 'error.integrity.title': '备份完整性校验失败';
  readonly 'error.integrity.action': '备份文件可能已损坏或被篡改，请重新导出备份后再试。';
  readonly 'error.schema.title': '备份格式版本不受支持';
  readonly 'error.schema.action': '请升级 DSH Config Manager 或使用相同版本的备份文件。';
  readonly 'error.notFound.title': '文件或路径不存在';
  readonly 'error.notFound.action': '请检查文件路径是否正确、文件是否已被移动或删除。';
  readonly 'error.permission.title': '权限不足';
  readonly 'error.permission.action': '请检查目标目录的读写权限后重试。';
  readonly 'error.needsRestart.title': '插件安装需要重启生效';
  readonly 'error.needsRestart.action': '导入已完成，插件将在重启 DSH 后生效；请在 DSH Desktop 中重启服务。';
  readonly 'error.reason': '原因';
  readonly 'error.suggestedAction': '建议操作';
  readonly 'error.item': '相关项';
  readonly 'progress.analyzing': '正在分析配置…';
  readonly 'progress.exportingSettings': '正在导出设置…';
  readonly 'progress.scanningSecrets': '正在扫描密钥…';
  readonly 'progress.exportingPlugins': '正在导出插件…';
  readonly 'progress.creatingArchive': '正在创建归档…';
  readonly 'progress.calculatingChecksums': '正在核对文件完整性…';
  readonly 'progress.exporting': '正在导出配置…';
  readonly 'progress.validating': '正在校验备份…';
  readonly 'progress.checkingCompatibility': '正在检查兼容性…';
  readonly 'progress.creatingSnapshot': '正在创建安全快照…';
  readonly 'progress.restoringSettings': '正在恢复设置…';
  readonly 'progress.restoringPlugins': '正在恢复插件…';
  readonly 'progress.restoringMcp': '正在恢复 MCP…';
  readonly 'progress.validatingConfig': '正在校验配置…';
  readonly 'progress.rollingBack': '正在回滚…';
  readonly 'progress.executing': '正在应用配置（插件安装可能需要较长时间）…';
  readonly 'progress.syncing': '正在同步配置…';
  readonly 'progress.backingUp': '正在备份配置…';
  readonly 'progress.restoring': '正在恢复快照…';
  readonly 'progress.switchingProfile': '正在切换配置档案…';
  readonly 'progress.recovering': '正在恢复/回滚…';
  readonly 'progress.done': '已完成';
  readonly 'progress.failed': '已失败';
  readonly 'snapshots.status': '状态';
  readonly 'snapshots.planTitle': '恢复计划预览';
  readonly 'snapshots.confirmRestore': '确认恢复？会先把当前文件备份到一个安全位置，再删除导入期间新增的插件。';
  readonly 'snapshots.execute': '执行恢复';
  readonly 'snapshots.executing': '正在恢复…';
  readonly 'snapshots.restored': '已恢复';
  readonly 'snapshots.removedPlugins': '已卸载插件';
  readonly 'snapshots.manualHints': '需人工处理';
  readonly 'snapshots.failed': '失败';
  readonly 'snapshots.skipped': '跳过';
  readonly 'snapshots.noActions': '该快照无可恢复动作（或全部跳过）。';
  readonly 'snapshots.reportTitle': '恢复报告';
  readonly 'sync.privateRepoHint': '安全要求：同步仓库必须为私有仓库（public 仓库会公开你的配置内容）。认证 token 仅用于仓库访问，绝不写入同步文件、提交内容或日志。';
  readonly 'sync.kind.create': '新增';
  readonly 'sync.kind.update': '更新';
  readonly 'sync.kind.skip': '跳过';
  readonly 'sync.kind.conflict': '冲突';
  readonly 'sync.kind.install': '安装';
  readonly 'sync.kind.missingSecret': '凭据迁移';
  readonly 'sync.kind.missingDependency': '缺依赖';
  readonly 'sync.kind.pathMapping': '路径映射';
  readonly 'sync.kind.warning': '警告';
  readonly 'sync.kind.error': '错误';
  readonly 'sync.severity.error': '错误';
  readonly 'sync.severity.warning': '警告';
  readonly 'sync.severity.info': '信息';
  readonly 'sync.pushLabel': '推送到远端';
  readonly 'sync.pullLabel': '拉取差异预览';
  readonly 'sync.pushing': '正在推送…';
  readonly 'sync.pulling': '正在拉取…';
  readonly 'sync.statusLoading': '正在读取同步状态…';
  readonly 'sync.statusUnconfigured': '尚未配置同步仓库（请填写仓库地址并推送一次以保存配置）';
  readonly 'sync.credConfigured': '凭据已配置';
  readonly 'sync.credMissing': '未配置凭据（token 将在首次推送/拉取时写入 DSH credentials）';
  readonly 'sync.lastSync': '上次同步：{time}';
  readonly 'sync.neverSynced': '尚未同步过';
  readonly 'sync.neverSyncedShort': '从未同步';
  readonly 'sync.pushFailed': '推送失败';
  readonly 'sync.pushOk': '推送成功（快照 {id}）';
  readonly 'sync.pushSkipped': '内容未变化，已跳过（沿用远端快照 {id}）';
  readonly 'sync.pushAllConflicted': '未推送任何分区：还有分区待冲突裁决（远端与基线都未改动）';
  readonly 'sync.pushAllUnlanded': '未推送任何分区：上一轮这些分区没落地，本机状态不完整（远端与基线都未改动；重新合并至干净落地后恢复推送）';
  readonly 'sync.pushUnlandedDropped': '本轮未推送：未落地分区在远端已有新版本，上传会抹掉远端那份（未改动远端与基线；重新合并至干净落地后再推）';
  readonly 'sync.conflictUnresolved': '冲突项 {id} 必须先选择解决方式（保留当前 / 使用导入）';
  readonly 'sync.pushPreviewHeadline': '将推送 {total} 个分区（{changed} 个有变化）';
  readonly 'sync.pushPreviewEncrypted': '加密快照：载荷将整体加密，各分区相对基线的变化不可比对。';
  readonly 'sync.pushPreviewCredentials': '本次推送包含真实凭据值（已随载荷整体加密；远端只见密文）。';
  readonly 'sync.pushPreviewSizeUnit': '分区 {section} 的预览载荷 {size}，超过单分区可见阈值 {limit}。';
  readonly 'sync.pushPreviewSizeTotal': '本轮预览载荷合计 {total}，超过合计可见阈值 {limit}：非文件类分区的预览未打包，实际推送体积会更大。';
  readonly 'sync.pullFailed': '拉取失败';
  readonly 'sync.pullOk': '远端快照 {id} 差异预览：共 {count} 项变更';
  readonly 'sync.pullEmpty': '远端快照与本地一致（无变更）';
  readonly 'sync.previewHint': '以上为只读差异预览，不会执行导入。当前版本暂不支持一键导入；如需应用远端配置，请使用「导入恢复」向导手动导入导出的备份。';
  readonly 'sync.syncing': '正在同步…';
  readonly 'sync.importDone': '已导入 {n} 个分区';
  readonly 'sync.importPartial': '部分成功：{n} 项未生效（其余已写入，未整体回滚）';
  readonly 'sync.importFailed': '导入失败（已整体回滚）';
  readonly 'sync.autosyncNever': '从未运行';
  readonly 'sync.autosyncLastRun': '上次运行：{time}';
  readonly 'sync.autosyncCheckedUpToDate': '已检查（无变化）· {time}';
  readonly 'sync.autosyncCheckedAt': '最近检查：{time}';
  readonly 'sync.autosyncSuccess': '成功';
  readonly 'sync.autosyncSkipped': '已跳过';
  readonly 'sync.autosyncFailed': '失败';
  readonly 'sync.autosyncPartial': '部分成功';
  readonly 'sync.autosyncFailCount': '连续失败 {n} 次';
  readonly 'sync.duration.min': '{n} 分钟';
  readonly 'sync.duration.hour': '{n} 小时';
  readonly 'sync.duration.day': '{n} 天';
  readonly 'sync.github.starting': '正在发起 GitHub 授权…';
  readonly 'sync.github.waitingNoCode': '请在浏览器中打开授权页面并完成授权…';
  readonly 'sync.github.waiting': '请在浏览器中打开授权页面，输入一次性代码 {code} 完成授权（自动等待确认）。';
  readonly 'sync.github.polling': '正在确认 GitHub 授权状态…';
  readonly 'sync.github.success': 'GitHub 登录成功：token 已安全写入 DSH credentials，可直接推送/拉取。';
  readonly 'sync.github.failed': 'GitHub 登录失败';
  readonly 'sync.github.defaultStatus': '通过 GitHub OAuth 设备码流程登录，token 自动写入 DSH credentials（无需手动输入）。';
  readonly 'sync.github.login': '使用 GitHub 登录';
  readonly 'sync.github.relogin': '重新登录';
  readonly 'sync.github.pollSuccess': 'GitHub 登录成功：token 已安全写入 DSH credentials。';
  readonly 'sync.github.pollDenied': 'GitHub 授权被拒绝（access_denied）。可重新发起登录，或改用下方手动 token 输入。';
  readonly 'sync.github.pollExpired': 'GitHub 授权已过期（expired_token）。请重新发起登录。';
  readonly 'sync.github.pollError': 'GitHub OAuth 错误：{detail}';
  readonly 'sync.github.unknownError': '未知错误';
  readonly 'market.statusUnconfigured': '尚未添加市场（请输入公开 Git 仓库地址）';
  readonly 'market.statusConfigured': '已添加 {count} 个市场';
  readonly 'market.supplyUnofficial': '来自公共网络、非官方审核';
  readonly 'market.supplySource': '来源仓库：{url}';
  readonly 'market.supplyDownloadedAt': '下载时间：{time}';
  readonly 'market.supplyAuthor': '作者：{author}';
  readonly 'market.supplyProvenanceSource': '作者声明来源：{source}';
  readonly 'market.supplyProvenanceNote': '作者自述：{note}';
  readonly 'market.detail.sections': '包含分区：{sections}';
  readonly 'market.detail.sectionsEmpty': '未声明分区';
  readonly 'market.detail.statusValid': '校验通过';
  readonly 'market.detail.statusInvalid': '校验未通过';
  readonly 'myConfigs.autoField': '系统自动';
  readonly 'myConfigs.field.id': '条目 ID';
  readonly 'myConfigs.field.author': '作者';
  readonly 'myConfigs.field.version': '版本';
  readonly 'myConfigs.field.updatedAt': '更新时间';
  readonly 'myConfigs.status.notListed': '未收录';
  readonly 'myConfigs.status.pendingPr': 'PR 待审核';
  readonly 'myConfigs.status.listed': '已收录';
  readonly 'myConfigs.form.errorName': '名称不能为空';
  readonly 'consult.dim.compatibility': '版本/平台兼容性';
  readonly 'consult.dim.integrity': '结构完整性';
  readonly 'consult.dim.sections': '分区完整性';
  readonly 'consult.dim.consistency': '一致性';
  readonly 'consult.dim.sensitive': '敏感暴露';
  readonly 'consult.dim.migratability': '可迁移性';
  readonly 'consult.recommendation.proceed': '建议：可继续';
  readonly 'consult.recommendation.review': '建议：需人工确认';
  readonly 'consult.recommendation.block': '建议：阻止执行';
  readonly 'consult.title': '迁移前咨询';
  readonly 'consult.healthScore': '健康评分 {score}';
  readonly 'consult.dryRun': '只读分析';
  readonly 'consult.blockers': '{count} 项硬阻断（不处理无法安全导入）';
  readonly 'consult.attention': '{count} 项需处理';
  readonly 'consult.reasons': '建议依据';
  readonly 'consult.willApply': '将应用';
  readonly 'consult.sections': '{count} 个分区';
  readonly 'consult.items': '{count} 项';
  readonly 'consult.conflicts': '{count} 个冲突';
  readonly 'consult.risks': '{count} 个风险';
  readonly 'consult.dimensions': '评分维度';
  readonly 'consult.loading': '正在生成咨询报告…';
  readonly 'diskUsage.title': '磁盘占用';
  readonly 'diskUsage.files': '{count} 个文件';
  readonly 'diskUsage.total': '合计 {size} · {files}';
  readonly 'diskUsage.refresh': '重新体检';
  readonly 'diskUsage.loading': '正在统计磁盘占用…';
  readonly 'diskUsage.unreadable': '未统计';
  readonly 'diskUsage.partial': '部分目录读不到：合计不含它们';
  readonly 'diskUsage.expiredHint': '其中 {size} 已到回收条件';
  readonly 'diskUsage.policy.regenerable': '可随时重建';
  readonly 'diskUsage.policy.retained': '{retention} 后自动回收';
  readonly 'diskUsage.policy.protected': '用户数据 / 安全网（不自动清理）';
  readonly 'diskUsage.policy.protectedShort': '不自动清理';
  readonly 'diskUsage.area.exports': '备份文件';
  readonly 'diskUsage.area.exportsDesc': '手动导出与定时备份的 ZIP（host 端副本）';
  readonly 'diskUsage.area.snapshots': '导入前快照';
  readonly 'diskUsage.area.snapshotsDesc': '每次导入前自动创建的安全网';
  readonly 'diskUsage.area.sync': '同步配置与工作副本';
  readonly 'diskUsage.area.syncDesc': '同步通道配置 / 历史 / Git 工作副本';
  readonly 'diskUsage.area.marketCache': '市场缓存';
  readonly 'diskUsage.area.marketCacheDesc': '市场列表与条目缓存（可重新拉取）';
  readonly 'diskUsage.area.marketWork': '市场工作副本';
  readonly 'diskUsage.area.marketWorkDesc': '市场 Git 只读副本（可重新 clone）';
  readonly 'diskUsage.area.tmp': '临时暂存';
  readonly 'diskUsage.area.tmpDesc': '导入 / 导出 / 解密的中间产物';
  readonly 'diskUsage.area.logs': '日志';
  readonly 'diskUsage.area.logsDesc': '排障用运行日志';
  readonly 'diskUsage.area.bootState': '启动状态';
  readonly 'diskUsage.area.bootStateDesc': '崩溃归因与救援模式的状态文件';
  readonly 'diskUsage.area.migrationHistory': '迁移历史';
  readonly 'diskUsage.area.migrationHistoryDesc': '导入 / 恢复的审计记录';
  readonly 'diskUsage.area.transactions': '事务日志';
  readonly 'diskUsage.area.transactionsDesc': '导入执行日志（出事时对着它排查）';
  readonly 'diskUsage.area.locks': '环境锁';
  readonly 'diskUsage.area.locksDesc': '跨进程写保护锁';
  readonly 'diskUsage.area.vault': '敏感文件镜像';
  readonly 'diskUsage.area.vaultDesc': '本机编辑器写入通道的镜像（只在有需要时启用）';
  readonly 'diskUsage.retention.none': '保留策略已关闭（不自动回收）';
  readonly 'diskUsage.retention.days': '{count} 天';
  readonly 'diskUsage.retention.hours': '{count} 小时';
  readonly 'diskUsage.retention.minutes': '{count} 分钟';
  readonly 'diskUsage.backupRetention': '定时备份保留最近 {count} 个；导出文件保留 {days} 天后自动回收。';
  readonly 'diskUsage.clean.title': '释放空间';
  readonly 'diskUsage.clean.hint': '只清理可重建的缓存与暂存；快照与同步数据永不在此处删除。';
  readonly 'diskUsage.clean.now': '立即清理';
  readonly 'diskUsage.clean.cleaning': '正在清理…';
  readonly 'diskUsage.clean.tmpMarket': '清理临时与市场缓存';
  readonly 'diskUsage.clean.tmpMarketDesc': '忽略保留期直接清空：这些内容随时可重建（下载中的导入请稍后再清）。';
  readonly 'diskUsage.clean.expiredExports': '回收过期备份文件';
  readonly 'diskUsage.clean.expiredExportsDesc': '只删已超过保留期的导出 ZIP（定时备份不在此列）。';
  readonly 'diskUsage.clean.done': '已释放 {size}，删除 {count} 项';
  readonly 'diskUsage.clean.nothing': '没有可释放的内容';
  readonly 'diskUsage.clean.nothingAbsent': '没有需要清理的内容（目标目录不存在或已为空）';
  readonly 'diskUsage.clean.failed': '清理完成，但有 {count} 项失败（已跳过）';
  readonly 'diskUsage.clean.confirmTitle': '清理磁盘占用';
  readonly 'diskUsage.clean.confirmMessage': '将删除可重建的缓存与暂存，以及已过期的备份文件；快照与同步数据不受影响。此操作不可撤销，但被删内容都可重新生成。';
  readonly 'diskUsage.clean.confirm': '清理';
  readonly 'diskUsage.loadFailed': '磁盘占用统计失败';
  readonly 'diskUsage.location': '统计位置';
  readonly 'diskUsage.col.area': '内容';
  readonly 'diskUsage.col.size': '占用';
  readonly 'diskUsage.col.files': '文件数';
  readonly 'diskUsage.col.policy': '回收策略';
  readonly 'diskUsage.clean.reclaimableLabel': '可立即释放';
  readonly 'diskUsage.clean.includeExpired': '同时回收过期备份文件';
  readonly 'diskUsage.area.rollbackPoints': '回滚点库';
  readonly 'diskUsage.area.rollbackPointsDesc': '每回合自动留点的快照（工作区 + 会话两态）；只报告，不自动清理';
  readonly 'diskUsage.legacy.title': '遗留数据';
  readonly 'diskUsage.legacy.hint': '插件不再读取 · 不会自动删除 · 不计入上方合计';
  readonly 'diskUsage.legacy.label': '遗留数据';
  readonly 'spaceDelete.title': '占用与删除';
  readonly 'spaceDelete.selectRow': '选择 {name}';
  readonly 'spaceDelete.refresh': '刷新';
  readonly 'spaceDelete.quickSelect': '勾选可重建缓存';
  readonly 'spaceDelete.quickUnselect': '取消勾选可重建缓存';
  readonly 'spaceDelete.loading': '正在读取占用数据…';
  readonly 'spaceDelete.footerSelected': '已选 {count} 项 · 预计释放 {size}';
  readonly 'spaceDelete.dangerHint': '含不可恢复项';
  readonly 'spaceDelete.deleting': '正在删除…';
  readonly 'spaceDelete.preparing': '正在检查…';
  readonly 'spaceDelete.loadFailed': '读取占用数据失败，请稍后重试。';
  readonly 'spaceDelete.empty': '没有可删除的数据。';
  readonly 'spaceDelete.notice.unreadable': '{count} 项未能统计（{names}）：目录读不到，未计入合计，也无法勾选删除。';
  readonly 'spaceDelete.listSeparator': '、';
  readonly 'spaceDelete.valueLoading': '…';
  readonly 'spaceDelete.tag.irreversible': '不可恢复';
  readonly 'spaceDelete.tag.runtime': '运行态';
  readonly 'spaceDelete.tag.rebuild': '可重建';
  readonly 'spaceDelete.tag.legacy': '遗留 · 不计入合计';
  readonly 'spaceDelete.row.legacy': '遗留数据 · checkpoints';
  readonly 'spaceDelete.desc.legacy': '插件不再读取的旧检查点库目录';
  readonly 'spaceDelete.desc.exports': '手动导出与定时备份的 ZIP（含最新一份）';
  readonly 'spaceDelete.desc.vault': '.credentials.yaml 等敏感文件的本机回写镜像';
  readonly 'spaceDelete.desc.rollbackPoints': '每回合自动留点的快照（工作区 + 会话两态）';
  readonly 'spaceDelete.consequence.rollbackPoints': '将清空全部回滚点，之后无法再回退到这些版本。';
  readonly 'spaceDelete.consequence.sync': '将清空同步配置、历史、Git 工作副本以及同步账本与祖先缓存；未推送到远端的本地副本会一起丢失，之后需重新配置同步。';
  readonly 'spaceDelete.consequence.legacy': '将直接删除旧检查点目录 checkpoints，无法恢复（该目录不计入上方合计）。';
  readonly 'spaceDelete.consequence.snapshots': '将删除全部导入前快照；之后导入出问题时无法再回退到导入前。';
  readonly 'spaceDelete.consequence.exports': '将删除全部备份文件（含最新一份与定时备份），无法恢复；之后定时任务会重新生成。';
  readonly 'spaceDelete.consequence.logs': '将删除运行日志；有同步、导入或恢复任务正在运行时不会执行，稍后重试。';
  readonly 'spaceDelete.consequence.ledger': '将删除同步撤销账本与祖先缓存；撤销历史与旧版本恢复将不可用（已包含在同步数据内，不重复计入合计）。';
  readonly 'spaceDelete.consequence.vault': '将删除敏感文件镜像；当前 DSH 凭据不受影响，但跨机恢复时少这份回填副本，需要重填。';
  readonly 'spaceDelete.consequence.bootState': '将删除崩溃归因与救援模式的状态文件；有任务正在运行时不会执行，稍后重试。';
  readonly 'spaceDelete.consequence.migrationHistory': '将删除导入 / 恢复的迁移审计记录；有任务正在运行时不会执行，稍后重试。';
  readonly 'spaceDelete.consequence.tmp': '可随时重新生成，不影响用户数据。';
  readonly 'spaceDelete.consequence.marketCache': '可重新拉取，不影响用户数据。';
  readonly 'spaceDelete.consequence.transactions': '将删除导入执行日志；有任务正在运行时不会执行，稍后重试。';
  readonly 'spaceDelete.consequence.locks': '将删除跨进程写保护锁；有任务正在运行时不会执行，稍后重试。';
  readonly 'spaceDelete.consequence.marketWork': '可重新 clone，不影响用户数据。';
  readonly 'spaceDelete.ledgerTitle': '同步账本与祖先缓存';
  readonly 'spaceDelete.ledgerUnavailable': '读取失败，暂未统计，无法勾选';
  readonly 'spaceDelete.ledgerBlocked': '读不出账本或基线，清理已停用';
  readonly 'spaceDelete.ledgerReading': '正在读取同步账本占用…';
  readonly 'spaceDelete.ledgerMeta': '{ledger} {ledgerMeta}；{base} {baseMeta}（{included}）';
  readonly 'spaceDelete.includedInSync': '已含在同步数据内';
  readonly 'spaceDelete.meta.unreadable': '目录读不到，暂未统计，无法勾选';
  readonly 'spaceDelete.meta.deleted': '已删除';
  readonly 'spaceDelete.meta.deletedRebuild': '已删除（可重新生成）';
  readonly 'spaceDelete.meta.noData': '无可删除数据';
  readonly 'spaceDelete.meta.locksUndeletable': '运行中保护锁，不能删除';
  readonly 'spaceDelete.confirm.normalTitle': '清理可重建缓存？';
  readonly 'spaceDelete.confirm.normalIntro': '以下缓存可随时重新生成，清理后下次需要时会自动重建。';
  readonly 'spaceDelete.confirm.dangerTitle': '确认删除所选数据？';
  readonly 'spaceDelete.confirm.dangerIntro': '将永久删除以下 {count} 项，共约 {size}。请确认每一项的后果：';
  readonly 'spaceDelete.confirm.summary': '共 {count} 项 · 预计释放 {size}';
  readonly 'spaceDelete.confirm.ack': '我已知晓，删除后不可恢复';
  readonly 'spaceDelete.confirm.normalConfirm': '确认清理';
  readonly 'spaceDelete.confirm.dangerConfirm': '永久删除所选';
  readonly 'spaceDelete.done': '已删除 {count} 项，释放 {size}';
  readonly 'spaceDelete.banner.partial': '已删除 {deleted} 项（释放 {size}）；{failed} 项未删除：{reason}。未删除项已保留勾选。';
  readonly 'spaceDelete.banner.allFailed': '未能删除以下 {failed} 项：{reason}。未删除项已保留勾选。';
  readonly 'spaceDelete.rowFailed': '未删除：{reason}';
  readonly 'spaceDelete.reason.operationRunning': '有同步任务正在运行，稍后重试';
  readonly 'spaceDelete.reason.locked': '环境锁正被占用，稍后重试';
  readonly 'spaceDelete.reason.unsafeTarget': '目标路径不安全，未删除';
  readonly 'spaceDelete.reason.writeFailed': '写入失败，请稍后重试';
  readonly 'spaceDelete.reason.generic': '删除失败，请稍后重试';
  readonly 'spaceDelete.reason.unknown': '删除失败（{code}）';
  readonly 'spaceDelete.reason.syncNotDeleted': '同步数据未删除，账本与祖先缓存未动';
  readonly 'spaceDelete.planChanged': '磁盘内容已变化，请重新核对';
  readonly 'spaceDelete.blocked': '当前状态不允许清理，请稍后重试';
  readonly 'spaceDelete.busy': '有写入操作正在运行，请稍后重试';
  readonly 'spaceDelete.requestFailed': '操作失败：{detail}';
  readonly 'spaceDelete.syncFailed': '同步账本清理失败：{detail}';
  readonly 'spaceDelete.nothing': '没有可删除的数据';
  readonly 'library.kind.snapshot': '本机快照';
  readonly 'library.kind.backupFile': '备份文件';
  readonly 'library.kind.remote': '远端快照';
  readonly 'library.kind.market': '市场配置';
  readonly 'library.meta.entries': '{count} 条目';
  readonly 'library.meta.plugins': '{count} 插件';
  readonly 'library.meta.sections': '{count} 分区';
  readonly 'library.meta.sourceAuto': '自动';
  readonly 'library.meta.sourceManual': '手动';
  readonly 'library.meta.channelGit': 'Git';
  readonly 'library.meta.channelWebdav': 'WebDAV';
  readonly 'library.meta.dshVersion': 'DSH {version}';
  readonly 'library.badge.pinned': '置顶';
  readonly 'library.badge.current': '当前基线';
  readonly 'library.badge.encrypted': '加密';
  readonly 'library.badge.unreadable': '读不到';
  readonly 'library.cap.restore': '恢复';
  readonly 'library.cap.import': '导入';
  readonly 'library.cap.unlockImport': '解锁后导入';
  readonly 'library.cap.pull': '拉取';
  readonly 'library.cap.install': '安装';
  readonly 'library.cap.inspect': '查看与对比';
  readonly 'library.cap.download': '下载';
  readonly 'library.cap.consult': '迁移前咨询';
  readonly 'library.cap.pin': '置顶';
  readonly 'library.cap.unpin': '取消置顶';
  readonly 'library.cap.delete': '删除';
  readonly 'library.detail.id': 'ID';
  readonly 'library.detail.created': '创建时间';
  readonly 'library.detail.modified': '修改时间';
  readonly 'library.detail.path': '路径';
  readonly 'library.detail.note': '备注';
  readonly 'library.detail.entries': '条目数';
  readonly 'library.detail.plugins': '快照前插件数';
  readonly 'library.detail.pinned': '置顶';
  readonly 'library.detail.container': '容器形态';
  readonly 'library.detail.sections': '分区数';
  readonly 'library.detail.platform': '平台';
  readonly 'library.detail.dsh': 'DSH 版本';
  readonly 'library.detail.author': '作者';
  readonly 'library.detail.version': '版本';
  readonly 'library.detail.updated': '更新时间';
  readonly 'library.detail.size': '体积';
  readonly 'library.detail.source': '来源';
  readonly 'library.value.yes': '是';
  readonly 'library.value.no': '否';
  readonly 'library.value.encryptedContainer': '加密容器（导入前需解锁）';
  readonly 'library.value.plainZip': '明文 ZIP';
  readonly 'library.summary.count': '共 {count} 个';
  readonly 'library.summary.encrypted': '{count} 个加密';
  readonly 'foreign.source.claude-code': 'Claude Code';
  readonly 'foreign.source.hermes': 'Hermes';
  readonly 'foreign.source.cursor': 'Cursor';
  readonly 'foreign.source.codex': 'Codex CLI';
  readonly 'foreign.source.copilot': 'GitHub Copilot CLI';
  readonly 'foreign.source.antigravity': 'Google Antigravity';
  readonly 'foreign.source.gemini': 'Gemini CLI';
  readonly 'foreign.source.reasonix': 'Reasonix';
  readonly 'foreign.source.opencode': 'OpenCode';
  readonly 'foreign.source.mimocode': 'MimoCode';
  readonly 'foreign.source.zcode': 'ZCode';
  readonly 'foreign.source.grokbuild': 'Grok Build';
  readonly 'foreign.source.openclaw': 'OpenClaw';
  readonly 'foreign.source.pi': 'Pi';
  readonly 'foreign.source.kimi': 'Kimi CLI';
  readonly 'foreign.source.kilocode': 'Kilo Code';
  readonly 'foreign.source.qoder': 'Qoder';
  readonly 'foreign.source.chatgpt': 'ChatGPT';
  readonly 'foreign.source.workbuddy': 'WorkBuddy';
  readonly 'foreign.source.qwen': '千问办公';
  readonly 'foreign.source.continue': 'Continue';
  readonly 'foreign.source.cline': 'Cline';
  readonly 'foreign.source.goose': 'Goose';
  readonly 'foreign.source.dsh4': 'DSH 会话日志（V4 代次）';
  readonly 'foreign.source.zed': 'Zed';
  readonly 'foreign.source.crush': 'Crush';
  readonly 'foreign.source.teleagent': 'TeleAgent';
  readonly 'foreign.source.trae': 'Trae';
  readonly 'foreign.source.vibe': 'Vibe';
  readonly 'foreign.source.dsh': 'DSH 会话日志（V0-V3 代次）';
  readonly 'foreign.source.unknown': '未识别的来源';
  readonly 'foreign.found.yes': '已检测到';
  readonly 'foreign.found.no': '未检测到';
  readonly 'foreign.paths': '命中路径：{paths}';
  readonly 'foreign.pathsNone': '没有命中任何真值表路径';
  readonly 'foreign.credentialRefs': '需补录凭据 {count} 项：{refs}';
  readonly 'foreign.skip.unsupported-hooks': 'settings 的 hooks：DSH 无对等结构，未迁移';
  readonly 'foreign.skip.unsupported-commands': '斜杠命令：与 DSH 提示词不是同一语义，本次未迁移';
  readonly 'foreign.skip.credentials-not-migrated': '凭据字段只记录名字，值不读取也不迁移';
  readonly 'foreign.skip.skill-missing-file': '技能目录缺少 SKILL.md，未迁移';
  readonly 'foreign.skip.skill-invalid-frontmatter': '技能 frontmatter 非法，DSH 会静默丢弃，故未迁移';
  readonly 'foreign.skip.skill-invalid-name': '技能名含非法字符或路径穿越，未迁移';
  readonly 'foreign.skip.mcp-server-empty': 'MCP 条目既无 command 也无 url，未迁移';
  readonly 'foreign.skip.mcp-type-sse-coerced': 'MCP type=sse：按带 url 的 http 处理';
  readonly 'foreign.skip.mcp-credential-redacted': 'MCP 值里发现凭据字段：值已丢弃，只保留字段名与引用名';
  readonly 'foreign.skip.source-unreadable': '外部文件读不到、超限或解析失败';
  readonly 'foreign.skip.source-empty-file': '配置文件存在但为空（0 字节）：如实上报，不产出空分区';
  readonly 'foreign.skip.source-location-overridden': '配置位置被环境变量覆盖，按覆盖后的位置读取';
  readonly 'foreign.skip.session-cwd-derived': '会话记录里没有 cwd：按源侧目录名推导出工作目录，且该目录在本机确实存在（推不出来的一律按「缺少 cwd」跳过）';
  readonly 'foreign.skip.source-needs-explicit-path': '该来源没有自动探测位置：必须显式提供导出文件路径（自动探测永远不会命中）';
  readonly 'foreign.skip.session-format-version-unknown': '本机 DSH 会话格式版本未知：不猜版本，整批会话未迁移';
  readonly 'foreign.skip.session-format-unsupported': '本机 DSH 会话格式版本不受支持，该会话未迁移';
  readonly 'foreign.skip.session-missing-cwd': '会话记录缺少 cwd，无法归位到工作区';
  readonly 'foreign.skip.session-unsafe-id': '会话文件名不能作为安全路径段，未迁移';
  readonly 'foreign.skip.session-empty': '会话没有任何可迁移的事件';
  readonly 'foreign.skip.session-unparsable': '会话存在解析不出来的行，未迁移';
  readonly 'foreign.skip.unsupported-session-record': '该类型的会话记录本版不迁移';
  readonly 'foreign.skip.session-id-conflict': '同 id 会话已存在：不覆盖，跳过并保留本机既有的那条';
  readonly 'foreign.skip.skill-id-conflict': '技能重名：先到先得，其余跳过';
  readonly 'foreign.skip.sessions-not-migrated': '该来源的对话存储形态本版不迁移';
  readonly 'foreign.skip.memory-report-only': '记忆文件只报告、不导入（正文不进备份包）';
  readonly 'foreign.skip.skill-category-flattened': '技能带分类层级：已压平为 DSH 的单层技能目录';
  readonly 'foreign.skip.legacy-rules-file': '旧式规则文件：DSH 无对等结构，只报告';
  readonly 'foreign.skip.instructions-merged': '多份指令源被合并为一个全局指令文件';
  readonly 'foreign.skip.instructions-override-selected': '命中更高优先级的指令文件（override），按它导入';
  readonly 'foreign.importNothing': '没有可导入的内容：该来源在本机没有可转换的配置或会话';
  readonly 'foreign.skip.trae-db-key-invalid': 'Trae 加密会话库的密钥对不上（换版或密钥被覆盖）：页面头校验不通过，本次未读出任何会话';
  readonly 'foreign.skip.trae-db-too-large': 'Trae 加密会话库超出本来源的体积上限：未解密，未读出任何会话（全局 1 GiB 上限未改动）';
  readonly 'foreign.skip.trae-db-decrypt-failed': 'Trae 加密会话库无法解密：文件被截断、不是 SQLCipher 形态或读取失败，本次未读出任何会话';
  readonly 'foreign.skip.trae-db-schema-mismatch': 'Trae 加密会话库解密成功但表结构不符（缺 chat_session / history_v2 或必需列）：不猜字段，本次未读出任何会话';
  readonly 'foreign.skip.unsupported-permissions': '权限规则（allow/ask/deny）未迁移：DSH 没有权限规则文件的对等结构，这些规则不在本包内，导入后不会生效';
  readonly 'foreign.skip.unsupported-settings-keys': 'settings.json 里其余未迁移的顶层键：只记录键名与条数，键值一律不读取，也不会写进本包';
  readonly 'foreign.skip.unsupported-agents': '.claude/agents/*.md 子代理定义未迁移：DSH 的子代理是运行时 provider 注册制，没有文件级对等结构';
  readonly 'foreign.skip.unsupported-rules': '.claude/rules/*.md（带 frontmatter 作用域）未迁移：并入全局指令会丢掉作用域，故只报告不合并';
  readonly 'foreign.skip.unsupported-plugins': 'Claude Code 插件本体未迁移：插件的 hooks / 命令靠 Claude 运行时执行，DSH 无法加载，插件代码一律不复制；插件自带的 skills 与 .mcp.json 里的 MCP 定义另行迁移';
  readonly 'foreign.skip.session-id-mismatch': '会话记录里的 sessionId 与文件名不一致：DSH 按目录名/文件名定位会话，本次以文件名为准，记录里的 id 未采用';
  readonly 'foreign.skip.mcp-server-id-conflict': '同名 MCP server 在多处出现（全局 / 项目级 / 插件）：先到先得，其余同名项只报告未迁移';
  readonly 'foreign.skip.project-scan-truncated': '项目较多：项目级扫描只覆盖了上限内的项目，其余项目本次未读取，其配置不在本包内';
  readonly 'foreign.lossy.file-section-secrets.title': '文件类分区的明文不做剥离';
  readonly 'foreign.lossy.file-section-secrets.detail': '技能 / Agent 预设 / 全局指令 / 插件文件 / 历史会话 / 插件自身配置这六个文件类分区承载的是原始文件内容：命中的明文原样进包（导入侧只报告、不改写；本页的产包路径连扫描都不做）。「默认不含秘密」只对结构化分区成立，对这类分区不成立 —— 需要保密请先清理源文件。';
  readonly 'foreign.lossy.entry-backslash.title': '条目名中段反斜杠：跨平台落点可能不同';
  readonly 'foreign.lossy.entry-backslash.detail': 'ZIP 条目名里出现在中段的反斜杠不会被拒绝：同一个包在 Windows 目标上会被当作路径分隔符（落成多级目录），在 POSIX 目标上只是一个普通字符。本实现刻意不改这一格式行为；界面无法逐条检查条目名，跨平台导入后请核对这类文件是否落在预期位置。';
  readonly 'foreign.lossy.prompt-persona-reshape.title': 'prompts 的 systemPrompt 形状变化';
  readonly 'foreign.lossy.prompt-persona-reshape.detail': '源里的 systemPrompt 是字符串，导入落盘时写成带 persona 字段的对象：persona 文本无损，字段形状改变。兼容性评分不会为这一条给出原因 —— 它不改变内容，只改变形态。';
  readonly 'foreign.prompt.header': '请帮我将以下 {source} 配置/会话转换为 DSH 可导入的格式：';
  readonly 'foreign.prompt.paths': '检测路径：{paths}';
  readonly 'foreign.prompt.skips': '未自动迁移项：';
  readonly 'foreign.prompt.failure': '失败原因：{reason}';
  readonly 'export.category.settings': 'DSH 全局设置（namespace 分区，redacted）';
  readonly 'export.category.providers': 'LLM Provider / Model / 默认模型 / BaseURL';
  readonly 'export.category.plugins': '已安装插件清单与启用状态（不含二进制）';
  readonly 'export.category.pluginFiles': '插件放在 ~/.dsh 根下的配置文件（白名单 + plugin-config/ 目录，整文件复制）';
  readonly 'export.category.self': '配置管理器自身的设置（同步/自动同步/分区选择/UI 偏好/市场；sync-*.json 等，不含凭据值）';
  readonly 'export.category.pluginData': '插件在系统主目录下的数据（由插件 dsh.dataDirs 声明的目录，如 ~/.example；可再生成缓存绝不收录）';
  readonly 'export.category.pluginAssets': '插件的大体积文件（上传的壁纸、本地数据库等；默认不勾选）';
  readonly 'export.category.attachments': '被对话引用过的附件（图片 / 文件对象；只带用到的，孤儿对象不搬）';
  readonly 'export.category.extras': '未被其它分区归属的 home 顶层条目（附加文件；默认不勾选）';
  readonly 'export.category.mcp': 'MCP 服务器组合配置（需重启生效）';
  readonly 'export.category.prompts': 'System Prompt / Plan Mode 提示';
  readonly 'export.category.skills': '用户技能文件（~/.dsh/skills）';
  readonly 'export.category.sharedAgents': '同步系统主目录下的共享 ~/.agents 目录（技能、指令与相关文件）';
  readonly 'export.category.agentPresets': 'Agent 预设（~/.dsh/.agent-presets）';
  readonly 'export.category.agentInstructions': '全局指令文件（~/.dsh/AGENTS.md，注入每个会话）';
  readonly 'export.category.workspaces': '工作区记录（含绝对路径，需路径映射）';
  readonly 'export.category.ui': 'UI 类 settings namespace（localStorage 项仅说明）';
  readonly 'export.category.credentialsStatus': '凭据状态（configured 标记，永不导出值）';
  readonly 'export.category.sessions': '历史会话（默认关闭，含敏感内容）';
  readonly 'export.group.automationNote': 'DSH 当前无 Workflows / Commands 配置文件（运行时注册），无迁移内容';
  readonly 'report.unitSeparator': '，';
  readonly 'foreign.source.unknownWithId': '未识别的来源（{id}）';
  readonly 'import.analysisFailed': '备份分析失败';
  readonly 'import.analysisIncomplete': '尚未完成分析，请先选择备份文件';
  readonly 'import.notConfirmed': '导入未确认：必须确认后才允许修改任何数据';
  readonly 'import.retryNoResult': '没有可重试的导入结果';
  readonly 'import.retryNothing': '没有失败或跳过的项需要重试';
  readonly 'run.exportResultLost': '上次导出任务已结束但结果无法恢复，请重新导出';
  readonly 'run.importResultLost': '上次导入任务已结束或超过保留期，结果无法恢复，请重新导入';
  readonly 'run.restoreResultLost': '上次恢复任务已结束但结果无法恢复，请重新执行';
  readonly 'run.exportUnavailable': '导出失败（结果不可用）';
  readonly 'run.restoreUnavailable': '恢复失败（结果不可用）';
  readonly 'run.progressLost': '任务已结束或超过保留期，进度不可恢复';
  readonly 'run.restoreProgressLost': '恢复任务已结束或超过保留期，进度不可恢复';
  readonly 'coverageAudit.title': '覆盖面体检';
  readonly 'coverageAudit.refresh': '重新体检';
  readonly 'coverageAudit.loading': '正在体检…';
  readonly 'coverageAudit.error.unreadable': '读不到 DSH 主目录，这次体检没有结果';
  readonly 'coverageAudit.covered': '已覆盖';
  readonly 'coverageAudit.skipped': '已跳过';
  readonly 'coverageAudit.unknown': '未知';
  readonly 'coverageAudit.dynamic': '运行时归属';
  readonly 'coverageAudit.entries': '条目';
  readonly 'coverageAudit.bytes': '字节';
  readonly 'coverageAudit.partial': '部分覆盖';
  readonly 'coverageAudit.budget': '受扫描预算限制，这次体检没跑完';
  readonly 'coverageAudit.unscanned': '未扫描的目录：{count} 个';
  readonly 'coverageAudit.partialEntries': '{count} 个条目只做了部分覆盖';
  readonly 'coverageAudit.contentUnverified': '{count} 个条目内容未校验（没有哈希可比）';
  readonly 'coverageAudit.group.buckets': '分类计数';
  readonly 'coverageAudit.group.skips': '跳过原因';
  readonly 'coverageAudit.group.skipsPage': '跳过原因（仅当前页）';
  readonly 'coverageAudit.group.entries': '条目';
  readonly 'coverageAudit.col.path': '路径';
  readonly 'coverageAudit.col.bucket': '分类';
  readonly 'coverageAudit.empty.notRun': '还没有跑过体检';
  readonly 'coverageAudit.empty.noEntries': '这次体检没有任何条目';
  readonly 'coverageAudit.page.range': '第 {from}–{to} 条，共 {total} 条';
  readonly 'coverageAudit.page.empty': '没有条目';
  readonly 'coverageAudit.page.prev': '上一页';
  readonly 'coverageAudit.page.next': '下一页';
  readonly 'coverageAudit.page.scopeNote': '以下条目级统计只覆盖当前页';
  readonly 'coverageAudit.skip.sensitive': '敏感文件（不读内容）';
  readonly 'coverageAudit.skip.tooLarge': '文件过大';
  readonly 'coverageAudit.skip.budget': '超出扫描预算';
  readonly 'coverageAudit.skip.unreadable': '读不到';
  readonly 'coverageAudit.skip.symlink': '符号链接';
  readonly 'coverageAudit.skip.nodeModules': '依赖目录（node_modules）';
  readonly 'coverageAudit.skip.otherProfile': '其他档案的文件';
  readonly 'coverageAudit.skip.cache': '缓存目录';
  readonly 'coverageAudit.skip.log': '日志';
  readonly 'coverageAudit.skip.tmp': '临时目录';
  readonly 'coverageAudit.skip.dotGit': '版本库元数据';
  readonly 'coverageAudit.skip.envOverride': '被环境变量覆盖';
  readonly 'coverageAudit.skip.sameContent': '内容与本机相同';
  readonly 'coverageAudit.skip.unattributed': '未标注跳过原因';
  readonly 'coverageAudit.compare.title': '对比结果';
  readonly 'coverageAudit.compare.added': '新增';
  readonly 'coverageAudit.compare.removed': '移除';
  readonly 'coverageAudit.compare.changed': '变更';
  readonly 'coverageAudit.compare.unchanged': '未变';
  readonly 'coverageAudit.compare.unknowns': '未知（无哈希，无法判定）';
  readonly 'coverageAudit.compare.sizeChanged': '体积变化';
  readonly 'coverageAudit.compare.unverified': '内容未校验';
  readonly 'coverageAudit.compare.empty': '没有差异';
  readonly 'importGaps.limitExceeded': '超出条目上限，已折叠 {count} 项';
  readonly 'importGaps.existingTarget': '目标机已有同名内容';
  readonly 'importGaps.needsInstall': '需要安装插件';
  readonly 'importGaps.partialCoverage': '只做了部分覆盖';
  readonly 'importGaps.choice.copy': '覆盖';
  readonly 'importGaps.choice.skip': '跳过';
  readonly 'importGaps.title': '还有这些没到位';
  readonly 'importGaps.hint': '下面每一行都是本次导入真实留下的缺口；逐条处理完才算迁移完成。';
  readonly 'importGaps.group.needsRestart': '需要重启 DSH 才生效';
  readonly 'importGaps.group.needsManual': '需要你手工处理';
  readonly 'importGaps.group.skipped': '本次没有写入';
  readonly 'importGaps.code.pluginInstall': '插件文件已复制：安装后需重启';
  readonly 'importGaps.code.mcpRestart': 'MCP 配置已写入：重启后生效';
  readonly 'importGaps.code.rawWrite': '启动关键文件按原样写入：重启后生效';
  readonly 'importGaps.code.credentials': '凭据值需要在本机重新填写';
  readonly 'importGaps.code.externalDependency': '依赖外部 CLI / 插件，需要手工安装';
  readonly 'importGaps.code.profileManual': 'profile 内文件需人工处理';
  readonly 'importGaps.code.executableSurface': '含可执行面，启动或安装时会被执行';
  readonly 'importGaps.code.extrasSkipped': '超出收集限额，未纳入备份';
  readonly 'importGaps.code.sensitive': '敏感文件：任何选择都不写入';
  readonly 'importGaps.code.symlink': '链接结构不还原（只记录目标）';
  readonly 'importGaps.code.unreadableSymlinks': '链接清单读不出：链接结构未知';
  readonly 'importGaps.code.unwritable': '结构上不可写（撞键名 / 越界 / 非法名 / 超长）';
  readonly 'importGaps.code.writeDenied': '写入被系统拒绝';
  readonly 'importGaps.code.targetUnreadable': '目标位置存在但读不出来，本次跳过';
  readonly 'importGaps.counted': '（{count} 项）';
};
type UiTextKey = keyof typeof uiZh;
/** UI 翻译函数：key → 当前语言文案（{param} 插值；未知键回退 zh/键名）。 */
type UiT = (key: UiTextKey, params?: Record<string, string | number>) => string;
/**
 * 同步通道清单（**零依赖**：宿主与 client 半都可运行时 import）。
 *
 * 为什么放在这里（而不是 `src/sync/sync-config.ts`）：sync-config.ts import 了
 * node:fs / node:path，client 半**运行时** import 它会把 node 模块带进浏览器产物
 * （DSH loader 报 missed the module table，整个插件不加载）。通道清单是「纯常量」，
 * 与 ENCRYPTED_CONTAINER_CODE 同一处置：常量放这里，读写实现留在 sync-config.ts。
 *
 * 宿主侧 sync-config.ts **re-export** 它，仍是全仓唯一事实源（类型 SyncTransportType 由它派生）。
 *
 * 通道与「云端点具体兼容商」的关系：`s3` 是一条通道（配置里带 `provider` 区分
 * s3 / oss / cos / minio / kodo 五家），`gist` 是一条通道（provider 恒 gist）。
 */
declare const SYNC_CHANNELS: readonly ['git', 'webdav', 's3', 'gist'];
/**
 * S3 兼容系通道清单（**唯一声明处**，t88；先例 = 上面的 SYNC_CHANNELS）。
 *
 * 为什么也放这里：宿主 `sync/sync-config.ts` 与客户端镜像（`ui/sync-settings-view.ts` 的 `S3_PROVIDERS`、
 * `client/sync/sync-view.ts` 的 provider 文案表）必须同值 —— 两侧各写一份字面量时，「宿主加了兼容商而界面少一个选项」
 * 这类静默漂移**不会红**（客户端只能靠 `satisfies` 穷尽检查拦「新增」，拦不住「改名 / 删除 / 顺序」）。
 * 放到零依赖模块后，两侧都 import 它；`sync-config.ts` 只 re-export（宿主沿用既有 import 路径）。
 *
 * 与通道清单的关系：`s3` 是**一条通道**（配置里用 `provider` 区分这五家），`gist` 是另一条通道（provider 恒 gist）。
 */
declare const S3_COMPAT_PROVIDERS: readonly ['s3', 'oss', 'cos', 'minio', 'kodo'];
/** S3 兼容系通道类型 */
type S3CompatProvider = (typeof S3_COMPAT_PROVIDERS)[number];
/** 非 S3 系的云端点通道（GitHub Gist，走 REST） */
declare const GIST_PROVIDER: 'gist';
/** Gist 通道类型 */
type GistProvider = typeof GIST_PROVIDER;
/** 超时文案键（全部已存在于 ui/i18n.ts；本模块只做选键，不新增文案口径）。 */
type TimeoutMessageKey = 'error.requestTimeout' | 'error.fallback' | 'error.exportTimeout' | 'error.syncTimeout' | 'error.recoveryTimeout';
/** 请求选项：超时档位、超时文案键、调用方取消信号。 */
interface RequestOptions {
  /** 覆盖默认超时（缺省 REQUEST_TIMEOUT_MS）。 */
  timeoutMs?: number;
  /** 超时文案键（缺省 `DEFAULT_TIMEOUT_KEY` = error.requestTimeout：语境中立的通用超时）。 */
  timeoutKey?: TimeoutMessageKey;
  /** 调用方取消信号（与内部超时合并；取消时原样抛出 AbortError）。 */
  signal?: AbortSignal;
}
/** 二进制上传选项：在 RequestOptions 基础上增加真实上传进度回调（0..100）。 */
interface UploadOptions extends RequestOptions {
  /** 浏览器 XHR 上报的真实上传百分比（0..100 整数）。 */
  onProgress?: (percent: number) => void;
}
/** 携带路由 JSON error 消息的错误类型（客户端所有请求错误的唯一类型）。 */
declare class ConfigManagerApiError extends Error {
  /**
   * HTTP 状态码（有响应时）。
   *
   * 为什么需要：有些拒绝不是「出错」而是**必须由界面接管的流程状态** —— 典型是
   * T1 的会话格式处置：`/plan` 在 `abort` 处置下返回 **409 + code=sessionFormatUnsupported**，
   * 界面要据此渲染「三选一」的阻断态，而不是弹一条无可操作性的错误横幅。
   */
  readonly status?: number;
  /** 路由 error 体里的机器可读错误码（如 `sessionFormatUnsupported`；缺省 = 路由没给）。 */
  readonly code?: string;
  constructor(message: string, status?: number, code?: string);
}
/** Host 半健康检查响应（plugin 版本 / DSH 版本 / 平台，用于主页横幅与兼容性说明） */
interface ServiceStatus {
  ready: boolean;
  pluginVersion: string;
  dshVersion: string;
  platform: string;
  arch: string;
  /**
   * issue #28 诊断位（best-effort，失败时缺省）：插件清单实际读的是哪个目录 / 哪个 profile /
   * 看到几个插件。用于定位「装了插件但备份没识别到」——用户可据此自查 profile 与 DSH_HOME。
   */
  homeDir?: string;
  profile?: string;
  /** profile 的 package.json 是否可读（false → 清单必然为空） */
  profileManifestReadable?: boolean;
  installedPluginCount?: number;
  installedPluginNames?: string[];
  /** dsh.profile.bundles 声明（非空即替换默认插件栈） */
  bundles?: string[];
  /**
   * 导出页「备份加密密码」是否已保存在本机凭据库（DSH credentials；只回布尔，值永不回传浏览器）。
   * 为 true 时导出页密码框留空 = 宿主沿用已保存密码。
   */
  exportPasswordSaved?: boolean;
  /** 导入页「备份解密密码」是否已保存在本机凭据库（同上）。为 true 时解锁页留空 = 沿用已保存密码。 */
  importPasswordSaved?: boolean;
}
/** export 端点响应（对齐 ExportFlow 的 ExportRunResult 前半部分；runId 为 m1 run 注册表标识） */
interface ExportResponse {
  zipPath: string;
  manifest: Manifest;
  report: ExportReport;
  /** m1：本次导出 run 的 id（可用 /progress 查询状态 / 刷新恢复） */
  runId: string;
}
/** upload 端点响应：Host 把用户上传的 ZIP 存入受控临时目录，返回可被 analyze/plan/execute 引用的路径 */
interface UploadResponse {
  zipPath: string;
  name: string;
  sizeBytes: number;
  /** zip=普通备份；encrypted=整体加密备份容器（需先 decryptArchive 解锁才能按 ZIP 解析） */
  containerType: 'zip' | 'encrypted';
}
/** P1-⑦/P2-⑬：备份内容查看 / 差异对比结果（只读；复用 analyze + plan 链路，零写入） */
interface BackupInspectResult {
  analysis: ImportAnalysis;
  plan: ImportPlan;
}
/** P2-⑫：导出前预览响应（不落盘 ZIP；各分区 counts + 估算大小） */
interface ExportPreviewResponse {
  ok: boolean;
  /**
   * Phase 1：每个分区附带**可单独勾选的最小单元**清单（`items`）。
   * items 为空数组 = 本分区不可细分（UI 只给整体开关）。单元由 adapter.listUnits()
   * 零 I/O 派生，id 命名空间与导入侧 PlanItem.id 一致。
   */
  sections: {
    section: SectionId;
    count: number;
    sizeBytes: number;
    items: ExportUnit[];
    hints?: DataDirHint[];
  }[];
  totalSections: number;
  totalSizeBytes: number;
  /** 读取失败的分区**数量**（既有契约，语义与类型均不变） */
  sectionsFailed: number;
  /**
   * 读取失败的分区 **id 列表**（t7，可选）。
   *
   * 宿主逐个分区调用 adapter.export 失败时一并收集。有了它，客户端不必再靠
   * 「请求了但没回来」推断失败分区，可以直接精确标注。
   *
   * 向后兼容：**可选**字段 —— 旧宿主（或第三方实现）不回该字段时，客户端回退到
   * 推断路径（见 `ui/export-flow.ts` 的 `failedSectionsFromResponse`）；
   * 旧客户端看到未知字段也会忽略，不受影响。
   */
  failedSections?: SectionId[];
  /** P1-1b：宿主在 `stableIdentity` 打开且传入历史选择键时计算的勾选迁移预览。 */
  identityMigration?: IdentityMigrationPreview;
}
/** decrypt-archive 端点响应：解锁整体加密容器后返回明文 ZIP 路径 + 解密覆盖的凭据 ref 名（非值） */
interface DecryptArchiveResponse {
  zipPath: string;
  /** 解密覆盖的凭据 ref 名（非值）；UI 据此从补录阶段剔除已恢复项 */
  refs: string[];
}
/** 导出下载结果（流式落盘或内存 Blob 兜底） */
interface DownloadResult {
  blob?: Blob;
  filename: string;
  streamed: boolean;
  bytes: number;
}
/** 下载选项：saveDialog=true 才弹系统保存对话框（需用户手势）；缺省自动下载到浏览器下载目录 */
interface DownloadOptions {
  saveDialog?: boolean;
}
/**
 * DSH 宿主自带目录选择器的结果。
 *  - `ok`：用户选中（`path` 非空）；
 *  - `canceled`：用户点了取消，调用方静默收手；
 *  - `unavailable`：宿主没有这个能力（非桌面宿主 / 版本较旧 / 调用抛错），调用方回落下一层。
 */
type DshPickResult = {
  ok: true;
  path: string;
} | {
  ok: false;
  reason: 'canceled' | 'unavailable';
};
/**
 * Config Manager 浏览器半的唯一数据入口。
 * 同时实现 `ExportPort`（export-flow 用）与 `ImportPort`（import-wizard 用）。
 */
declare class ConfigManagerApi {
  /**
   * 加密备份密码（仅内存，默认 null = 不加密）。ExportView 在 run 前设置。
   * 三态：null = 不加密（绝不沿用已存密码）；'' = 勾了加密但留空（宿主沿用已保存密码）；
   * 非空 = 本次输入（export 请求体携带给 Host 半做 AES-256-GCM 加密，并自动写进本机凭据槽位）。
   * 绝不写入 manifest / sessionStorage / localStorage。
   */
  exportPassword: string | null;
  /** 客户端展示层翻译器（zh 源 / en 镜像，见 ui/i18n.ts）。 */
  readonly t: UiT;
  /**
   * DSH 自带目录选择器（桌面壳全局 `__DSH_DIRECTORY_PICKER__.pick` 或客户端服务 `ctx.get('uiWorkspace').pickDirectory`），
   * 由 `apply(ctx)` 注入的**惰取** thunk（解析顺序见 `import/dsh-directory-pick.ts`）。
   * 宿主没提供该能力时保持 `undefined`。
   */
  private readonly dshDirectoryPicker;
  constructor(t: UiT, dshDirectoryPicker?: () => Promise<string | null>);
  /** 健康/版本检查（主页横幅：插件版本 / DSH 版本 / 平台） */
  status(): Promise<ServiceStatus>;
  /**
   * 只读清单（不落盘 ZIP）：分区 + 可勾选单元 + 估算大小。
   * `only` 缺省 = 推荐分区；内容选择器按「已勾选分区」与「展开/勾选某分区」分批调用，
   * 避免为了打开选择器就把 sessions 全量读一遍。
   */
  exportPreview(only?: SectionId[], persistedSelections?: readonly string[]): Promise<ExportPreviewResponse>;
  /**
   * ExportPort.export：调用 Host 侧导出编排（core Exporter）。加密密码随请求体传输（仅内存）。
   * 带 15 分钟超时（LONG_REQUEST_TIMEOUT_MS，AbortController 在 common/http.ts）：宿主若卡死，客户端得到明确错误而不是永远停在进度条。
   *
   * 跨重启记忆（exportPassword 的三态约定，由 ExportView 设置）：
   *  - `null`      = 不加密：请求不带 password、不带 encrypt —— 宿主绝不沿用已存密码；
   *  - `''`        = 勾了加密但留空：请求带 `encrypt: true` —— 宿主沿用已保存的导出密码（值不回传）；
   *  - 非空字符串  = 本次输入：随请求体传输，宿主自动写进本机凭据库（下次留空即沿用）。
   */
  export(options: ExportOptions): Promise<ExportResponse>;
  /**
   * 清除已保存的导出备份密码（本机凭据库；幂等）。
   * POST /export 只带 `clearSavedExportPassword: true`：宿主解除记忆后立即返回，不启动导出。
   */
  clearSavedExportPassword(): Promise<{
    ok: boolean;
  }>;
  /**
   * 把导出的 ZIP 下载到本机。
   * - 默认（saveDialog 缺省/false）：读取为 Blob 后用 <a download> 触发浏览器
   *   静默下载到「下载」目录，无需用户额外操作（导出完成即可自动调用）；
   * - saveDialog: true：优先 File System Access API 流式落盘（不占整文件内存），
   *   用户可在系统保存对话框中选择位置；不可用/取消时回退 Blob 下载。
   *
   * 请求本身走 `common/http.ts` 的 `openStream`（唯一封装）：headers 阶段有超时，
   * 正文阶段是**空闲超时**（每读一块数据重置）——宿主卡死时下载明确失败而非永久转圈。
   */
  download(zipPath: string, opts?: DownloadOptions, onProgress?: (received: number, total: number) => void): Promise<DownloadResult>;
  /** 读取流式下载响应并落盘（流式写优先；不可用时 Blob + <a download> 兜底）。 */
  private saveDownloaded;
  /** 上传用户选择的 ZIP 到 Host 受控临时目录，返回可引用的 zipPath（dsh-ssh 同款原始字节上传） */
  upload(file: File, opts?: UploadOptions): Promise<UploadResponse>;
  /**
   * ImportPort.analyzeImport：零写入分析（校验/兼容性/差异/路径/秘密检测）。
   *
   * `opts.decryptPassword`（仅内存）：提供即让宿主解开 secrets.enc，把
   * `analysis.credentials`（仅 ref 名）一并回传（issue #39 Feature 2）——
   * 客户端不必自己解析 .credentials.yaml。不传 = refs 为空数组。
   */
  analyzeImport(zipPath: string, opts?: {
    decryptPassword?: string;
  }): Promise<ImportAnalysisPortResult>;
  /**
   * ImportPort.createImportPlan：用用户决策（冲突/路径映射/策略）生成最终计划（Dry Run 零写入）。
   * `opts.decryptPassword`（仅内存）：加密备份必须与 /analyze、/execute 传同一个密码，
   * 让计划包含「归档里带值的凭据」——否则导入时这些值不会被写回。
   */
  createImportPlan(zipPath: string, decisions: ImportDecisions, opts?: {
    decryptPassword?: string;
    sessionFormatDisposition?: SessionFormatDisposition;
  }): Promise<ImportPlan>;
  /**
   * 列出一层本机目录（只读；路径映射「选本机路径」弹窗的数据源）。
   * `target` 缺省或空串 = 「此电脑」根列表（Windows 盘符 / POSIX `/`）。
   * 失败不抛异常：宿主回 `error: 'not-found'|'denied'|'failed'|'not-absolute'`，弹窗照常可用。
   */
  browsePath(target?: string): Promise<BrowseResult>;
  /**
   * 弹**系统原生**目录选择器（同一端点的 POST 形态）。
   *
   * 用户可能在系统对话框里逛几分钟，所以超时必须远大于常规请求：内核侧 10 分钟兜底，这里再加一道。
   * 回 `reason: 'unsupported' | 'failed'` 时调用方回落到内置目录浏览器，不当错误处理。
   */
  pickNativePath(startPath?: string, title?: string): Promise<NativePickResult>;
  /**
   * 复用 **DSH 宿主自带**的原生目录选择器（就是「选择工作区目录」那个窗口）。
   *
   * 比插件自己起系统对话框更稳：窗口由 DSH 主进程弹，跟着宿主走，不受插件宿主的进程形态限制。
   * 完全不设客户端超时 —— 用户可能在原生窗口里逛几分钟，宿主侧 `host.pickDirectory` 也是 caller-signal-only。
   * 宿主没有该能力或调用抛错一律归成 `unavailable`，由调用方回落插件自己的原生对话框，不当错误处理。
   */
  pickDshPath(): Promise<DshPickResult>;
  /**
   * ImportPort.decryptArchive：解锁整体加密备份容器 → 明文 ZIP 路径 + 解密覆盖的凭据 ref 名。
   * 有输入时带 `savePassword: true`：宿主把值写进本机凭据库（导入页跨重启记忆，留空即沿用）；
   * 留空 = 宿主沿用已保存密码（值只在宿主内，响应只回 ref 名）。
   */
  decryptArchive(zipPath: string, password: string): Promise<DecryptArchiveResponse>;
  /** 清除已保存的导入备份密码（本机凭据库；幂等）。POST /decrypt-archive 只带清除标记，不涉及任何包路径。 */
  clearSavedImportPassword(): Promise<{
    ok: boolean;
  }>;
  /** ImportPort.executeImportPlan：快照→分阶段 apply→validate→commit/rollback */
  executeImportPlan(zipPath: string, plan: ImportPlan, opts: {
    confirm: boolean;
    secretInputs?: Record<string, string>;
    rollbackOnError: boolean;
    decryptPassword?: string;
    sessionFormatDisposition?: SessionFormatDisposition;
  }): Promise<ImportResult & {
    runId: string;
  }>;
  /**
   * m1：查询单个 run 的实时状态（执行中轮询 / 刷新恢复用；404 = 已过保留期或不存在）。
   *
   * 超时用**普通档位**（30s）：`run-store.pollRun` 只在 promise 拒绝时才走 `applyGone`
   * （把 run 判为「已结束/不可恢复」并停止轮询），所以这里必须**有界**但不能过短 ——
   * 宿主事件循环被大操作短暂占住时，误报的代价（丢掉进度跟踪）高于晚 30 秒收敛。
   */
  progress(runId: string): Promise<RunState>;
  /** m1：列出当前活跃（running）的 run（刷新后重新订阅进行中任务的入口；超时同上）。 */
  runs(): Promise<RunState[]>;
  /** 导入中「跳过当前插件」：宿主 abort 当前计划项的中止控制器（kill 子进程 + 清半装状态）。
   * 404 = run 不在执行（已完成/无进行中导入）。 */
  skipExecute(runId: string): Promise<{
    skipped: boolean;
  }>;
  /**
   * 运行中心：列出最近的 run（含刚结束的；终态受宿主保留期约束，**不是**持久审计）。
   * 一次拿全「进行中 + 刚结束」，避免运行中心同时开两条轮询链。
   */
  runsRecent(): Promise<RunState[]>;
  /**
   * 运行中心：请求终止。协作式取消 —— 宿主在**计划项边界**暂停并把 run 置为「待决策」，
   * 由 decideRunCancel 回传处置方式。409 = 该任务类型没有安全点（目前只有导入支持）。
   */
  cancelRun(runId: string): Promise<{
    requested: boolean;
  }>;
  /** 运行中心：把「回滚 / 保留已应用项」的选择回传给停在安全点的引擎。 */
  decideRunCancel(runId: string, decision: 'rollback' | 'keep'): Promise<{
    accepted: boolean;
  }>;
  /** 「查看备份内容」：对 exports 目录内的备份文件做只读分析（reuse /analyze，零写入）。
   *  返回分析 + 与当前配置的差异计划摘要（"装/导这个备份会动你什么"）。 */
  inspectBackup(zipPath: string): Promise<BackupInspectResult>;
}
/** 报告字段（定义只有这一份，引擎的两个返回类型 `extends` 它们）。 */
interface PreservedRemoteSectionsField {
  /**
   * 本轮快照里沿用远端副本的分区：它们不在 `sections`（= 本轮真推）里，基线也没动。
   */
  preservedRemoteSections?: SectionId[];
}
interface DroppedRemoteSectionsField {
  /**
   * 本轮快照主动丢掉的远端分区（唯一成因是 `opts.sections` 显式收窄）。
   */
  droppedRemoteSections?: SectionId[];
}
interface PreservedFlagField {
  /** 该行不是本轮推上去的：快照里放的是远端最新快照的原样副本（`count`/`sizeBytes` 如实为 0） */
  preserved?: boolean;
}
interface SyncPushReport extends PreservedRemoteSectionsField, DroppedRemoteSectionsField {
  ok: boolean;
  snapshotId: string;
  /** 实际进入同步的 portable 分区 */
  sections: SectionId[];
  /** 分区级告警（单项失败不拖垮整体，§34.17 语义） */
  warnings: string[];
  message?: string;
  /** 本次推送被前置检测拒绝（远端已被其它设备推进）。 */
  conflict?: boolean;
  /** 本次推送前收养了本机自己推上去的远端最新快照。 */
  adoptedBase?: string;
  /** 本次推送没有产生新快照的细分原因。 */
  skipped?: 'unchanged' | 'all-conflicted' | 'all-unlanded' | 'unlanded-dropped';
  /** `skipped='unchanged'` 时被收养的远端快照 id。 */
  adoptedSnapshotId?: string;
  /** 结构化错误码（ADV-5）：`state-read-failed` 等。 */
  errorCode?: string;
}
/** P0-②：push 前只读预览 ——「将推送什么」的单分区摘要（不写远端、不落盘）。 */
interface SyncPushPreviewSection extends PreservedFlagField {
  /** 分区 id（将进入快照的 portable 分区） */
  section: SectionId;
  /** 分区内条目计数（adapter.export 的 counts 聚合；无计数时为 0） */
  count: number;
  /** 相对上次基线（sync-state）是否变化 */
  changed: boolean;
  /** 该分区本趟载荷的体积（字节；可选）。 */
  sizeBytes?: number;
}
/** P0-②：push 前预览结果（零写入）。 */
interface SyncPushPreview extends DroppedRemoteSectionsField {
  ok: boolean;
  /** 将推送的分区清单（含计数与变化标记） */
  sections: SyncPushPreviewSection[];
  /** 远端现有快照数（0 = 首次推送将创建首个基线） */
  remoteSnapshotCount: number;
  /** 加密快照：载荷将整体加密（分区计数与基线比较不可得） */
  encrypted: boolean;
  /** 本次推送是否真的会带上凭据载荷 */
  credentialsIncluded: boolean;
  /** issue #146 / #155 / #158 终态标记 */
  skipped?: 'all-conflicted' | 'all-unlanded' | 'unlanded-dropped';
  errorCode?: string;
  message?: string;
}
/**
 * 分区风险等级（驱动同步「自动应用 vs 待审」分流，原 sync/risk.ts 的 RiskTier）。
 * low = 无冲突时自动应用；medium = 待审；high = 永不自动。
 * 这是**产品决策**，因此与其它分区事实一样必须逐分区显式表态（t34 起并入 SectionMeta）。
 */
type SectionRiskTier = 'low' | 'medium' | 'high';
/** 同步通道类型（由 SYNC_CHANNELS 派生；host 侧与 client 半统一引用）。 */
type SyncTransportType$1 = (typeof SYNC_CHANNELS)[number];
/** S3 兼容系通道的回传视图：**只带 secretStored 标记，绝不带密钥值**。 */
interface CloudS3ChannelView {
  provider: S3CompatProvider;
  endpoint: string;
  region: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
  pathStyle: boolean;
  /** 密钥已在 credentials 里（只回布尔） */
  secretStored: boolean;
}
/** Gist 通道的回传视图：**只带 secretStored 标记，绝不带 token 值**。 */
interface CloudGistChannelView {
  provider: GistProvider;
  gistId: string;
  apiBaseUrl: string;
  filePrefix: string;
  secretStored: boolean;
}
/**
 * 远程同步设置区块（dsh-sync-lite-sync）表面文案：zh 为源语言，en 镜像每个键。
 * 独立命名空间、独立文件：不触碰共享的 locales.ts（并行会话已改），零冲突。
 * 键集合经 `SyncKey` 类型在 client/index.ts 注册处做编译期校验。
 */
declare const zh$1: {
  readonly 'section.label': '远程同步';
  readonly 'section.description': '通过 Git 私有仓库在设备间同步可移植配置（密钥默认不同步；勾选「导出密钥」并加密后可随加密快照迁移）';
  readonly privateRepoHint: '安全要求：同步仓库必须为私有仓库（public 仓库会公开你的配置内容）。认证 token 仅用于仓库访问，绝不写入同步文件、提交内容或日志。';
  readonly 'config.title': '仓库配置';
  readonly 'config.repoUrl': '仓库地址';
  readonly 'config.repoUrlHint': 'Git 私有仓库地址（https / ssh / 本地路径）。认证 token 请使用下方凭据字段，不要拼入地址。';
  readonly 'config.gitSubdir': '仓库内子目录';
  readonly 'config.gitSubdirHint': '留空 = 直接用仓库根目录（旧行为）。填了就把同步内容放进该子目录（如「DSH备份」或「tools/dsh」）：多个工具共用一个私有仓库时各自独立。切换子目录不会搬动已有快照 —— 换前缀前先重建工作副本。';
  readonly 'config.gitSubdirPlaceholder': 'DSH备份（可选）';
  readonly 'config.token': '认证 token';
  readonly 'config.tokenHint': '将安全写入 DSH credentials（引用名 {ref}），不会写入同步文件或日志。留空表示沿用已保存的凭据。';
  readonly 'config.tokenSaved': '凭据已配置';
  readonly 'config.tokenMissing': '未配置令牌：可拉取公开仓库，无法推送';
  readonly 'config.tokenPlaceholder': 'ghp_…（可选）';
  readonly 'config.savedTick': '已保存';
  readonly 'channel.title': '同步通道';
  readonly 'channel.git': 'Git 私有仓库';
  readonly 'channel.webdav': 'WebDAV 服务器';
  readonly 'channel.s3': '对象存储（S3 兼容）';
  readonly 'channel.gist': 'GitHub Gist';
  readonly 'channel.open': '配置';
  readonly 'channel.actions': '通道操作';
  readonly 'channel.retryUnlanded': '重试未落地的 {n} 个';
  readonly 'channel.expand': '展开通道详情';
  readonly 'channel.collapse': '收起通道详情';
  readonly 'channel.clear': '断开配置';
  readonly 'channel.clearConfirmTitle': '断开同步通道配置？';
  readonly 'channel.clearConfirmMessage': '将删除「{channel}」的本机配置、已保存的凭据与自动同步开关。远端快照与本机备份不受影响；断开后可重新配置。';
  readonly 'channel.clearConfirm': '断开配置';
  readonly 'channel.clearBusy': '还有保存请求没完成，稍后再点一次断开（最多等 5 秒）';
  readonly 'channel.clearGitSignOut': 'Git 通道的访问令牌会被一并删除：GitHub 登录状态随之失效，需要重新登录（不会自动恢复）。';
  readonly 'channel.configured': '已配置';
  readonly 'channel.notConfigured': '未配置';
  readonly 'channel.currentUrl': '当前地址';
  readonly 'channel.autosyncOn': '自动同步已启用';
  readonly 'channel.autosyncFailed': '自动同步失败';
  readonly 'channel.autosyncPartial': '自动同步部分成功';
  readonly 'channel.autosyncSkipped': '自动同步已跳过';
  readonly 'channel.pendingMerge': '待裁决 {n} 个分区';
  readonly 'channel.resolveConflict': '裁决冲突';
  readonly 'channel.openAutosync': '检查自动同步';
  readonly 'addChannel.title': '添加通道';
  readonly 'addChannel.git': '把配置推进你自己的 Git 仓库（GitHub 仓库可在弹窗里直接登录）';
  readonly 'addChannel.webdav': '同步到 WebDAV 空间：坚果云、Nextcloud、ownCloud、Seafile、群晖、Box';
  readonly 'addChannel.s3': '同步到对象存储桶：AWS S3、阿里云 OSS、腾讯云 COS、MinIO、七牛 Kodo';
  readonly 'addChannel.gist': '用单个 GitHub Gist 存快照，不必新建仓库';
  readonly 'workdir.title': '工作副本';
  readonly 'workdir.hint': '同步使用的 Git 工作副本。每次同步都会让它的 origin 跟随当前仓库地址；改地址后若仍失败，可在这里重指向或重新克隆。';
  readonly 'workdir.path': '路径';
  readonly 'workdir.origin': 'origin';
  readonly 'workdir.match': '已跟随仓库地址';
  readonly 'workdir.mismatch': '仍指向旧地址';
  readonly 'workdir.missing': '尚未创建（首次同步时克隆）';
  readonly 'workdir.unknown': '读不出工作副本状态';
  readonly 'workdir.reason': '读不出的原因';
  readonly 'workdir.diag.pendingReason': '自检结果还没回来（首次加载中，或请求超时前）';
  readonly 'workdir.unreadableHint': '工作副本自检没跑完：常见原因是另一项同步/推送正占着工作副本，或 git 命令报错。稍后点「重试探测」；一直读不出时，先结束正在进行的同步，再看 DSH 日志里的 git 报错。';
  readonly 'workdir.retryProbe': '重试探测';
  readonly 'workdir.diag.pathUnavailableReason': '自检回了数据，但没给出工作副本路径';
  readonly 'workdir.diag.originUnavailableReason': '自检回了数据，但 origin 读不出（常见于空仓库，或 .git/config 里没有 remote）';
  readonly 'workdir.relink': '重指向仓库地址';
  readonly 'workdir.adopt': '采纳远端历史';
  readonly 'workdir.adoptHint': '把远端的提交历史合并进本机工作副本（用于「换了仓库或远端历史被重写」后无法合并的情况）。不会改写本地提交，合并后可 git revert 撤销；一旦冲突会自动撤销这次合并，工作副本回到操作前。';
  readonly 'workdir.reclone': '重新克隆工作副本';
  readonly 'workdir.recloneConfirmTitle': '重新克隆工作副本？';
  readonly 'workdir.recloneConfirmMessage': '将删除本机工作副本目录并从远端重新克隆。本机配置与远端快照都不受影响，但工作副本里尚未推送的本地提交会被丢弃 —— 需要时请先在同步页执行一次推送。';
  readonly 'workdir.recloneConfirm': '重新克隆';
  readonly 'workdir.remoteSnapshots': '远端快照数';
  readonly 'workdir.backlogAhead': '有本地提交还没上传到远端';
  readonly 'workdir.backlogNeverSynced': '本地领先，但远端从未收到过快照 —— 这条通道可能一直没在真正备份';
  readonly 'toast.workdirRelinked': '工作副本已重指向当前仓库地址';
  readonly 'toast.workdirAdopted': '已采纳远端历史（本地提交未改写，已生成一次合并提交）';
  readonly 'toast.workdirRecloned': '工作副本已重新克隆';
  readonly 'toast.workdirResetFailed': '重建工作副本失败';
  readonly 'syncStatus.lastSync': '上次同步';
  readonly 'syncStatus.sections': '可同步分区';
  readonly 'webdav.title': 'WebDAV 配置';
  readonly 'webdav.url': '服务器地址';
  readonly 'webdav.urlHint': 'WebDAV 服务器根地址（https://…）。同步快照与索引存放于该地址的 dsh-sync-lite/ 子目录下。请勿在地址中包含用户名/密码。';
  readonly 'webdav.username': '用户名';
  readonly 'webdav.password': '密码';
  readonly 'webdav.passwordHint': '将安全写入 DSH credentials（引用名 {ref}），不会写入同步文件或日志。留空表示沿用已保存的凭据。';
  readonly 'webdav.passwordSaved': '凭据已配置';
  readonly 'webdav.passwordPlaceholder': '密码（可选）';
  readonly 'webdav.preset.custom': 'Custom URL';
  readonly 'webdav.preset.jianguoyun': '坚果云 (Jianguoyun)';
  readonly 'webdav.preset.nextcloud': 'Nextcloud';
  readonly 'webdav.preset.owncloud': 'ownCloud';
  readonly 'webdav.preset.seafile': 'Seafile';
  readonly 'webdav.preset.synology': 'Synology NAS (WebDAV)';
  readonly 'webdav.preset.box': 'Box';
  readonly 'github.title': 'GitHub 登录';
  readonly 'github.description': '通过 GitHub OAuth 设备码流程授权：无需手动输入 token，在浏览器中确认授权后，token 自动写入 DSH credentials。授权范围是「整个账号」：GitHub OAuth App 无法收窄到单个仓库，组织仓库还需组织管理员批准。只想授权一个仓库 → 改用上方 token 字段填细粒度 PAT（Repository access 选 Only select repositories，Permissions → Contents 设为 Read and write；创建页 github.com/settings/personal-access-tokens/new）。';
  readonly 'github.cancel': '取消';
  readonly 'github.tokenInvalid': 'GitHub 登录已失效，请重新登录。';
  readonly 'github.userCode': '一次性授权代码';
  readonly 'github.openAuth': '打开 GitHub 授权页面';
  readonly 'repoPicker.label': '从我的仓库中选择';
  readonly 'repoPicker.hint': '列出你 GitHub 账号下已有的私有仓库（按最近更新排序），选中即填入下方仓库地址；也可以直接在下方手填地址（ssh / 本地路径 / 不在列表里的仓库）。列表需要先登录 GitHub；新建的仓库一律为私有 —— 公开仓库会公开你的配置内容。';
  readonly 'repoPicker.placeholder': '手动填写地址（或从上方选择）';
  readonly 'repoPicker.refresh': '刷新列表';
  readonly 'repoPicker.refreshed': '已刷新：{count} 个私有仓库';
  readonly 'repoPicker.forkBadge': 'Fork';
  readonly 'repoPicker.empty': '没有可用的私有仓库';
  readonly 'repoPicker.loadFailed': '仓库列表加载失败，可重试或直接手填地址。';
  readonly 'repoPicker.updatedAt': '更新于 {time}';
  readonly 'repoPicker.create': '＋ 新建私有仓库';
  readonly 'repoPicker.createTitle': '新建私有仓库';
  readonly 'repoPicker.name': '仓库名';
  readonly 'repoPicker.namePlaceholder': '如 dsh-configs';
  readonly 'repoPicker.description': '描述';
  readonly 'repoPicker.descriptionPlaceholder': '可选，如「我的配置仓库（dsh-sync-lite 自动发布）」';
  readonly 'repoPicker.createSubmit': '创建并选用';
  readonly 'repoPicker.createCancel': '取消';
  readonly 'repoPicker.created': '已创建私有仓库 {name}，地址已填入。';
  readonly 'repoPicker.createFailed': '新建仓库失败';
  readonly 'repoPicker.nameRequired': '请填写仓库名。';
  readonly 'repoPicker.nameInvalid': '仓库名只能包含字母、数字、点、下划线、连字符（最长 100 字符，不能以点开头）。';
  readonly 'push.title': '推送结果';
  readonly 'sections.title': '同步分区';
  readonly 'warnings.title': '分区告警';
  readonly 'syncflow.title': '从远端合并到本机';
  readonly 'syncflow.button': '从远端合并到本机';
  readonly 'syncflow.upToDate': '已是最新，无需同步';
  readonly 'syncflow.pendingCount': '{n} 个待推';
  readonly 'syncflow.overviewUnreadable': '差异读不出';
  readonly 'syncflow.alertResolve': '去处理';
  readonly 'syncflow.alertShowLog': '看详情';
  readonly 'syncflow.syncing': '正在同步…';
  readonly 'syncflow.pushing': '正在推送…';
  readonly 'syncflow.committingRemote': '正在提交并推送到远端…';
  readonly 'syncflow.verifyingLocal': '正在校对并更新本地状态…';
  readonly 'syncflow.retrying': '正在重试未落地分区…';
  readonly 'syncflow.checkingRemote': '正在检查远端变更…';
  readonly 'syncflow.conflictLocal': '本地';
  readonly 'syncflow.conflictRemote': '远端';
  readonly 'syncflow.conflictAncestor': '共同祖先';
  readonly 'syncflow.conflictDiff': '差异';
  readonly 'syncflow.conflictUnreadable': '对比内容不可用 · 仅显示摘要';
  readonly 'syncflow.conflictObjectLevel': '对象级逐字段对比';
  readonly 'syncflow.conflictNoSource': '暂无数据源 · 差异引擎还没把三侧内容落到对象级，这一块读不出';
  readonly 'syncflow.applyNoTimeline': '正在写入 · 本版不显示逐条进度（宿主一次请求跑完才返回，没有中间进度）';
  readonly 'syncflow.pushPreviewTotal': '本轮约 {n} 项';
  readonly 'syncflow.pushPreviewLatestRemote': '远端最新快照：{time}';
  readonly 'workdir.noCommitList': '未推提交清单：本版不显示';
  readonly 'workdir.noCommitListWhy': '要看清单需要在 /sync/status 里跑一次 git log，而它是轮询端点 —— 按仓库规矩只读端点不在 GET 里起子进程。要做需单开 detail 端点 + 短 TTL 缓存。';
  readonly 'workdir.healedAt': '刚刚重建成功 · {time}';
  readonly 'syncflow.syncFailed': '同步失败';
  readonly 'syncflow.snapshotOption': '（{date} · {count} 分区）';
  readonly 'syncflow.selectSnapshot': '选择历史快照';
  readonly 'syncflow.refreshSnapshots': '刷新快照列表';
  readonly 'syncflow.latestSnapshot': '最新快照';
  readonly 'syncflow.noSnapshots': '远端暂无快照';
  readonly 'syncflow.snapshotDevice': '由 {device} 推送';
  readonly 'syncflow.stage.decide': '逐项确认';
  readonly 'syncflow.stage.confirm': '确认';
  readonly 'syncflow.stage.execute': '执行';
  readonly 'syncflow.stage.result': '完成';
  readonly 'syncflow.stepper.label': '第 {current}/{total} 步：{label}';
  readonly 'syncflow.group.danger': '需逐项确认（会进运行中的 DSH）';
  readonly 'syncflow.group.unknown': '其它分区';
  readonly 'syncflow.groupPending': '{count} 项未采纳';
  readonly 'syncflow.group.keepLocalAll': '全部保留本机';
  readonly 'syncflow.group.useRemoteAll': '全部用远端';
  readonly 'syncflow.rollbackOnError': '任一项失败时整体回滚';
  readonly 'syncflow.rollbackOnErrorHint': '关掉后，已成功写入的分区会保留，失败项见结果里的明细';
  readonly 'syncflow.confirmImport': '确认导入';
  readonly 'syncflow.cancel': '取消';
  readonly 'syncflow.cancelling': '正在取消…';
  readonly 'syncflow.adoptRemote': '采用远端';
  readonly 'syncflow.adoptHint': '勾选 = 导入该项；取消 = 跳过';
  readonly 'syncflow.needsReviewBadge': '需人工决策';
  readonly 'syncflow.empty': '远端快照与本地一致（无变更）';
  readonly 'syncflow.listScope': '列表逐项确认 {review} 项 · 其余 {auto} 项自动采用';
  readonly 'syncflow.keepLocalAll': '全部保留当前配置';
  readonly 'syncflow.useRemoteAll': '全部使用备份配置';
  readonly 'syncflow.bulkHint': '批量作用于上面 {n} 项';
  readonly 'syncflow.bulkErrorNote': '错误项需逐项处理';
  readonly 'syncflow.importDone': '已导入 {n} 个分区';
  readonly 'syncflow.importFailed': '导入失败（已整体回滚）';
  readonly 'syncflow.importedSections': '已写入';
  readonly 'syncflow.importWarnings': '导入告警';
  readonly 'syncflow.rollback': '回滚到应用前';
  readonly 'syncflow.rollbackDone': '已回滚到应用前';
  readonly 'syncflow.rollbackPartialToast': '回滚未完成：{n} 项没能恢复';
  readonly 'syncflow.rollbackIncomplete': '回滚未完成：{n} 项无法自动恢复（配置可能停留在中间状态）';
  readonly 'syncflow.rollbackFailedItems': '未回滚项（需人工处理）';
  readonly 'syncflow.importRollbackIncomplete': '导入失败，且整体回滚未完成：有改动没能恢复（见下方告警）';
  readonly 'syncflow.needsRestart': '部分改动需要重启 DSH 后生效';
  readonly 'syncflow.pushPreviewTitle': '确认推送';
  readonly 'syncflow.pushPreviewSections': '将推送的分区';
  readonly 'syncflow.pushChanged': '有改动';
  readonly 'syncflow.pushUnchanged': '无改动';
  readonly 'syncflow.pushConfirm': '确认推送';
  readonly 'syncflow.pushForce': '内容未变化也新建快照（强制推送）';
  readonly 'syncflow.pushFirstBaseline': '远端暂无快照：本次将创建首个同步基线';
  readonly 'syncflow.pushRemoteCountUnknown': '远端快照数未知';
  readonly 'syncflow.remoteEmptyGuide': '远端还没有任何快照：这是首次同步，先点「推送到远端」把本机配置推上去（推送会创建第一个快照），之后才能拉取。';
  readonly 'mode.title': '同步分区';
  readonly 'mode.selectedCount': '已勾选 {n} / {total}';
  readonly 'mode.deletePlugins': '跟随远端删除插件';
  readonly 'mode.deletePluginsHint': '远端快照里已经没有、本机也没改过的插件会被卸载（判断依据是共同祖先里还有它 —— 那只可能是别处删掉了）。卸载只发生在插件分区真正被应用的那一轮；失败逐项提示、其余同步照常完成。desktop 保留档案与宿主自己不会被删。';
  readonly 'mode.installPlugins': '恢复时安装/升级插件';
  readonly 'mode.installPluginsHint': '开着 = 应用远端配置时按导入计划尽力安装缺失插件、升级版本不符的插件（失败逐项提示，其余同步照常完成）。关掉后只写配置、不装插件：插件分区照常恢复，但插件环境需要你之后自己装。';
  readonly 'mode.atLeastOne': '请至少勾选一个同步分区';
  readonly 'mode.sectionPortable': '可移植 · 默认同步';
  readonly 'mode.sectionRecommended': '推荐';
  readonly 'mode.sectionDeviceSpecific': '仅本机';
  readonly 'mode.sectionPlatformSpecific': '跨平台注意';
  readonly 'mode.sectionManualOnly': '仅手动同步';
  readonly 'mode.manualOnlyAutosyncWarn': '「{sections}」仅在手动推送/拉取时生效，后台自动同步不会自动携带。';
  readonly 'mode.mcpHint': 'MCP 服务器按 patch 行写回（导入时落回原层）。按包安装的 stdio 服务器（npx / uvx / pipx）配置本身可跨机；若 command / args / cwd 里是绝对路径，或目标机没装对应运行时，导入分析会给出提示 —— 配置会照常写入，但服务器在目标机可能起不来。';
  readonly 'mode.sessionsLimit': '同步最近多少个会话';
  readonly 'mode.sessionsLimitHint': '历史会话内容敏感，默认只带最近的 5 个（0 = 只勾选不带会话）；单位是一个会话目录，同一会话的全部日志一起走。';
  readonly 'mode.sessionsPick': '选择具体对话';
  readonly 'mode.sessionsPickCount': '已点名 {n} 个对话';
  readonly 'mode.sessionsPickTitle': '选择要同步的历史对话';
  readonly 'mode.sessionsPickHint': '点名后只同步勾中的对话（优先于上面的数量上限）；一个都不勾 = 回到「最近 N 个」模式。';
  readonly 'mode.sessionsPickReset': '改为「最近 N 个」';
  readonly 'mode.gistSessionsWarn': '当前通道是 GitHub Gist，且勾选了「历史会话」：gist 会一次取回全部文件内容、单文件超限即截断、文件数还有上限，大分区同步可能失败或内容被截断。建议改用 Git / WebDAV / 对象存储通道同步历史会话，或取消勾选该分区。';
  readonly 'mode.persistHint': '分区选择已保存到本机：自动同步和手动推送都会使用此配置（重启后仍生效）。';
  readonly 'mode.choose': '选择';
  readonly 'mode.pickerTitle': '选择同步分区';
  readonly 'mode.pickerHint': '改动即时生效并保存（关闭弹窗即完成）。';
  readonly 'mode.pickerBack': '返回分区列表';
  readonly 'mode.pickerDone': '完成';
  readonly 'mode.settingsTitle': '同步设置';
  readonly 'mode.settingsOpen': '设置';
  readonly 'mode.pluginData': '插件数据';
  readonly 'mode.pluginDataTitle': '插件数据';
  readonly 'mode.pluginDataOn': '跟随「插件」分区';
  readonly 'mode.pluginDataOff': '未选';
  readonly 'mode.pluginDataOpen': '查看明细';
  readonly 'mode.pluginDataScope': '同步范围';
  readonly 'mode.pluginDataNoSource': '本版不支持按目录勾选：插件数据只能随「插件」整个分区一起同步';
  readonly 'mode.pluginDataReason': '按目录挑要扩选择契约（新增 includeItems 维度），而它会牵动「分区级未裁决冲突」的粒度 —— 那是同步引擎的核心语义，本版不做。这一页因此不画勾选框。';
  readonly 'mode.tabContent': '同步内容';
  readonly 'mode.tabAutosync': '自动同步';
  readonly 'mode.tabSecurity': '加密与密码';
  readonly 'mode.encryptOn': '加密已开';
  readonly 'mode.encryptOff': '未加密';
  readonly 'mode.security': '加密与密钥导出';
  readonly 'mode.encrypt': '加密备份';
  readonly 'mode.encryptHint': '用密码加密同步快照（AES-256-GCM）。密码存在本机 DSH 凭据库（~/.dsh/.credentials.yaml）长期复用：不写进同步文件、日志或备份（除非同时勾选「导出密钥」）。自动同步没有密码，遇到加密快照会跳过并在同步历史提示。';
  readonly 'mode.password': '加密密码';
  readonly 'mode.passwordConfirm': '确认密码';
  readonly 'mode.passwordMismatch': '两次输入的密码不一致';
  readonly 'mode.passwordRequired': '加密必须设置密码';
  readonly 'mode.passwordPlaceholder': '已保存（留空即沿用）';
  readonly 'mode.passwordClearNotice': '取消勾选会删除已保存的密码';
  readonly 'mode.encryptAutosyncNotice': '开启加密后自动同步将停用（远端有加密快照时持续跳过），请改为手动推送/拉取。';
  readonly 'mode.includeSecrets': '导出密钥';
  readonly 'mode.includeSecretsHint': '把真实凭据值（~/.dsh/.credentials.yaml）写入加密快照，可在另一台机器上随同步一并写回本机凭据；勾选时自动选中加密，密钥绝不进入未加密快照。';
  readonly 'mode.decryptPassword': '解密密码（加密快照拉取/同步用，可选）';
  readonly 'mode.decryptPasswordHint': '输入后保存在本机凭据库，下次拉取自动使用；只有拉取的快照确实加密时才会用到 —— 未加密的备份不会使用密码。';
  readonly 'mode.decryptPasswordSaved': '已保存到本机';
  readonly 'mode.decryptPasswordPlaceholder': '已保存（留空即沿用）';
  readonly 'mode.clearSavedPassword': '删除已保存密码';
  readonly 'autosync.title': '自动同步';
  readonly 'autosync.description': '开启后，DSH 在后台保持配置一致：本地配置有改动时自动上传，检测到远端有新快照时才自动拉取合并；定时器仅作兜底轮询，无变化不重复动作。仅在无冲突且无需人工干预时才自动写入本地。';
  readonly 'autosync.retentionNotice': '远端快照与定时备份共用同一份保留策略（会裁剪旧快照），在首页「定时备份」里设置。';
  readonly 'autosync.enable': '启用';
  readonly 'autosync.interval': '兜底轮询间隔';
  readonly 'autosync.intervalHint': '兜底检查节奏：间隔到点 / DSH 启动时检查远端是否有新快照，有才拉取合并。启用「本地改动即时同步」后，保存配置会立刻触发一轮，不必等这里。';
  readonly 'autosync.realtime': '本地改动即时同步';
  readonly 'autosync.realtimeHint': '监听本机可同步的配置（settings.yaml、cordis.patch.yml、skills、profiles 下的插件清单等），保存后立即上传；关闭则只在兜底间隔到点时检查。';
  readonly 'autosync.autoApplyTier': '自动应用范围';
  readonly 'autosync.autoApplyTierHint': '决定远端改动能自动写回本机的范围：「仅低风险分区」= settings / ui / providers / prompts / skills 等；「含 plugins 与 mcp」= 连中风险分区也自动落盘（缺省）。凭据、插件数据类分区永不自动写入。';
  readonly 'autosync.tierLow': '仅低风险分区';
  readonly 'autosync.tierMedium': '含 plugins 与 mcp（推荐）';
  readonly 'autosync.conflictPolicy': '双侧都改时';
  readonly 'autosync.conflictPolicyHint': '本机与远端都改了同一分区时：「保留本机并推上去」= 本机版本成为新的远端最新（被覆盖的远端快照仍在历史里，可回滚）；「保留冲突待我确认」= 上下行都停下，等你在同步页裁决。';
  readonly 'autosync.conflictLocal': '保留本机并推上去';
  readonly 'autosync.conflictAsk': '保留冲突待我确认';
  readonly 'autosync.interval5m': '5 分钟';
  readonly 'autosync.interval15m': '15 分钟';
  readonly 'autosync.interval30m': '30 分钟';
  readonly 'autosync.interval60m': '60 分钟';
  readonly 'autosync.interval6h': '6 小时';
  readonly 'autosync.interval12h': '12 小时';
  readonly 'autosync.interval24h': '24 小时';
  readonly 'autosync.statusNever': '从未运行';
  readonly 'autosync.paused': '已暂停';
  readonly 'autosync.nextRun': '下次约 {time} 后';
  readonly 'autosync.due': '已到同步时间，即将执行';
  readonly 'autosync.success': '成功';
  readonly 'autosync.skipped': '已跳过';
  readonly 'autosync.failed': '失败';
  readonly 'autosync.partial': '部分成功';
  readonly 'autosync.skipReasonLabel': '跳过原因';
  readonly 'autosync.skipReasonConflictCount': '{reason}（远端另有 {n} 个分区待确认，可在同步页手动处理）';
  readonly 'autosync.pendingMerge': '待裁决 {n} 个分区（自 {time}）';
  readonly 'autosync.lastMessage': '本轮消息';
  readonly 'autosync.autoApplyScope': '自动应用分区';
  readonly 'autosync.autoApplyScopeHint': '白名单一旦设置即权威：只自动应用这里勾中、且已在「同步内容」里放行的分区。一个都不勾 = 远端改动一律停下等你手动合并；凭据、插件数据、sessions 等分区永远不会出现在这里。';
  readonly 'autosync.autoApplySummary': '{n} / {total} 个分区';
  readonly 'autosync.autoApplyPickerTitle': '自动应用分区';
  readonly 'autosync.autoApplySelectAll': '全选';
  readonly 'autosync.autoApplySelectNone': '全不选';
  readonly 'autosync.autoApplyDone': '完成';
  readonly 'autosync.autoApplyCancel': '取消';
  readonly 'autosync.autoApplyRiskLow': '低风险';
  readonly 'autosync.autoApplyRiskMedium': '中风险';
  readonly 'autosync.autoApplyDisabledHint': '先在「同步内容」勾选该分区';
  readonly 'autosync.autoApplyStaleNote': '已选，但当前不会生效（未在「同步内容」中启用）';
  readonly 'autosync.autoApplyEmpty': '没有可自动应用的分区：先在「同步内容」里勾选分区。';
  readonly 'autosync.autoApplyHiddenPicked': '白名单里还有 {n} 个分区当前不会自动应用（宿主未提供风险等级、该分区不允许自动，或它已不在本机分区清单）：{sections}';
  readonly 'autosync.autoApplyNoRiskTier': '当前宿主未提供分区风险等级，无法逐分区选择；升级宿主后可用。';
  readonly 'autosync.rollbackOnError': '失败时整体回滚';
  readonly 'autosync.rollbackOnErrorHint': '开启：本轮任何写入失败都整体回滚，一个分区都不落地。关闭：失败分区整块记为未落地（不推进基线、绝不上行），其余分区正常落地并上行，下次同步再试失败分区。仅对自动同步生效；手动「一键同步」始终整体回滚。';
  readonly 'channel.unlanded': '本机有 {n} 个分区未落地 · {action}';
  readonly 'channel.unlandedOpen': '查看';
  readonly 'channel.unlandedClose': '收起';
  readonly 'channel.unlandedDetail': '未落地分区：{sections}。这些分区的写入未能全部确认（已写入的部分留在本机，但本机不会上推这个分区）；下次同步会重试。';
  readonly 'channel.unlandedRetry': '立即同步一次';
  readonly 'channel.baselineStale': '基线过期：本轮不会执行跟随远端删除（{n} 个分区连续未落地）';
  readonly 'channel.baselineStaleDetail': '连续未落地：{sections}。基线停在这些分区上次真的落地的位置，远端这期间的删除在本机没有证据，所以这一轮一个插件都不会删。';
  readonly 'channel.baselineStaleItem': '{section} {rounds} 轮';
  readonly 'sync.pluginKept.title': '保留的插件（{n}）';
  readonly 'sync.pluginKept.copy': '复制这一节';
  readonly 'sync.pluginKept.stillInRemote': '另有 {n} 个插件远端仍装着，本轮本来就没有删除动作';
  readonly 'sync.pluginKept.versionArrow': '{from} → {to}';
  readonly 'sync.pluginKept.reason.versionChanged': '本机版本改过，不替你删，请人工确认';
  readonly 'sync.pluginKept.reason.self': '备份插件自身，不参与删除';
  readonly 'sync.pluginKept.reason.bundlesOnly': '外壳层条目，由 DSH 自身安装位置解析，不按依赖删除';
  readonly 'sync.pluginKept.reason.switchOff': '「跟随远端删除插件」未开启：已保留（开启后会删除）';
  readonly 'sync.pluginKept.reason.notInstalled': '本机没有装它，无需卸载';
  readonly 'channel.unlandedReason': '本轮原因：{reason}';
  readonly 'toast.autosyncRunFailed': '自动同步失败';
  readonly 'toast.autosyncRunUnavailable': '自动同步不可用：宿主未装配调度器（重启 DSH 或升级后再试）';
  readonly 'history.title': '同步历史';
  readonly 'history.refresh': '刷新';
  readonly 'history.empty': '尚无同步历史';
  readonly 'history.emptyHint': '完成首次推送 / 从远端合并 / 自动同步后，这里会显示记录。';
  readonly 'history.colTime': '时间';
  readonly 'history.colDetail': '详情';
  readonly 'history.kindAutosync': '自动同步';
  readonly 'history.sectionCount': '分区';
  readonly 'history.detail': '明细';
  readonly 'history.autosyncPull': '下载';
  readonly 'history.autosyncPush': '上传';
  readonly 'history.autosyncBoth': '双向';
  readonly 'history.autosyncReasonConflict': '冲突';
  readonly 'history.autosyncReasonBaselineAdopted': '基线已自动收养（上次推送在记录基线前被打断）';
  readonly 'history.autosyncReasonNoRemote': '无远端快照';
  readonly 'history.autosyncReasonNotConfigured': '未配置仓库';
  readonly 'history.autosyncReasonNetwork': '网络问题';
  readonly 'history.autosyncReasonEncrypted': '远端快照已加密，自动同步跳过（请手动同步）';
  readonly 'history.autosyncReasonMutationLocked': '环境锁被另一个任务占用（稍后重试即可）';
  readonly 'history.autosyncReasonLockStale': '存在残留环境锁（上次任务异常退出留下，重试与重启都不会自愈）——请到「事故恢复」回收';
  readonly 'history.autosyncReasonLockUnavailable': '环境锁不可用（锁目录读写失败，或权限不足 / 状态未知）：先检查环境锁目录的权限与占用；这一档不会自己好，干等没用';
  readonly 'history.autosyncReasonSafeMode': '处于 SAFE MODE（外部操作失败后自动阻断写入）——请到「事故恢复」处理后重试';
  readonly 'history.autosyncReasonUnknown': '未知';
  readonly 'history.autosyncReasonConflictKeptLocal': '已按策略保留本机并覆盖远端';
  readonly 'history.autosyncReasonUpToDate': '无变化（本地与远端一致）';
  readonly 'history.autosyncReasonWarning': '部分内容未落地（详情见本轮告警）';
  readonly 'history.autosyncReasonUnchanged': '远端无新快照，无需合并';
  readonly 'history.autosyncReasonAllConflicted': '有分区仍在等冲突裁决，本轮未上传（裁决后会照常推送）';
  readonly 'history.autosyncReasonAllUnlanded': '上一轮这些分区没落地，本机状态不完整，本轮未上传（重新合并至干净落地后恢复推送）';
  readonly 'history.autosyncReasonUnlanded': '本轮有分区没落地：已扣下未上传，下次同步重试这些分区';
  readonly 'history.autosyncReasonUnlandedDropped': '本轮未推送：未落地分区在远端已有新版本，上传会抹掉远端那份（未改动远端与基线；重新合并至干净落地后再推）';
  readonly 'history.autosyncReasonDisabled': '自动同步未开启';
  readonly 'history.autosyncReasonRunning': '上一轮还在跑，稍后重试';
  readonly 'sync.lock.retryHint': '锁被另一项写入占着：等它结束后重试，这一档通常马上就能过（不需要改设置）';
  readonly 'sync.lock.blockedHint': '写入被环境锁挡住：先检查环境锁目录的权限与占用（残留锁到「事故恢复」回收），不要干等重试';
  readonly 'sync.error.authHint': '凭据无效或已过期：重新保存同步令牌 / 密码后再试';
  readonly 'sync.error.notFoundHint': '目标不存在：核对仓库地址、分支与子目录前缀';
  readonly 'sync.error.conflictHint': '远端已被别的设备推进：先合并或裁决冲突，再重新推送';
  readonly 'sync.error.clientHint': '请求被拒绝：检查本机同步设置（分区选择 / 加密密码）后重新发起';
  readonly 'sync.error.serverHint': '宿主内部错误：先重试一次；反复出现时把错误码与详情交给维护者';
  readonly 'sync.error.timeoutHint': '操作超时：确认网络与远端可达后重试；仓库大就先缩小分区范围';
  readonly 'sync.error.networkHint': '连不上远端：检查网络 / 代理 / DNS，恢复后重试';
  readonly 'sync.error.unknownHint': '未识别的错误：先重试一次；仍失败时把错误码与详情交给维护者';
  readonly 'sync.busy.holding': '工作副本正在同步（占用者 {profile}）';
  readonly 'sync.busy.waiting': '工作副本被占用：已排队 {seconds}s（占用者 {profile}）';
  readonly 'sync.busy.unknown': '工作副本正在同步中';
  readonly 'sync.busy.hint': '另一实例或上一轮同步还没结束；结束后会自己恢复，不用改设置';
  readonly 'sync.busy.buttonWaiting': '同步中…（等占用结束）';
  readonly 'sync.scope.current': '当前同步作用域：{profile}';
  readonly 'sync.scope.unknown': '当前同步作用域未知（宿主未返回）';
  readonly 'sync.scope.fallbackHint': '本次同步使用默认档案 web（宿主没拿到档案名）；若你的实例用的是别的档案，请用 --profile 启动后再同步';
  readonly 'history.autosyncConflicted': '跳过冲突分区：{sections}';
  readonly 'history.autosyncApplied': '应用分区：{sections}';
  readonly 'history.autosyncError': '错误：{error}';
  readonly 'history.autosyncForced': '已强制降级为待确认';
  readonly 'history.autosyncHeldSections': '保留待裁决分区：{sections}';
  readonly 'history.autosyncWarnings': '本轮告警';
  readonly 'history.autosyncConfigIssue': '配置问题：{issue}';
  readonly 'history.channelGit': 'GitHub';
  readonly 'history.channelWebdav': 'WebDAV';
  readonly 'history.channelS3': 'S3';
  readonly 'history.channelGist': 'Gist';
  readonly 'history.stats.total': '共 {count} 条';
  readonly 'history.stats.autosync': '自动同步 {count}';
  readonly 'history.stats.failed': '失败 {count}';
  readonly 'history.stats.skipped': '跳过 {count}';
  readonly 'history.stats.summary': '同步历史统计';
  readonly 'toast.autosyncLoadFailed': '读取自动同步状态失败';
  readonly 'toast.configSaveFailed': '保存通道配置失败';
  readonly 'toast.channelCleared': '{channel} 配置已断开';
  readonly 'toast.githubCodeCopied': '已复制一次性授权代码 {code}';
  readonly 'toast.githubCodeCopyFailed': '自动复制失败，请手动复制上面的一次性授权代码';
  readonly 'toast.channelClearFailed': '断开通道配置失败';
  readonly 'toast.selectionSaveFailed': '同步设置保存失败';
  readonly 'toast.pushPreviewFailed': '推送预览失败';
  readonly 'toast.pushFailed': '推送失败';
  readonly 'toast.pushDone': '推送完成';
  readonly 'toast.pushSkipped': '内容未变化，已跳过';
  readonly 'toast.pushAllConflicted': '未推送任何分区：还有分区待冲突裁决';
  readonly 'toast.pushAllUnlanded': '未推送任何分区：上一轮这些分区没落地';
  readonly 'toast.pushUnlandedDropped': '未推送：未落地分区在远端已有新版本，上传会抹掉远端那份';
  readonly 'toast.syncStartFailed': '从远端合并失败';
  readonly 'toast.syncV2Succeeded': 'v2 同步完成（{succeeded} 个分区）';
  readonly 'toast.syncV2Partial': 'v2 部分落地：{succeeded} 成功 / {failed} 失败 / {retried} 待重试';
  readonly 'toast.syncV2Failed': 'v2 同步失败：{succeeded} 成功 / {failed} 失败 / {retried} 待重试';
  readonly 'toast.syncV2Conflict': 'v2 同步遇到对象冲突：该分区未记为已同步，已写入的对象不会回滚；请在下方「未裁决冲突」中处理';
  readonly 'toast.syncV2Rejected': 'v2 整轮被拒绝（安全门）：未写入任何内容';
  readonly 'toast.syncV2Busy': '已有一轮 v2 同步正在跑，本轮没有启动';
  readonly 'toast.syncV2Cancelled': '已取消本轮同步：剩余分区没有再跑，已写入的 {succeeded} 个分区不会回滚';
  readonly 'toast.syncCancelFailed': '取消没送达';
  readonly 'toast.syncV2NotWired': 'v2 未接线：宿主没有运行入口，未执行任何同步';
  readonly 'toast.syncV2Unavailable': 'v2 未执行：{reason}';
  readonly 'toast.syncV2Idle': 'v2 没有可执行的任务（该分区可能已在排队或运行中）';
  readonly 'toast.autosyncUpdateFailed': '自动同步设置更新失败';
  readonly 'toast.autosyncUpdated': '自动同步设置已更新';
  readonly 'toast.snapshotsLoadFailed': '读取远端快照失败';
  readonly 'toast.snapshotsRefreshed': '远端快照列表已刷新';
  readonly 'toast.snapshotsUnreadable': '远端有 {n} 个快照读不出来（列表不完整），详见下方说明';
  readonly 'snapshots.unreadableHint': '远端存在 {n} 个无法解析的快照，它们不会出现在列表里：{files}';
  readonly 'load.failed': '加载同步状态失败';
  readonly 'common.close': '关闭';
  readonly 'common.labelSeparator': '：';
  readonly 'common.startedInBackground': '已在后台开始执行，可在「运行中」查看进度';
  readonly 'common.parens': '（{text}）';
  readonly 'common.listSeparator': '、';
  readonly 'common.retry': '重试';
  readonly 'common.loading': '加载中…';
  readonly 'common.infoHint': '查看说明';
  readonly 'common.cancel': '取消';
  readonly 'common.back': '上一步';
  readonly 'common.next': '下一步';
  readonly 'syncflow.importPartialToast': '部分成功：{n} 项未生效，请查看结果明细';
  readonly 'syncflow.importPartial': '部分成功：{n} 项未生效（其余已写入，未整体回滚）';
  readonly 'syncflow.ineffectiveItems': '未生效项';
  readonly 'syncflow.importFailedItems': '失败项';
  readonly 'syncflow.importKeptLanded': '已保留 {ok} 个已写入分区：{n} 项未落地（见下方失败项与未生效项）';
  readonly 'syncflow.applySkipped': '{n} 项未写入';
  readonly 'syncflow.applySkippedPlugins': '{n} 项未写入（其中 {m} 个插件未安装）';
  readonly 'syncflow.compat.excellent': '兼容性：优秀';
  readonly 'syncflow.compat.good': '兼容性：良好（备份来自更旧的 DSH）';
  readonly 'syncflow.compat.partial': '兼容性：部分兼容（跨平台 / 分区缺失 / 版本超前，需人工确认）';
  readonly 'syncflow.compat.unsupported': '兼容性：不受支持（格式版本超出范围）';
  readonly 'cloud.s3Title': '对象存储（S3 兼容）';
  readonly 'cloud.gistTitle': 'GitHub Gist';
  readonly 'cloud.provider': '兼容商';
  readonly 'cloud.provider.s3': 'AWS S3';
  readonly 'cloud.provider.oss': '阿里云 OSS';
  readonly 'cloud.provider.cos': '腾讯云 COS';
  readonly 'cloud.provider.minio': 'MinIO';
  readonly 'cloud.provider.kodo': '七牛 Kodo';
  readonly 'cloud.endpoint': '端点 Endpoint';
  readonly 'cloud.endpointHint': '不含桶名与凭据，例如 https://s3.us-east-1.amazonaws.com。';
  readonly 'cloud.region': '区域 Region';
  readonly 'cloud.regionHint': 'V4 签名作用域，例如 us-east-1 / cn-hangzhou。';
  readonly 'cloud.bucket': '存储桶 Bucket';
  readonly 'cloud.bucketHint': '3-63 位小写字母、数字、点或连字符，首尾须为字母或数字。';
  readonly 'cloud.prefix': '对象键前缀（可选）';
  readonly 'cloud.prefixHint': '留空 = 根前缀；首尾斜杠会被忽略。';
  readonly 'cloud.accessKeyId': 'AccessKey ID';
  readonly 'cloud.accessKeyIdHint': '标识符（非密钥，会写入配置文件）；Secret 请填在下方密钥框。';
  readonly 'cloud.pathStyle': '使用 path-style 寻址';
  readonly 'cloud.pathStyleHint': 'MinIO 等自建服务通常需要；不勾选则跟随兼容商缺省。';
  readonly 'cloud.secret': 'Secret AccessKey';
  readonly 'cloud.secretHint': '值只写入 DSH 凭据槽位（{ref}）：不进配置文件、不进日志、不回传浏览器；留空表示沿用已保存的密钥。';
  readonly 'cloud.secretSaved': '密钥已保存';
  readonly 'cloud.secretPlaceholder': '••••••••';
  readonly 'cloud.gistId': 'Gist ID';
  readonly 'cloud.gistIdHint': 'gist 地址末段的十六进制 id（如 https://gist.github.com/<用户>/<id>）。';
  readonly 'cloud.gistLargeSectionHint': 'gist 通道不做内容外置：一次请求就把全部文件内容取回、单文件超限会被截断，且文件数有上限 —— 历史会话这类大分区不适合走 gist，请改用 Git / WebDAV / 对象存储通道。';
  readonly 'cloud.apiBaseUrl': 'API 根地址（可选）';
  readonly 'cloud.apiBaseUrlHint': '留空 = https://api.github.com；GitHub Enterprise 可改为自建地址。';
  readonly 'cloud.filePrefix': '文件名前缀（可选）';
  readonly 'cloud.filePrefixHint': 'gist 内的文件名前缀，留空 = dsh-sync。';
  readonly 'cloud.token': 'Gist token';
  readonly 'cloud.tokenHint': '值只写入 DSH 凭据槽位（{ref}）：不进配置文件、不进日志、不回传浏览器；留空表示沿用已保存的 token。';
  readonly 'cloud.tokenSaved': 'token 已保存';
  readonly 'cloud.tokenPlaceholder': 'ghp_… 或 gho_…';
  readonly 'cloud.invalidTitle': '还有必填项或格式问题没解决：';
  readonly 'cloud.providerUnknown': '兼容商不在支持列表内';
  readonly 'cloud.endpointRequired': '请填写端点地址';
  readonly 'cloud.endpointInvalid': '端点地址必须是 http(s) 且不含空白 / 查询串 / 锚点';
  readonly 'cloud.endpointUserinfo': '端点地址不得包含用户名或密码';
  readonly 'cloud.regionRequired': '请填写区域（region）';
  readonly 'cloud.bucketRequired': '请填写存储桶名';
  readonly 'cloud.bucketInvalid': '桶名不合规：3-63 位小写字母、数字、点或连字符，首尾为字母或数字，且不得含 “..”';
  readonly 'cloud.prefixInvalid': '对象键前缀不得含反斜杠、“//” 或 “..”';
  readonly 'cloud.accessKeyIdRequired': '请填写 AccessKey ID';
  readonly 'cloud.gistIdRequired': '请填写 Gist ID';
  readonly 'cloud.gistIdInvalid': 'Gist ID 必须是 5-64 位十六进制串';
  readonly 'cloud.apiBaseUrlInvalid': 'API 根地址必须是 http(s) 且不含用户名/密码';
  readonly 'cloud.secretWriterRequired': '宿主未提供凭据写入通道，无法保存密钥';
  readonly 'cloud.credentialsWriteFailed': '密钥写入 DSH 凭据失败（配置未保存）';
  readonly 'merge.title': '远程合并';
  readonly 'merge.subtitle': '读取远端快照做三方合并（本地 / 远端 / 共同基准），列出需要你裁决的分区；预览阶段零写入。';
  readonly 'merge.loading': '正在读取远端快照并合并…';
  readonly 'merge.reload': '重新预览';
  readonly 'merge.empty': '没有需要合并的内容';
  readonly 'merge.noAncestor': '没有共同基准快照：合并退化为两方比较，两侧不一致的分区一律按冲突处理，需要你逐个裁决。';
  readonly 'merge.summary.auto': '可自动应用';
  readonly 'merge.summary.review': '待裁决';
  readonly 'merge.summary.conflicts': '冲突';
  readonly 'merge.summary.skipped': '无变化';
  readonly 'merge.section.title': '分区裁决';
  readonly 'merge.scopeNotice': '冲突按分区整体裁决（本版不做逐条裁决）。';
  readonly 'merge.decision.useRemote': '采用远端';
  readonly 'merge.decision.keepLocal': '保留本地';
  readonly 'merge.decision.merge': '自动合并';
  readonly 'merge.decision.skip': '无变化';
  readonly 'merge.decision.conflict': '需裁决';
  readonly 'merge.kind.key': '键';
  readonly 'merge.kind.file': '文件';
  readonly 'merge.reason.bothModified': '两侧都改动了同一位置';
  readonly 'merge.reason.modifyDelete': '一侧改动、另一侧删除';
  readonly 'merge.reason.deleteModify': '一侧删除、另一侧改动';
  readonly 'merge.reason.noAncestor': '没有共同基准，无法判断谁改动了';
  readonly 'merge.reason.binary': '二进制内容无法安全合并';
  readonly 'merge.reason.format': '内容格式不支持自动合并';
  readonly 'merge.reason.array': '数组无法按位置合并';
  readonly 'merge.reason.section': '整个分区冲突';
  readonly 'merge.conflictCount': '{n} 处冲突';
  readonly 'merge.autoMergedCount': '已自动并入 {n} 处改动';
  readonly 'merge.companion.write': '随所选会话一起写入';
  readonly 'merge.companion.writeSelected': '随所选会话写入 {n} 个';
  readonly 'merge.companion.writeUnion': '并集带入对端 {m} 个（不被本机会话引用）';
  readonly 'merge.companion.writeDropped': '本机剔除 {d} 个';
  readonly 'merge.companion.writeSize': '体积 {size}';
  readonly 'merge.companion.idle': '本轮无需写入';
  readonly 'merge.companion.absent': '本轮未参与';
  readonly 'merge.companion.pending': '附件待裁决';
  readonly 'merge.col.local': '本地';
  readonly 'merge.col.remote': '远端';
  readonly 'merge.col.ancestor': '基准';
  readonly 'merge.preview.empty': '（空）';
  readonly 'merge.action.useLocal': '采用本地';
  readonly 'merge.action.useRemote': '采用远端';
  readonly 'merge.action.useMerged': '采用自动合并';
  readonly 'merge.action.current': '当前裁决';
  readonly 'merge.bulk.keepLocal': '全部采用本地';
  readonly 'merge.bulk.useRemote': '全部采用远端';
  readonly 'merge.bulk.useMerged': '全部采用自动合并';
  readonly 'merge.bulk.leavePending': '冲突留到下次';
  readonly 'merge.bulk.hint': '「全部采用自动合并」只对真有自动合并结果的分区生效；「冲突留到下次」把需要你裁决的分区全部移出本次操作（不写入、不推进基线），下次同步它们还会出现。';
  readonly 'merge.bulk.title': '批量';
  readonly 'merge.apply': '执行合并';
  readonly 'merge.apply.summary': '已裁决 {decided} / 待裁决 {needs} 个分区';
  readonly 'merge.apply.willApply': '本次会应用 {n} 个分区';
  readonly 'merge.result.title': '合并结果';
  readonly 'merge.result.applied': '已应用分区';
  readonly 'merge.result.skipped': '已跳过';
  readonly 'merge.result.warnings': '警告';
  readonly 'merge.result.restoreId': '回滚点';
  readonly 'merge.result.rolledBack': '已整体回滚';
  readonly 'merge.result.rollbackIncomplete': '整体回滚不完整：有项未恢复（见警告）';
  readonly 'merge.result.pending': '仍有 {n} 个分区待裁决（跳过 ≠ 已解决，下次同步仍会出现）';
  readonly 'merge.result.rollback': '一键回滚';
  readonly 'merge.result.rolledBackTo': '已回滚到 {id}';
  readonly 'merge.result.failed': '{n} 项失败';
  readonly 'merge.result.ineffective': '{n} 项未生效';
  readonly 'merge.error.previewFailed': '合并预览失败';
  readonly 'merge.toast.applyFailed': '执行合并失败';
  readonly 'merge.toast.applied': '合并已执行';
  readonly 'merge.toast.rollbackFailed': '回滚失败';
  readonly 'merge.toast.previewFailed': '读取远程合并预览失败';
  readonly 'probe.run': '测试连接';
  readonly 'probe.hint': '只读自检：凭据 / 端点 / 目标容器 / 目录可达。WebDAV 通道可能幂等创建上级目录（那正是它要修的故障）；不会推送或改动任何快照。';
  readonly 'probe.createdCollections': '已在远端自动创建目录：{list}';
  readonly 'probe.snapshotCount': '远端现有快照：{count} 份';
  readonly 'probe.unsupported': '该通道不提供连通性自检';
  readonly 'mode.tabAutosyncSecurity': '设置';
  readonly 'mode.pluginsGroup': '插件同步策略';
  readonly 'mode.decryptGroup': '解密密码';
  readonly 'mode.decryptPasswordShort': '解密密码';
  readonly 'mode.securityHint': '这一段管两件事：加密备份把同步快照上密码，导出密钥把本机真实凭据一起放进加密快照。两者都需要加密开启；密码与凭据都存本机凭据库，不进同步文件、日志或备份。';
  readonly 'mode.passwordHint': '两个框填一致才会保存；失焦即落库，之后留空表示沿用已保存的密码。取消勾选「加密备份」会删掉已存密码。';
  readonly 'mode.pluginsGroupHint': '这一段的设置只作用于「插件」分区：远端已删、本机没改过的插件会被卸载，失败逐项提示、其余同步照常完成。';
  readonly 'syncflow.pushPreserved': '沿用远端';
  readonly 'syncflow.pushDroppedRemote': '这些分区这次不会出现在远端最新快照里：{sections}。历史快照仍然保留它们；要把它们继续带在新快照里，请重新勾选后再推送。';
  readonly 'syncflow.listSeparator': '、';
  readonly 'syncflow.previewDiff': '先看差异';
  readonly 'syncflow.diffTitle': '差异预览';
  readonly 'syncflow.diffReadOnly': '只读，不改任何东西';
  readonly 'syncflow.diffTotal': '{n} 个对象';
  readonly 'syncflow.diffFilterLabel': '按类别筛选';
  readonly 'syncflow.diffClass.all': '全部';
  readonly 'syncflow.diffClass.localOnly': '仅本地';
  readonly 'syncflow.diffClass.remoteOnly': '仅远端';
  readonly 'syncflow.diffClass.both': '双方都有';
  readonly 'syncflow.diffClass.new': '新增';
  readonly 'syncflow.diffClass.conflict': '冲突';
  readonly 'syncflow.diffClass.unknown': '无法判定';
  readonly 'syncflow.diffUnknownHint': '{n} 个对象无法判定：引擎读不出这一项，它既不算「一样」也不算「改了」。请先查清读不出的原因，不要按「没有差异」处理。';
  readonly 'syncflow.diffNoEntry': '本地与远端没有差异';
  readonly 'syncflow.diffFilterEmpty': '这一类没有条目';
  readonly 'syncflow.diffLoading': '正在读取差异';
  readonly 'syncflow.diffRetry': '重新读取';
  readonly 'syncflow.diffStageRequest': '请求阶段失败：没拿到应答（网络、超时，或应答不是 JSON）。';
  readonly 'syncflow.diffStageShape': '应答阶段失败：宿主回的不是差异数据（HTTP {status}）。这通常是宿主版本或代理的问题，不是「没有差异」。';
  readonly 'syncflow.diffStageData': '数据面阶段失败：宿主读不出差异，原因见下。';
  readonly 'syncflow.restoreEntry': '从某一版恢复对象';
  readonly 'syncflow.restoreTitle': '从某一版恢复对象';
  readonly 'syncflow.restoreNoSnapshot': '这个通道还没有可用的历史快照。';
  readonly 'syncflow.restoreDeviceUnknown': '设备未知';
  readonly 'syncflow.restorePick': '选这一版';
  readonly 'syncflow.restoreLoading': '正在读取快照里的对象';
  readonly 'syncflow.restoreObjectsUnreadable': '读不出快照 {id} 的对象清单：';
  readonly 'syncflow.restoreObjectCount': '{n} 个可恢复对象';
  readonly 'syncflow.restoreSelectAll': '全选';
  readonly 'syncflow.restoreSelectNone': '清空';
  readonly 'syncflow.restoreNoObject': '这份快照里没有可按对象恢复的条目。';
  readonly 'syncflow.restoreSizeUnknown': '字节数读不出';
  readonly 'syncflow.restorePartialCoverage': '这份清单不是全部内容：{sections} 个分区没有对象形态（整份存），另有 {skipped} 个条目恢复不了（脱敏 / 排除 / 路径不安全）。它们不在下面的列表里 —— 别把「没列出来」读成「不需要恢复」。';
  readonly 'syncflow.restoreConfirmWarn': '即将把 {n} 个对象写回本机。这是写操作，不是预览。';
  readonly 'syncflow.restoreConfirmTitle': '这次会做什么';
  readonly 'syncflow.restoreBytesTotal': '合计 {size} 字节';
  readonly 'syncflow.restoreBytesAtLeast': '至少 {size} 字节（有对象的字节数读不出）';
  readonly 'syncflow.restorePerObjectWrite': '逐个对象写入，每个只改它自己；写入前各留一份安全副本。';
  readonly 'syncflow.restoreNoRollbackOnFail': '某一项失败不影响其余项；已经成功的不会跟着回滚。';
  readonly 'syncflow.restoreRun': '恢复 {n} 个对象';
  readonly 'syncflow.restoreDoneRestored': '已写入 {n}';
  readonly 'syncflow.restoreDoneNoop': '已是最新 {n}';
  readonly 'syncflow.restoreDoneFailed': '失败 {n}';
  readonly 'syncflow.restoreBatchFailed': '恢复请求失败';
  readonly 'syncflow.restoreCopiesEntry': '恢复副本';
  readonly 'syncflow.restoreCopiesLoading': '正在读取恢复副本';
  readonly 'syncflow.restoreCopiesUnreadable': '读不出恢复副本';
  readonly 'syncflow.restoreCopiesEmpty': '没有保留中的恢复副本。';
  readonly 'syncflow.restoreCopiesExisted': '原本存在';
  readonly 'syncflow.restoreCopiesNew': '原本不存在（退回 = 删除）';
  readonly 'syncflow.restoreCopiesRevert': '退回';
  readonly 'syncflow.restoreCopyReverted': '已退回该恢复副本';
  readonly 'syncflow.restoreCopyApplyFailed': '退回恢复副本失败';
  readonly 'v2.section.title': 'Sync 2.0（实验）';
  readonly 'v2.dashboard.title': '同步概览';
  readonly 'v2.dashboard.localOnly': '仅本机';
  readonly 'v2.dashboard.remoteOnly': '仅远端';
  readonly 'v2.dashboard.conflicts': '冲突';
  readonly 'v2.dashboard.failedTasks': '失败任务';
  readonly 'v2.dashboard.activeDevices': '活跃设备';
  readonly 'v2.dashboard.attention': '待处理 {n} 项';
  readonly 'v2.dashboard.allClear': '没有待处理差异';
  readonly 'v2.common.refresh': '刷新';
  readonly 'v2.common.refreshing': '刷新中';
  readonly 'v2.unavailable.reason.engineNotImplemented': '这个构建没有接入 Sync 2.0 引擎，数据面读不到任何东西（不等于「没有差异」）';
  readonly 'v2.unavailable.reason.stateUnreadable': '本机同步状态读不出来（原因未识别）';
  readonly 'v2.unavailable.reason.stateUnreadableTimeout': '读取本机同步状态超时：宿主繁忙，或状态文件正被其它进程占着 —— 稍后重试';
  readonly 'v2.unavailable.reason.stateUnreadablePermission': '没有权限读取本机同步状态：检查同步状态目录的权限（属主 / 只读挂载），修好后再试';
  readonly 'v2.unavailable.reason.stateUnreadablePath': '本机同步状态的路径不存在或形态不对：确认数据目录没被移动或裁剪，再重新加载';
  readonly 'v2.unavailable.reason.stateUnreadableUnknown': '本机同步状态读不出来（未识别的读取失败：{code}）';
  readonly 'v2.unavailable.reason.remoteManifestCorrupt': '远端同步清单损坏或无法解析，已拒绝本次同步以保护远端数据';
  readonly 'v2.unavailable.reason.diffSourceFailed': '读取远端同步差异失败，请稍后重试；若持续失败请检查同步通道配置';
  readonly 'v2.unavailable.reason.baselineUnowned': '本机存在旧 v2 基线，无法确认它属于当前远端；可只重置本机旧基线后重新开始（远端数据不动）';
  readonly 'v2.unavailable.reason.remoteVanished': '远端 v2 清单不见了，已阻止推送以保护远端数据；如确认要重新开始，请先在数据位置卡重置本机旧基线';
  readonly 'v2.unavailable.reason.versionNotRetained': '该版本不在保留范围内（未找到，或已超出保留期被清理）';
  readonly 'v2.unavailable.reason.timeout': '读取超时：本机繁忙，或状态文件被其他进程占着';
  readonly 'v2.unavailable.reason.invalidRequest': '请求参数不合法，宿主已拒绝';
  readonly 'v2.unavailable.reason.notFound': '找不到这条记录，可能已经被清理';
  readonly 'v2.unavailable.reason.unknown': '未知原因：宿主没有给出可识别的失败原因';
  readonly 'v2.progress.title': '同步任务';
  readonly 'v2.progress.empty': '当前没有同步任务';
  readonly 'v2.progress.partial': '部分完成';
  readonly 'v2.progress.doneTotal': '{done} / {total} 项';
  readonly 'v2.progress.outOfRange': '引擎给的进度比例超出 0–1 范围，进度条按边界显示';
  readonly 'v2.progress.failedCount': '{n} 项失败';
  readonly 'v2.progress.logTitle': '执行日志';
  readonly 'v2.progress.logLines': '{n} 行';
  readonly 'v2.progress.logExpand': '展开执行日志';
  readonly 'v2.progress.logCollapse': '收起执行日志';
  readonly 'v2.task.cancel': '取消';
  readonly 'v2.task.pause': '暂停';
  readonly 'v2.task.resume': '继续';
  readonly 'v2.task.attempts': '第 {n} 次尝试';
  readonly 'v2.task.confirm': '确认';
  readonly 'v2.task.cancel.title': '取消这个任务？';
  readonly 'v2.task.cancel.body': '取消后这次同步不会完成；已经写下的快照不会被回滚。';
  readonly 'v2.task.pause.title': '暂停这个任务？';
  readonly 'v2.task.pause.body': '暂停后队列不再领取它，直到你手动继续。';
  readonly 'v2.task.resume.title': '继续这个任务？';
  readonly 'v2.task.resume.body': '继续后它按原优先级重新回到队列，由队列决定何时领取。';
  readonly 'v2.task.failed': '操作没有生效';
  readonly 'v2.devices.title': '设备';
  readonly 'v2.devices.count': '共 {n} 台';
  readonly 'v2.devices.empty': '还没有任何设备上报过同步活动';
  readonly 'v2.devices.current': '本机';
  readonly 'v2.devices.nameMissing': '这台设备没有上报名字';
  readonly 'v2.elapsed.unknown': '在线时间未知';
  readonly 'v2.elapsed.invalid': '在线时间读不出来';
  readonly 'v2.elapsed.skew': '上报时间晚于本机时钟，无法比较';
  readonly 'v2.elapsed.justNow': '刚刚';
  readonly 'v2.elapsed.minutes': '{n} 分钟前';
  readonly 'v2.elapsed.hours': '{n} 小时前';
  readonly 'v2.elapsed.days': '{n} 天前';
  readonly 'v2.retry.due': '已到重试时间';
  readonly 'v2.retry.seconds': '不到 1 分钟后重试';
  readonly 'v2.retry.minutes': '{n} 分钟后重试';
  readonly 'v2.retry.invalid': '重试时间读不出来';
  readonly 'v2.phase.idle': '未开始';
  readonly 'v2.phase.detecting': '探测远端';
  readonly 'v2.phase.scanning': '扫描本机';
  readonly 'v2.phase.comparing': '比对差异';
  readonly 'v2.phase.planning': '生成计划';
  readonly 'v2.phase.validating': '校验计划';
  readonly 'v2.phase.snapshotting': '生成快照';
  readonly 'v2.phase.merging': '合并';
  readonly 'v2.phase.uploading': '上传';
  readonly 'v2.phase.downloading': '下载';
  readonly 'v2.phase.verifying': '校验写入';
  readonly 'v2.phase.committing': '提交';
  readonly 'v2.phase.completed': '完成';
  readonly 'v2.phase.partiallyCompleted': '部分完成';
  readonly 'v2.phase.conflict': '冲突';
  readonly 'v2.phase.retrying': '重试中';
  readonly 'v2.phase.paused': '已暂停';
  readonly 'v2.phase.cancelled': '已取消';
  readonly 'v2.phase.failed': '失败';
  readonly 'v2.phase.recovering': '恢复中';
  readonly 'v2.state.queued': '排队中';
  readonly 'v2.state.running': '运行中';
  readonly 'v2.state.succeeded': '已成功';
  readonly 'v2.state.failed': '已失败';
  readonly 'v2.state.cancelled': '已取消';
  readonly 'v2.state.dead': '已放弃';
  readonly 'workdir.commitsTitle': '还没上传的提交';
  readonly 'workdir.commitsMore': '另有 {count} 个未列出';
  readonly 'workdir.commitsUnreadable': '提交清单读不出，无法逐条列出';
  readonly 'undo.recentTitle': '可撤销的同步操作';
  readonly 'v2Conflict.title': '未裁决冲突';
  readonly 'v2Conflict.keepLocal': '本机为准';
  readonly 'v2Conflict.useRemote': '远端为准';
  readonly 'v2Conflict.delete': '两边都删除';
  readonly 'v2Conflict.choiceHint.keepLocalAbsent': '本机已删除：选择后删除远端';
  readonly 'v2Conflict.choiceHint.useRemoteAbsent': '远端已删除：选择后删除本机';
  readonly 'v2Conflict.choiceHint.deleteBoth': '删除本机与远端';
  readonly 'v2Conflict.planChanged': '冲突状态已更新，请重新核对';
  readonly 'v2Conflict.failed': '裁决失败';
  readonly 'v2Conflict.reason.notFound': '该冲突记录已不存在或已处理，已刷新列表';
  readonly 'v2Conflict.reason.writeFailed': '写入本机配置失败（{code}）';
  readonly 'v2Conflict.reason.versionUnreadable': '读不出该版本的内容（{code}）';
  readonly 'v2Conflict.reason.sourceFailed': '处理冲突数据失败（{code}）';
  readonly 'v2Conflict.reason.choiceInvalid': '所选处置不适用于这条冲突（{code}）';
  readonly 'v2Conflict.reason.capabilityMissing': '当前宿主没有接入冲突裁决能力（{code}）';
  readonly 'v2Conflict.reason.unknown': '裁决失败（{code}）';
  readonly 'undo.action': '撤销';
  readonly 'undo.txCount': '{count} 个对象';
  readonly 'undo.morePaths': '等 {count} 个';
  readonly 'undo.dialogTitle': '撤销这次同步操作';
  readonly 'undo.loading': '正在核对当前文件与撤销计划…';
  readonly 'undo.applying': '正在执行撤销…';
  readonly 'undo.confirm': '确认撤销';
  readonly 'undo.repreview': '重新预览';
  readonly 'undo.nothingToUndo': '没有可撤销的条目：这些文件在同步后已被修改或缺失，已全部安全跳过。';
  readonly 'undo.planSummary': '将恢复 {restore} 个、删除 {delete} 个，跳过 {skipped} 个（已被后续修改的文件绝不覆盖）。';
  readonly 'undo.planChanged': '预览后磁盘内容已发生变化，本次撤销已中止。请重新预览后再确认。';
  readonly 'undo.resultSummary': '已恢复 {restored} 个、已删除 {deleted} 个、跳过 {skipped} 个、失败 {failed} 个。';
  readonly 'undo.safetyCopy': '安全副本：{token}';
  readonly 'undo.sectionRestores': '将恢复的对象';
  readonly 'undo.sectionDeletions': '将删除的新增对象';
  readonly 'undo.sectionSkipped': '已跳过（不覆盖）';
  readonly 'undo.skipMovedOn': '同步后已被修改';
  readonly 'undo.skipMissing': '本机已不存在';
  readonly 'undo.skipConflict': '状态冲突';
  readonly 'undo.skipNotRecreatable': '缺少历史字节';
  readonly 'undo.viewAll': '查看全部';
  readonly 'undo.backToSync': '返回同步';
  readonly 'undo.listTitle': '可撤销的同步操作';
  readonly 'undo.listDescription': '撤销只改本机，不动远端；下一轮同步可能再写回来';
  readonly 'undo.searchPlaceholder': '搜索路径';
  readonly 'undo.filter.source': '来源';
  readonly 'undo.filter.allSources': '全部来源';
  readonly 'undo.filter.section': '分区';
  readonly 'undo.filter.allSections': '全部分区';
  readonly 'undo.filter.time': '时间';
  readonly 'undo.filter.allTime': '全部时间';
  readonly 'undo.filter.today': '今天';
  readonly 'undo.filter.week': '近 7 天';
  readonly 'undo.filter.month': '近 30 天';
  readonly 'undo.source.local': '本机改动';
  readonly 'undo.source.remote': '拉取';
  readonly 'undo.source.merge': '自动合并';
  readonly 'undo.source.delete': '跟随删除';
  readonly 'undo.fileCount': '{n} 个文件';
  readonly 'undo.unknownSection': '未归属分区';
  readonly 'undo.listLoading': '正在读取可撤销操作…';
  readonly 'undo.empty': '暂无可撤销的同步操作';
  readonly 'undo.noMatch': '没有匹配的可撤销操作';
  readonly 'undo.emptyHint': '换个路径关键词，或清除筛选';
  readonly 'undo.clearFilters': '清除筛选';
  readonly 'undo.loadMore': '加载更多';
  readonly 'undo.expand': '展开逐项改动';
  readonly 'undo.collapse': '收起逐项改动';
  readonly 'undo.detailTitle': '逐项改动';
  readonly 'undo.detail.loading': '正在读取逐项改动…';
  readonly 'undo.detail.empty': '没有可显示的路径';
  readonly 'undo.detailFailed': '读取逐项改动失败';
  readonly 'undo.retry': '重试';
  readonly 'undo.change.create': '新增';
  readonly 'undo.change.overwrite': '覆盖';
  readonly 'undo.change.merge': '自动合并';
  readonly 'undo.change.delete': '删除';
  readonly 'undo.decision.restore': '可撤销：恢复旧版';
  readonly 'undo.decision.delete': '可撤销：删除新增';
  readonly 'undo.decision.recreate': '可撤销：重建已删除文件';
  readonly 'undo.decision.skip.movedOn': '之后又改过，不能撤销';
  readonly 'undo.decision.skip.missing': '目标版本不在本机';
  readonly 'undo.decision.skip.notRecreatable': '被删内容已不在本机';
  readonly 'undo.decision.skip.conflict': '账本记录不完整';
  readonly 'undo.diff.loading': '正在读取差异…';
  readonly 'undo.diffFailed': '读取差异失败';
  readonly 'undo.diff.created': '新增文件：只显示新增内容';
  readonly 'undo.diff.deleted': '删除文件：只显示删除内容';
  readonly 'undo.diff.empty': '改动前后内容一致';
  readonly 'undo.diff.truncated': '差异过长，只显示前一部分';
  readonly 'undo.diff.reason.binary': '二进制文件，不显示差异';
  readonly 'undo.diff.reason.missingBefore': '改动前的内容不在本机';
  readonly 'undo.diff.reason.missingAfter': '改动后的内容不在本机';
  readonly 'undo.diff.reason.tooLarge': '文件过大，不显示差异';
  readonly 'undo.diff.reason.unreadable': '内容读不出，无法显示差异';
  readonly 'v2Conflict.pendingBadge': '{n} 项待处理';
  readonly 'v2Conflict.openWorkbench': '打开冲突页';
  readonly 'v2Conflict.mixedKinds': '{n} 种冲突';
  readonly 'v2Conflict.summaryDetail': '涉及 {sections} 分区 · {path} 等 {n} 个文件';
  readonly 'v2Conflict.processAll': '处理 {n} 项冲突';
  readonly 'v2Conflict.unknownSection': '未归属分区';
  readonly 'v2Conflict.workbenchSubtitle': '{n} 项待处理 · 涉及 {sections} 分区';
  readonly 'v2Conflict.backToSync': '返回同步';
  readonly 'v2Conflict.searchPlaceholder': '搜索路径';
  readonly 'v2Conflict.filter.kind': '类型';
  readonly 'v2Conflict.filter.allKinds': '全部类型';
  readonly 'v2Conflict.filter.section': '分区';
  readonly 'v2Conflict.filter.allSections': '全部分区';
  readonly 'v2Conflict.groupCount': '{n} 项';
  readonly 'v2Conflict.selectAll': '全选当前 {n} 项';
  readonly 'v2Conflict.selectRow': '选择 {path}';
  readonly 'v2Conflict.filteredCount': '当前 {n} 项';
  readonly 'v2Conflict.noMatch': '没有匹配的冲突';
  readonly 'v2Conflict.empty': '没有未裁决的冲突';
  readonly 'v2Conflict.expandEvidence': '查看证据';
  readonly 'v2Conflict.collapseEvidence': '收起证据';
  readonly 'v2Conflict.evidenceLoading': '正在读取三侧摘要…';
  readonly 'v2Conflict.evidenceFailed': '读取冲突摘要失败';
  readonly 'v2Conflict.selectedCount': '已选 {n} 项';
  readonly 'v2Conflict.clearSelection': '清除选择';
  readonly 'v2Conflict.batchHint': '批量操作会先预览、再确认';
  readonly 'v2Conflict.batchAction': '{action} {n} 项';
  readonly 'v2Conflict.batchConfirmTitle': '确认批量裁决';
  readonly 'v2Conflict.batchConfirmBody': '将对 {n} 项冲突执行「{action}」。会逐项核对 planId 与当前盘面；失效的项不会写入，结果会逐项列出。';
  readonly 'v2Conflict.batchConfirm': '确认';
  readonly 'v2Conflict.batchProgress': '已处理 {done} / {total}';
  readonly 'v2Conflict.batchError': '批量裁决中断';
  readonly 'v2Conflict.batchAllApplied': '已提交 {applied} 项';
  readonly 'v2Conflict.batchPartial': '已提交 {applied} 项，{failed} 项未处理';
  readonly 'v2Conflict.failedLine': '{path} — {reason}';
  readonly 'v2Conflict.failedMore': '还有 {n} 项未列出';
  readonly 'v2Conflict.failure.notFound': '记录已不存在';
  readonly 'v2Conflict.failure.planChanged': '状态已变化，需要重新确认';
  readonly 'v2Conflict.failure.choiceInvalid': '该处置不适用于这条冲突';
  readonly 'v2Conflict.failure.unavailable': '暂时读不出当前状态';
  readonly 'v2Conflict.pendingBanner': '{n} 项已裁决，等待下一轮同步落地';
  readonly 'v2Conflict.kind.localDeletedRemoteModified': '本机已删除，远端有修改';
  readonly 'v2Conflict.kind.remoteDeletedLocalModified': '远端已删除，本机有修改';
  readonly 'v2Conflict.kind.deleteVsModifyOther': '一边删除、一边修改';
  readonly 'v2Conflict.kind.bothModifiedSameRegion': '两边都改了同一处';
  readonly 'v2Conflict.kind.bothRenamedDifferently': '两边改成了不同名字';
  readonly 'v2Conflict.kind.typeChanged': '文件类型变了';
  readonly 'v2Conflict.kind.unparseable': '内容无法解析，不能自动合并';
  readonly 'v2Conflict.kind.binaryConflict': '二进制文件两边都改了';
  readonly 'v2Conflict.kind.unknown': '其他冲突';
  readonly 'ledgerSpace.title': '同步账本与祖先缓存';
  readonly 'ledgerSpace.ledgerRow': '撤销账本';
  readonly 'ledgerSpace.baseRow': '祖先缓存';
  readonly 'ledgerSpace.ledgerMeta': '{tx} 条事务 · {blobs} 个对象';
  readonly 'ledgerSpace.baseMeta': '{count} 个对象';
  readonly 'ledgerSpace.limit': '上限 {tx} / {size}';
  readonly 'ledgerSpace.reclaimable': '可释放 {size}';
  readonly 'ledgerSpace.overLimit': '已超出保留上限，将在下一轮同步时自动回收';
  readonly 'ledgerSpace.overBudget': '最新一条事务超过上限，无法自动回收';
  readonly 'ledgerSpace.blocked': '读不出账本或基线，清理已停用';
  readonly 'ledgerSpace.blockedReason.ledgerUnreadable': '账本记录损坏';
  readonly 'ledgerSpace.blockedReason.baselineUnreadable': '基线清单损坏';
  readonly 'ledgerSpace.cleanup': '清理';
  readonly 'ledgerSpace.cleaning': '正在清理…';
  readonly 'ledgerSpace.nothing': '无需清理';
  readonly 'ledgerSpace.confirmTitle': '清理同步账本与祖先缓存';
  readonly 'ledgerSpace.confirmMessage': '将删除 {tx} 条旧事务和 {blobs} 个对象，释放 {size}。更早的撤销记录与版本将无法恢复。';
  readonly 'ledgerSpace.confirm': '清理';
  readonly 'ledgerSpace.cancel': '取消';
  readonly 'ledgerSpace.done': '已清理，释放 {size}';
  readonly 'ledgerSpace.loadFailed': '读取同步账本占用失败';
  readonly 'ledgerSpace.planChanged': '磁盘内容已变化，请重新核对';
  readonly 'ledgerSpace.refresh': '刷新';
  readonly 'ledgerSpace.retry': '重试';
  readonly 'ledgerSpace.loading': '正在读取同步账本占用…';
  readonly 'config.gitBranch': '仓库分支（可选）';
  readonly 'config.gitBranchPlaceholder': '留空 = 自动（推荐）';
  readonly 'config.gitBranchHint': '留空自动使用远端默认分支；已有 v2 数据在旧分支时自动沿用；修改不会搬动已有数据。';
  readonly 'config.gitBranchInvalid': '分支名不合法：不能以「-」开头，也不能包含空格、「..」、「@{」或控制字符。';
  readonly 'syncV2.namespace.title': '数据位置';
  readonly 'syncV2.namespace.unknown': '未知';
  readonly 'syncV2.namespace.mode.unified': '统一';
  readonly 'syncV2.namespace.mode.legacy': '旧位置';
  readonly 'syncV2.namespace.mode.unsupported': '不支持';
  readonly 'syncV2.namespace.mode.error': '读取失败';
  readonly 'syncV2.namespace.mode.unifiedUninitialized': '统一 · 尚无 v2 数据';
  readonly 'syncV2.namespace.baselineUnownedHint': '本机有旧 v2 基线，无法确认它属于当前远端';
  readonly 'syncV2.namespace.baselineUnownedHintTitle': '远端尚无 v2 数据，本机存在旧版本遗留的 v2 基线。可只重置本机旧基线（归档保留、不删除）；远端数据完全不动，重置后首次同步会重新建立 v2 数据。';
  readonly 'syncV2.namespace.resetBaseline': '重新开始…';
  readonly 'syncV2.namespace.resetTitle': '重新开始？';
  readonly 'syncV2.namespace.resetIntro': '只会重置本机旧 v2 基线（旧文件归档保留，不删除）；远端数据完全不动。重置后首次同步会重新建立 v2 数据。';
  readonly 'syncV2.namespace.resetConfirm': '重置本机旧基线';
  readonly 'syncV2.namespace.resetSuccess': '已重置本机旧 v2 基线，远端数据未改动。';
  readonly 'syncV2.namespace.resetTitleBlocked': '无法重置本机旧基线';
  readonly 'syncV2.namespace.resetApplying': '正在重置…';
  readonly 'syncV2.namespace.resetRechecking': '正在重新检查…';
  readonly 'syncV2.namespace.resetPlanChanged': '状态已变化，已重新检查，请确认最新内容。';
  readonly 'syncV2.namespace.resetFailed': '重置未完成：{reason}';
  readonly 'syncV2.namespace.resetBlocked.noLegacyBaseline': '本机没有可重置的旧 v2 基线';
  readonly 'syncV2.namespace.resetBlocked.remoteHasV2': '远端已有 v2 数据，不能重置本机旧基线';
  readonly 'syncV2.namespace.resetBlocked.baselineCorrupt': '本机旧 v2 基线文件形态异常，无法安全归档';
  readonly 'syncV2.namespace.resetBlocked.generic': '当前状态无法重置本机旧基线';
  readonly 'syncV2.namespace.branch.auto': '自动';
  readonly 'syncV2.namespace.branch.explicit': '已指定';
  readonly 'syncV2.namespace.branch.autoTitle': '未指定仓库分支，自动使用远端默认分支';
  readonly 'syncV2.namespace.branch.explicitTitle': '已在通道配置中指定仓库分支';
  readonly 'syncV2.namespace.loc.git': '分支 {branch} · {path}';
  readonly 'syncV2.namespace.loc.gitNoPath': '分支 {branch}';
  readonly 'syncV2.namespace.loc.webdav': '路径 {path}';
  readonly 'syncV2.namespace.loc.s3': '前缀 {path}';
  readonly 'syncV2.namespace.legacyNoticeShort': '旧数据不会自动删除';
  readonly 'syncV2.namespace.legacyNotice': '仍在旧位置，当前继续使用它；旧数据不会自动删除。';
  readonly 'syncV2.namespace.legacyLeftover': '旧位置还有不同的 v2 数据';
  readonly 'syncV2.namespace.legacyLeftoverTitle': '旧位置还留着一份不同的 v2 数据，不会自动合并或删除。';
  readonly 'syncV2.namespace.unsupportedNotice': '当前通道无需迁移，数据位置保持不变。';
  readonly 'syncV2.namespace.rowReadFailed': '读取失败，无法确认数据位置。';
  readonly 'syncV2.namespace.error.configInvalid': '配置无法读取，请检查通道配置';
  readonly 'syncV2.namespace.error.configInvalidTitle': '已配置的通道配置无法读取或未通过校验，请到通道配置检查地址等字段后重试。';
  readonly 'syncV2.namespace.rechecking': '正在重新检查…';
  readonly 'syncV2.namespace.targetTitle': '统一位置：{location}';
  readonly 'syncV2.namespace.migrate': '迁移到默认分支';
  readonly 'syncV2.namespace.migrateCloud': '迁移到新位置';
  readonly 'syncV2.namespace.migrateTitle': '迁移到默认分支？';
  readonly 'syncV2.namespace.migrateTitleCloud': '迁移到新位置？';
  readonly 'syncV2.namespace.migrateIntro': '将把 Sync v2 数据从旧位置迁移到统一位置。';
  readonly 'syncV2.namespace.channelRow': '通道';
  readonly 'syncV2.namespace.from': '旧位置';
  readonly 'syncV2.namespace.to': '统一位置';
  readonly 'syncV2.namespace.contents': '内容';
  readonly 'syncV2.namespace.objectsCount': '{objects} 个对象';
  readonly 'syncV2.namespace.objectsUnknown': '对象数未知';
  readonly 'syncV2.namespace.bytesUnknown': '大小未知';
  readonly 'syncV2.namespace.noteKeepOld': '旧位置的数据会保留，不会自动删除。';
  readonly 'syncV2.namespace.noteFailureSafe': '迁移失败不会改动旧数据，可以再次尝试。';
  readonly 'syncV2.namespace.noteNoOtherDevices': '迁移完成前，请勿在其他设备上同步。';
  readonly 'syncV2.namespace.start': '开始迁移';
  readonly 'syncV2.namespace.checking': '正在检查…';
  readonly 'syncV2.namespace.migrating': '正在迁移…';
  readonly 'syncV2.namespace.migrationFailedTitle': '迁移未完成';
  readonly 'syncV2.namespace.migrationFailed': '迁移未完成：{reason}';
  readonly 'syncV2.namespace.migrated': '已迁移到默认分支，旧位置数据保留。';
  readonly 'syncV2.namespace.migratedCloud': '已迁移到新位置，旧位置数据保留。';
  readonly 'syncV2.namespace.alreadyUnified': '已是统一位置';
  readonly 'syncV2.namespace.planChanged': '状态已变化，已重新检查迁移信息，请确认最新内容。';
  readonly 'syncV2.namespace.previewFailed': '无法准备迁移：{reason}';
  readonly 'syncV2.namespace.migrateBlocked': '无法迁移：{reason}';
  readonly 'syncV2.namespace.migrateFailed': '迁移未完成：{reason}';
  readonly 'syncV2.namespace.loadFailed': '读取数据位置失败。';
  readonly 'syncV2.namespace.blocked.branchExplicit': '已指定分支，自动迁移不可用；请到通道配置清空「仓库分支」。';
  readonly 'syncV2.namespace.blocked.branchExplicitShort': '已指定分支，无法迁移';
  readonly 'syncV2.namespace.blocked.defaultBranchUnknown': '无法判断远端默认分支，请到通道配置指定「仓库分支」。';
  readonly 'syncV2.namespace.blocked.defaultBranchUnknownShort': '无法判断默认分支';
  readonly 'syncV2.namespace.blocked.targetHasDifferentV2': '默认分支已有一份不同的 v2 数据，不会自动合并或覆盖。';
  readonly 'syncV2.namespace.blocked.targetHasDifferentV2Short': '默认分支已有不同数据';
  readonly 'syncV2.namespace.blocked.targetHasOtherData': '目标位置已有其他数据，无法自动迁移。';
  readonly 'syncV2.namespace.blocked.targetHasOtherDataShort': '目标位置已有其他数据';
  readonly 'syncV2.namespace.blocked.legacyMissing': '没有找到旧位置的 v2 数据。';
  readonly 'syncV2.namespace.blocked.legacyMissingShort': '旧位置没有 v2 数据';
  readonly 'syncV2.namespace.blocked.channelUnsupported': '当前通道不支持迁移。';
  readonly 'syncV2.namespace.blocked.channelUnsupportedShort': '当前通道不支持迁移';
  readonly 'syncV2.namespace.blocked.channelUnconfigured': '尚未配置同步通道。';
  readonly 'syncV2.namespace.blocked.channelUnconfiguredShort': '尚未配置同步通道';
  readonly 'syncV2.namespace.blocked.generic': '当前无法迁移，请稍后重试。';
  readonly 'syncV2.namespace.blocked.genericShort': '当前无法迁移';
};
/** 字典键联合（注册处 compile-time 校验） */
type SyncKey = keyof typeof zh$1;
/**
 * 远程同步通道类型：git（默认）或 webdav。
 * **唯一来源** = 宿主 src/sync/sync-config.ts 的 SYNC_CHANNELS（此处仅 type-only 别名：
 * 客户端 bundle 必须自包含，type-only 引用会被完全擦除，不会把宿主的 node:fs 带进浏览器产物）。
 */
type SyncTransportType = SyncTransportType$1;
/**
 * 推送预览的**客户端视图**：`remoteSnapshotCount` 允许缺省。
 *
 * 引擎在「同步状态读不出」时返回结构化失败，并**故意**用
 * `Reflect.deleteProperty(preview, 'remoteSnapshotCount')` 删掉这个键
 * （`src/sync/push-skip.ts` 的 previewPush 失败分支）—— 那一刻它无法知道远端有几份快照。
 * 宿主侧 `SyncPushPreview` 仍声明必填 `number`（引擎契约不动），所以诚实性只在消费端表达：
 * `undefined` = **未知**，`0` = 确知为空（首次推送），正数 = 确知有几份。
 * 缺键绝不能被读成 0 —— 否则「未知」又被渲染成「远端暂无快照：本次将创建首个同步基线」。
 *
 * 计划 §11.3 的沿用 / 窄化两个字段不在这里复制声明，而是随引擎 `extends` 原样带过来（口径只有一份）：
 *  - `sections[i].preserved?: boolean`（`SyncPushPreviewSection extends PreservedFlagField`）：
 *    该行不是本轮导出的字节，而是沿用远端最新快照的原样副本 ⇒ 无本轮体积、且不算本轮改动；
 *  - `droppedRemoteSections?: SectionId[]`（`extends DroppedRemoteSectionsField`）：显式窄化把这些
 *    分区挤出了本轮载荷 ⇒ 它们这次不会出现在远端**最新**快照里（历史快照仍在）。
 */
type SyncPushPreviewView = Omit<SyncPushPreview, 'remoteSnapshotCount' | 'sections'> & {
  remoteSnapshotCount?: number;
  sections: SyncPushPreviewSectionView[];
};
/**
 * 预览分区行（镜像 `SyncPushPreview['sections'][number]`，计划 §11.3 的两个字段随引擎 `extends` 而来）：
 *  - `preserved?: boolean`：这一行不是本轮导出的字节，而是**沿用远端最新快照的原样副本**
 *    ⇒ 没有本轮体积可报，也不许被渲染成本轮改动（`changed` 恒 false）；
 *  - 其余（`section` / `count` / `changed` / `sizeBytes`）与引擎逐字一致。
 */
type SyncPushPreviewSectionView = SyncPushPreview['sections'][number];
/** GET /sync/status 响应：配置/凭据/上次同步的只读事实（无任何 secret 值） */
/**
 * 工作副本锁的占用者（`GET /sync/status` 的只读字段，宿主 #W220 提供）。
 *
 * 为什么值得单独成类型：这一支在界面上的形状是**状态**（「正在同步 / 已排队」），不是错误 ——
 * 用户不需要「重试」按钮，只需要知道有人在用、用完会自己恢复。
 * `pid` 只作排障线索，**不进文案**（文案只吃 `profile` 与秒数，见 `describeWorkdirBusy`）。
 */
interface WorkdirLockInfo {
  pid: number;
  profile: string;
  op: string;
  startedAtMs: number;
  waitedMs: number;
}
/**
 * 这次同步落在哪个作用域（`GET /sync/status` 的只读字段，宿主 #W224 提供）。
 *
 * 为什么客户端要显示它：两个不同 profile 若都兜底到同一个 `<home>/sync`，用户会以为「分档了」——
 * 实际两条通道写的是同一份数据。把 profile 与 syncDir 摊开，才不会误判。
 */
interface SyncScopeInfo {
  profile: string;
  syncDir: string;
  /**
   * 档案名的**来源**（宿主 #W224 提供；旧宿主不返回 → undefined）。
   *
   * - `config` / `profileContext` / `env` = 宿主真的拿到了档案名（谁给的）；
   * - `default` = **谁都没提供**，宿主兜底成默认档案 `web`。
   *
   * 客户端拿不到来源时就只能猜路径 —— 那正是本字段存在的理由（见 `describeSyncScope`）。
   */
  source?: 'config' | 'profileContext' | 'env' | 'default';
}
/**
 * `/sync/status` 的 `configIssues[]` 条目（与宿主 `SyncConfigIssue` 同形，type-only 本地镜像）。
 *
 * `message` 可能包含被安全校验拒绝的原始地址/路径（宿主既有行为），**界面只把该数组当作启用信号，
 * 不得渲染 message**；行内容一律来自 `GET /sync/v2/namespace` 的 `mode:'error'` 视图。
 */
interface SyncConfigIssueView {
  readonly code: string;
  readonly channel: string;
  readonly message: string;
}
interface SyncStatusResponse {
  ok: boolean;
  /**
   * 方案 A：是否存在同步基线（本地祖先指针；宿主只回布尔，绝不回快照 id）。
   * **缺省 undefined = 未知 → 一律按「无基准」处理**，走老导入确认路径（fail-safe）。
   */
  hasBaseline?: boolean;
  /** 是否已保存过仓库/通道配置（sync-config.json；任一通道配置过即为 true） */
  configured: boolean;
  /**
   * 已落盘但被读取侧安全校验丢弃/无法读取的通道配置成因（宿主字段恒在；旧宿主缺省）。
   * 单通道被拒时 `configured` 会是 false，但这里非空 —— 数据位置卡仍需启用并呈现 namespace 的
   * `config-invalid` 错误行，不能静默当成「未配置」。
   */
  configIssues?: readonly SyncConfigIssueView[];
  /** git 通道：已配置的仓库地址（不含 token，可回显；与当前通道无关，配置过即返回） */
  repoUrl?: string;
  /** git 通道：仓库内子目录前缀（'' / 缺省 = 仓库根；issue 131，供表单回填） */
  subdir?: string;
  /** git 通道：已配置的仓库分支（缺省/空 = 自动使用远端默认分支） */
  branch?: string;
  /** git 通道：DSH credentials 中是否已存在 token（describe 只报状态，值永不返回） */
  credentialConfigured: boolean;
  credentialWritable: boolean;
  /** webdav 通道：配置状态（url 可回显，username 非敏感；password 值永不返回；
   *  与当前通道无关，配置过即返回，供 git ↔ webdav 切换时回填表单） */
  webdav?: WebDavStatusResponse;
  /**
   * 云端点通道 s3 的非密配置视图（**只有 secretStored 布尔，绝无 AccessKey Secret 值**）。
   * 配置过即返回（与当前活动通道无关），供表单在各通道间切换时回填。
   */
  s3?: CloudS3ChannelView;
  /** 云端点通道 gist 的非密配置视图（**只有 secretStored 布尔，绝无 token 值**）。 */
  gist?: CloudGistChannelView;
  /** 已保存的云端点 provider 清单（只有名字；切换 provider 时回填用） */
  cloudSavedProviders?: string[];
  /** sync-state.lastSyncAt；'' = 从未同步 */
  lastSyncAt?: string;
  /** sync-state.sections 条目数 */
  sectionCount: number;
  transport?: {
    type: string;
    ref: string;
  };
  /** 当前 sync-state 记录的上次同步传输通道（与 host GET /sync/status 对齐） */
  lastTransport?: {
    type: string;
    ref: string;
  };
  /** 上次选择的同步通道（磁盘 ui-prefs.json；UI 回填优先于此，localStorage 仅兜底） */
  lastSyncChannel?: SyncTransportType;
  /** 可同步分区目录（「高级/自定义导出」勾选列表；host adapters 唯一事实源，只含 portable） */
  syncSections?: SyncSectionInfo[];
  /** 当前分区选择（当前激活通道；UI 回填用，自动同步与手动 push 共用） */
  syncSelection?: SyncSelectionPayload;
  /** 全部通道的分区选择（git/webdav 各自独立；UI 按当前 tab 取对应通道） */
  syncSelectionByChannel?: Record<SyncTransportType, SyncSelectionPayload>;
  /** 全部通道的「同步密码是否已保存」状态（只回布尔，密码值永不回传浏览器） */
  syncCredentialsByChannel?: Record<SyncTransportType, SyncPasswordState>;
  /** 自动同步当前状态（当前激活通道；供 UI 顶部开关回填；§3.9） */
  autosync?: AutosyncStatusResponse;
  /** 全部通道的自动同步状态（git/webdav 各自独立；UI 按当前 tab 取对应通道） */
  autosyncByChannel?: Record<SyncTransportType, AutosyncStatusResponse>;
  /**
   * P2（2026-11-14 真机事故）：等人裁决的冲突分区。
   * 自动同步撞上「远端已推进 + 分区冲突」时，宿主把冲突分区落进 sync-state.pendingMerge；
   * 有值 = 同步并没有坏，只是有人在等你确认那几个分区（首页「待裁决」行据此跳同步页）。
   * **永不携带远端快照 id**（与 hasBaseline 同一纪律）；since = 这件事第一次挂住的时刻。
   */
  pendingMerge?: {
    sections: string[];
    since: string;
  };
  /**
   * issue #79：git 工作副本与配置地址的关系（host 只读自检）。
   *  - `{ facts }` = 自检成功（origin 是否已跟随 repoUrl）
   *  - `{ error }` = 自检读不出来（git 不可用 / 工作副本异常）——**如实回传**，不伪装成「不存在」
   */
  workDir?: {
    facts: SyncWorkDirFacts;
  } | {
    error: string;
  };
  /**
   * 工作副本锁的占用者（只读；#W220 起宿主在自检撞上锁时回这个字段，而不是把「忙」混成 `error`）。
   *
   * **缺省 / null 一律按「没有锁在挡着」处理**：旧宿主不返回该字段时不得误报「忙」，
   * 界面据此把「忙」渲染成状态（`describeWorkdirBusy`），而不是错误横幅 + 重试按钮。
   */
  workdirLock?: WorkdirLockInfo | null;
  /**
   * 本次同步的作用域（只读；#W224 起宿主回 `{ profile, syncDir }`）。
   *
   * **缺省 / null 一律按「宿主未返回」处理**：旧宿主不返回该字段时界面说「作用域未知」，
   * 不得把空档案名说成某个具体 profile。`fallbackHint` 见 `describeSyncScope`。
   */
  scope?: SyncScopeInfo | null;
}
/** git 工作副本自检事实（与宿主 GitWorkDirFacts 同形；无任何敏感值）。 */
interface SyncWorkDirFacts {
  /** 工作副本路径 */
  path: string;
  /** `.git` 是否存在 */
  exists: boolean;
  /** 当前 origin（读不出 → null） */
  origin: string | null;
  /** 单独配置的 push URL（未单独配置 → null） */
  pushUrl: string | null;
  /** fetch / push 地址是否都已跟随 repoUrl */
  match: boolean;
  /** 未上行的本地提交数（仅 detail 自检时给出，否则 null） */
  ahead: number | null;
  /** 工作树是否有未提交改动（仅 detail 自检时给出，否则 null） */
  dirty: boolean | null;
  /** 远端分支上的快照数（仅 detail 自检时给出，否则 null；issue #104 建议 3） */
  remoteSnapshots: number | null;
  /**
   * 未上行的本地提交清单（F-2，2026-12-11；最多 5 条）：
   *  - `ahead > 0` 且读得到 → 数组（可能被截断，差额由 `ahead - length` 得）；
   *  - `ahead === 0` → `[]`（确知为空）；
   *  - 读不出 / 非 detail 自检 → null（**不是**「没有」）。
   */
  commits: {
    sha: string;
    subject: string;
  }[] | null;
}
/** 同步密码的保存状态（只回布尔；密码值永不回传浏览器）。 */
interface SyncPasswordState {
  /** 加密备份密码是否已保存到本机凭据库（DSH credentials） */
  encryptPasswordConfigured: boolean;
  /** 解密密码是否已保存到本机凭据库 */
  decryptPasswordConfigured: boolean;
}
/** 同步分区选择（POST /sync/selection 请求体 + status.syncSelection 响应；持久化于 Host）。
 *  git/webdav 通道各自独立（transport 缺省 git）。 */
interface SyncSelectionPayload {
  /** 目标通道（git/webdav 各自独立的模式与勾选；缺省 git） */
  transport?: SyncTransportType;
  mode: 'default' | 'advanced';
  /** 高级模式勾选分区；default 模式可为空数组 */
  sections: SectionId[];
  /** sessions（历史会话）分区同步「最新 N 个会话」上限；缺省 5 */
  sessionsLimit?: number;
  /**
   * 显式点名的会话单元 id（非空时优先于 sessionsLimit；空数组 = 回到「最新 N 个」模式）。
   * 与导出选择器的单元 id 同一命名空间（sessions:<projectKey>/<sessionId>）。
   */
  sessionsInclude?: string[];
  /** pluginData 区域白名单（`pluginData:<relPath>`；undefined = 未播种；[] = 不带任何区域） */
  pluginDataInclude?: string[];
  /** pluginAssets 区域白名单（`pluginAssets:<relPath>`；undefined = 未播种；[] = 不带任何区域） */
  pluginAssetsInclude?: string[];
  /** 手动推送默认加密快照（开关持久化；密码存 DSH credentials，见下） */
  encrypt?: boolean;
  /** 手动推送默认导出真实凭据值（必须同时 encrypt） */
  includeSecrets?: boolean;
  /**
   * 加密备份密码（可选）：非空 → 写入本机凭据库（DSH credentials）后长期复用。
   * 只走请求体内存传输，绝不写入同步文件 / 日志 / 响应。
   */
  encryptPassword?: string;
  /** 解密密码（可选）：非空 → 写入本机凭据库，拉取加密快照时自动使用 */
  decryptPassword?: string;
  /** 主动删除已保存的加密密码（用户取消勾选「加密备份」时） */
  clearEncryptPassword?: boolean;
  /** 主动删除已保存的解密密码（用户点「删除已保存密码」时） */
  clearDecryptPassword?: boolean;
  /** 响应/状态回填：密码是否已保存在本机凭据库（只回布尔，绝不回值） */
  encryptPasswordConfigured?: boolean;
  decryptPasswordConfigured?: boolean;
  /**
   * 响应回显（ADV-4，2026-11）：两个插件开关**实际落盘**的取值，与请求同名同义。
   * `POST /sync/selection` 只接受 boolean，非 boolean 一律 400（`invalid-install-plugins` /
   * `invalid-delete-plugins`）；缺字段按各自缺省（`installPlugins` 开、`deletePlugins` 关）。
   * 旧宿主不返回本字段 → undefined（界面按同一套缺省渲染）。
   */
  installPlugins?: boolean;
  deletePlugins?: boolean;
}
/** webdav 通道状态字段（无任何 secret 值；password 只报 passwordConfigured 布尔） */
interface WebDavStatusResponse {
  /** 上次使用的服务器地址（可回显；不含 userinfo） */
  url?: string;
  /** 上次使用的用户名（非敏感，可回显；供表单回填） */
  username?: string;
  /** 是否已填过用户名（布尔；便于 UI 提示徽章） */
  usernameConfigured: boolean;
  /** DSH credentials 中是否已存在密码（值永不返回） */
  passwordConfigured: boolean;
}
/** POST /sync/config 响应：保存成功后的轻量凭据状态（无 secret 值；UI 直接合并刷新徽章）。 */
interface SyncConfigSaveResponse {
  ok: boolean;
  configured: boolean;
  transport: SyncTransportType;
  /** git 通道：token 是否已配置（值永不返回） */
  credentialConfigured: boolean;
  /** webdav 通道：username/password 是否已配置（值永不返回；git 通道为 undefined） */
  webdav?: {
    usernameConfigured: boolean;
    passwordConfigured: boolean;
  };
  /** 云端点通道保存后的非密视图（只带 secretStored 布尔，绝无密钥值） */
  s3?: CloudS3ChannelView;
  gist?: CloudGistChannelView;
}
/** POST /sync/config 且 clear:true 的响应：断开一条通道配置后的轻量事实（无任何 secret 值）。 */
interface SyncChannelClearResponse {
  ok: boolean;
  /** 被断开的通道 */
  cleared: SyncTransportType;
  /** 该通道之前是否有配置（false = 本来就没配；幂等成功，不算失败） */
  removed: boolean;
  /** 断开后是否**还有**别的通道配置（false = 已无任何通道，页面应显示「未配置」） */
  configured: boolean;
  /** 断开后的活动通道（被删的是活动通道时已自动切到剩下的那条） */
  transport: SyncTransportType;
}
/** 可同步分区条目（status.syncSections 项）。只含 portable —— 与 SyncEngine 同步通道一致。 */
interface SyncSectionInfo {
  id: SectionId;
  /** 展示名（host adapter displayName） */
  displayName: string;
  portability: 'portable' | 'deviceSpecific' | 'platformSpecific';
  defaultIncluded: boolean;
  /**
   * 风险等级（host 注册表派生）。可选：旧宿主不返回该字段 ⇒ undefined，
   * 读取侧必须 `?? 'high'` 或先判存在，绝不按 low 处理。
   */
  riskTier?: SectionRiskTier;
  /**
   * 能否出现在「自动应用分区」候选面（host 判定：非 manual-only 且非 high）。
   * 可选：旧宿主不返回 ⇒ undefined，读取侧用 `=== true` 收窄（缺字段 = 不候选）。
   */
  autoSyncEligible?: boolean;
}
/** push 请求体（token 可选：非空则 Host 先写入 DSH credentials 再使用）。
 *  扁平形状与 Host parseSyncBody 一致：git 携带 repoUrl/token；
 *  webdav 携带 url/username/password（顶层，不嵌套 webdav 对象）。
 *  git 可执行文件固定使用系统 PATH 中的 git，不再接受自定义路径。
 *  sections 可选（高级/自定义导出模式）：只推送勾选分区；缺省 = 默认模式全部推荐分区。
 *  encrypt/encryptPassword/includeSecrets：加密快照（含可选密钥导出；密码仅内存传输，绝不落盘）。 */
interface SyncPushPayload {
  /** 通道类型；缺省 'git' */
  transport?: SyncTransportType;
  repoUrl?: string;
  /** git 通道：仓库分支（保存配置时携带；空串不落字段 = 自动） */
  branch?: string;
  token?: string;
  /** webdav 通道字段（transport='webdav' 时使用；扁平顶层） */
  url?: string;
  username?: string;
  password?: string;
  /** 仅同步指定分区（缺省 = 全部 portable 推荐分区；即「默认/快速导出」vs「自定义导出」） */
  sections?: SectionId[];
  /** pluginData 区域白名单（与 sync-selection.json 同形，仅勾选 pluginData 时携带） */
  pluginDataInclude?: string[];
  /** pluginAssets 区域白名单（与 sync-selection.json 同形，仅勾选 pluginAssets 时携带） */
  pluginAssetsInclude?: string[];
  /**
   * sessions（历史会话）分区选项。**只有显式提供它**，sessions 才被允许进入同步通道；
   * limit = 只带「最新 N 个会话」（缺省 5；0 = 不带）。未提供 → 会话分区按普通
   * 非 portable 分区跳过并告警（安全默认：内容敏感的会话绝不悄悄随同步上行）。
   *
   * include（显式点名的会话单元 id，形如 sessions:<projectKey>/<sessionId>）非空时
   * **优先于 limit** —— 用户点名的对话必须赢（宿主侧见 SyncEngineOptions 的说明）。
   */
  sessions?: {
    limit?: number;
    include?: string[];
  };
  /** 加密快照（sections 载荷整体加密；开启时必须提供 encryptPassword） */
  encrypt?: boolean;
  /** 加密密码（仅本次请求体内存传输，Host 绝不落盘/落日志；encrypt=true 时必填） */
  encryptPassword?: string;
  /** 导出真实凭据值（必须同时 encrypt=true，否则 Host 拒绝：密钥绝不明文进同步通道） */
  includeSecrets?: boolean;
  /**
   * issue #140：强制推送 —— 内容与远端最新快照一致时**也**新建快照。
   * 缺省 false = 内容没变就跳过（不 upload、不建目录，报告 skipped:'unchanged'）。
   */
  force?: boolean;
  /** s3：具体兼容商（s3 / oss / cos / minio / kodo） */
  provider?: string;
  endpoint?: string;
  region?: string;
  bucket?: string;
  /** 对象键前缀（缺省 = 根前缀） */
  prefix?: string;
  /** AccessKey ID（标识符，可回显；不是密钥） */
  accessKeyId?: string;
  /** path-style 寻址（缺省跟随兼容商变体） */
  pathStyle?: boolean;
  /** 显式覆盖签名方言（高级覆盖；宿主忽略非法值） */
  dialectId?: 'aws4' | 'oss4';
  /** gist：目标 gist id */
  gistId?: string;
  /** gist：GitHub API 根（缺省 https://api.github.com） */
  apiBaseUrl?: string;
  /** gist：文件名前缀（缺省 dsh-sync） */
  filePrefix?: string;
  /**
   * 云端点密钥（s3 的 AccessKey Secret / gist 的 token）：**只写**。
   * 仅请求体内存传输；宿主写入 DSH credentials 槽位（cloudSecretRef）后即丢弃。
   * 响应、配置文件与日志里永远只有 `secretStored` 布尔。
   */
  secret?: string;
}
/** pull 请求体（strategy 缺省 merge：冲突保留待决策；snapshotId 缺省 = 最新；
 *  decryptPassword 可选：拉取加密快照时提供，仅内存传输）。 */
interface SyncPullPayload extends SyncPushPayload {
  strategy?: 'merge' | 'replace' | 'skipExisting';
  snapshotId?: string;
  /** 解密密码（拉取/一键同步遇到加密快照时提供；仅内存传输，绝不落盘） */
  decryptPassword?: string;
}
/**
 * POST /sync/probe 结果。
 *
 * **失败也是正常返回**（HTTP 200 + \`ok:false\`）：测试连接是**预期会失败**的诊断动作，
 * 用 5xx 表达会被界面当成基础设施崩溃。\`message\` / \`hint\` 由通道层本地化并脱敏后原样带回。
 */
interface SyncProbeSuccess {
  ok: true;
  transport: string;
  /** 结论（可直接展示的成功文案） */
  message: string;
  /** 附加提醒（例如「该 S3 兼容端点应把 region 填成 xxx」），有值时界面按 warn 级展示 */
  hint?: string;
  /** 远端已有快照数（取得时回传） */
  snapshotCount?: number;
  /** 自检过程中**自动创建**的远端目录（webdav 幂等 MKCOL；界面须逐条说明，绝不静默写远端） */
  createdCollections?: string[];
}
/** 自检失败（诊断动作的预期结果，不是异常） */
interface SyncProbeFailure {
  ok: false;
  error: string;
  /**
   * **能力边界标记**：该通道不提供连通性自检（传输层未实现 probe）。
   *
   * 与故障**严格区分**：true = 这个通道没有这项能力（中性提示，同步功能不受影响）；
   * 缺省/undefined = 真的没连通（按故障展示）。界面据此选 info 而不是「操作失败」。
   */
  unsupported?: boolean;
}
type SyncProbeResult = SyncProbeSuccess | SyncProbeFailure;
/** GET /sync/snapshots-list 响应：远端历史快照列表（按 createdAt 倒序）。 */
interface SyncSnapshotsListResponse {
  ok: boolean;
  /** 按 createdAt 倒序（最新在前） */
  snapshots: SyncSnapshotLite[];
  /** 当前本地祖先指针（sync-state.lastSnapshotId），用于高亮当前基线 */
  currentSnapshotId?: string;
  /**
   * 远端**存在但读不出来**的快照（issue #59）。
   *
   * 为什么必须回传：列表跳过坏文件是必要防御，但静默跳过会让「推送成功 + 列表为空」
   * 变成自相矛盾且无从自查的状态。有值即代表「远端列表不完整」，界面须如实告知。
   */
  unreadable?: {
    file: string;
    reason: string;
  }[];
}
/** 远端快照摘要（「选择历史快照」下拉项）。 */
interface SyncSnapshotLite {
  id: string;
  createdAt: string;
  sectionCount: number;
  platform: string;
  dshVersion: string;
  /**
   * cloud-sync 借鉴项 ⑥：推送方设备身份（宿主从快照 manifest 读出）。
   * **旧快照没有这两个字段** —— 界面必须据此不显示设备行，绝不把 undefined 渲染成文案、
   * 也不显示空串占位。
   */
  deviceName?: string;
  /** 稳定设备 id（换主机名/改机器名都不变；用于认出「同一台设备」）。 */
  deviceId?: string;
}
/** POST /sync/sync 请求体（一键同步第一步：拉取 → 差异确认会话）。 */
interface SyncStartPayload extends SyncPushPayload {
  /** 缺省 = 最新快照；传入则对该历史快照拉取 */
  snapshotId?: string;
  /**
   * 会话格式处置（T1）。**一键同步显式传 `guide`**：差异确认弹窗是本流程唯一的决策界面，
   * 而预览发生在它出现之前 —— 用缺省 abort 会让用户什么都看不到就被拒。真正的阻断语义
   * 由 apply-items 上同名字段承担（此刻已有决策界面），服务端两处都会校验。
   */
  sessionFormatDisposition?: SessionFormatDisposition;
}
/** POST /sync/sync 响应：差异确认会话（items 供 UI 逐项确认）。 */
interface SyncStartResponse {
  ok: boolean;
  /** 差异确认会话 id：后续 apply-items / cancel 引用 */
  syncSessionId: string;
  /** 被拉取的远端快照 id */
  snapshotId: string;
  items: SyncConfirmItem[];
  /** 是否包含任何需人工决策项 */
  needsReview: boolean;
  compatibility: 'excellent' | 'good' | 'partial' | 'unsupported';
  message?: string;
  /**
   * 预览失败的**结构化原因**（issue #116）：`'remote-empty'` = 远端还没有任何快照 —— 首次同步的正常起点，
   * UI 据此引导「先推送」而不是报「同步失败」。没有 reason 的失败按 message 原样展示。
   */
  reason?: 'remote-empty';
}
/** 单条可确认的差异项（由 ImportPlan.item 投影 + 冲突详情）。 */
interface SyncConfirmItem {
  itemId: string;
  adapter: SectionId;
  kind: PlanItemKind;
  description: string;
  /** 变更详情（如插件「当前 1.1 vs 导入 1.6」），与导入恢复向导展示一致 */
  detail?: string;
  severity: 'info' | 'warning' | 'error';
  /** 默认采纳方向；Conflict/MissingSecret 等人工项默认 false */
  defaultAdopt: boolean;
  /** 用户最终决策（缺省 = defaultAdopt） */
  adopt: boolean;
  /** 冲突项内联解决所需详情（仅 Conflict 项非空） */
  conflict?: SyncConflictDetail;
  /** 该项若采用将写入的目标摘要 */
  target?: {
    adapter: SectionId;
    ref: string;
  };
}
/** 冲突项内联解决详情（来源 MergeConflict + 可读 diff）。 */
interface SyncConflictDetail {
  path: string;
  kind: 'key' | 'file' | 'section';
  local?: unknown;
  remote?: unknown;
  ancestor?: unknown;
  diff?: string;
}
/** POST /sync/apply-items 请求体（一键同步第二步：按逐项决策执行导入）。 */
interface ApplyItemsPayload {
  syncSessionId: string;
  /** 每项的最终采纳决策（未列出项视为 adopt=false） */
  adoptions: SyncItemAdoption[];
  /**
   * 会话格式处置（T1）。一键同步当前恒传 `guide`（确认页尚无三选一控件；服务端已按
   * `abort`/`skip`/`guide` 三态校验）。缺省（不传）由宿主按插件配置项 → abort 决定。
   */
  sessionFormatDisposition?: SessionFormatDisposition;
  /**
   * 任一项失败时是否整体回滚（需求 2；缺省 true = 旧宿主行为）。
   * false ⇒ 分区级部分落地：干净落地的分区照常上行，`applied` 只含它们、其余进 `unlandedSections`。
   */
  rollbackOnError?: boolean;
}
/** 单条采纳决策。 */
interface SyncItemAdoption {
  itemId: string;
  adopt: boolean;
  /** 冲突项解决方案（仅当该项是 Conflict 且 adopt=true 时必须）。
   *  与导入恢复向导一致：keepLocal=保留当前 / useRemote=使用导入；跳过 = adopt=false。 */
  resolution?: 'useRemote' | 'keepLocal';
}
/**
 * `/sync/apply-items` 回传的「引擎跳过项」两形（ADV-3，2026-11）。
 *
 * - 旧宿主 = `string[]`（直接是 itemId）；
 * - 新宿主 = 与 `/sync/apply-merge` 的 `SkippedApplyItem` 同形的对象数组。
 *
 * 现实是：`applyMergePlan` 已回对象数组，`applyItems` 仍是历史字符串形（宿主侧统一留作后续 ——
 * `src/sync/sync-engine.ts` 正卡在体量棘轮上限）。客户端不赌形状，统一在
 * `src/client/sync/apply-skipped.ts` 的 `normalizeApplySkipped()` 归一。
 */
type ApplySkippedWire = string | {
  itemId: string;
  /** 展示串（如 `'plugin'`）；客户端归一不使用（展示 key 不在提示行里） */
  adapter?: string;
  /** 真正所属分区 id（如 `'plugins'`）；可缺 —— 缺了客户端**不补默认值** */
  sectionId?: string;
};
/** POST /sync/apply-items 响应。 */
interface ApplyItemsResponse {
  ok: boolean;
  applied: string[];
  /**
   * 引擎本轮没写入的项（含 no-op）。两形兼容见 `ApplySkippedWire`；
   * 旧宿主失败分支不回该字段 → 可选，缺省按「无跳过项」处理。
   */
  skipped?: ApplySkippedWire[];
  needsRestart: boolean;
  warnings: string[];
  /**
   * issue #176：本轮**保留**了哪些插件、为什么（应用结果里「保留的插件（N）」这一节吃它）。
   * 缺省 = 这一轮没跑插件判据（旧宿主同样不回该字段）⇒ 整节不出现，不渲染成「保留 0 个」。
   */
  pluginRemovalSkipped?: {
    name: string;
    reason: string;
    ancestorVersion?: string;
    localVersion?: string;
  }[];
  /** issue #176：远端删了、本机改过版本 ⇒ 待人工确认的那些（与 kept 同源同轮） */
  pluginRemovalConflicts?: {
    name: string;
    ancestorVersion: string;
    localVersion: string;
  }[];
  /** 应用前快照 id（UI 一键回滚用） */
  restoreId: string;
  /** 任一失败是否整体回滚 */
  rolledBack: boolean;
  /**
   * 需求 2：`rollbackOnError:false` 且本轮**真的写了又失败** —— `applied` 只含干净落地的分区，其余在
   * `unlandedSections` 里、本轮不推基线。缺省 undefined = 整体回滚语义（旧宿主 / 未关回滚）。
   */
  partial?: boolean;
  /** 未落地分区（只有 partial 时出现；与 `applied` 互补） */
  unlandedSections?: string[];
  failed: {
    itemId: string;
    message?: string;
  }[];
  /**
   * 未生效项（issue #56）：`status='warning'` 的计划项 —— 非致命但确实没写进去
   * （典型：插件安装失败，而排在它后面的步骤因此不会执行）。
   * `ok` 不会因它变 false，所以界面必须单独拿这个字段把「部分成功」讲出来。
   * 旧宿主不返回 → undefined（按「无未生效项」处理，不误报）。
   */
  ineffective?: {
    itemId: string;
    adapter: string;
    message?: string;
    /** 失败类别（issue #154）：`'plugin-install'` / `'plugin-update'` / `'plugin-remove'`；缺省 = 适配器没给 */
    category?: string;
    /** 该项真正所属的分区 id（插件项恒为 `'plugins'`；`adapter` 只是展示字符串） */
    sectionId?: string;
  }[];
  /**
   * 「整体回滚是否完整」（诚实性，2026-10）。`rolledBack=true` 只说「触发了整体回滚」，
   * 不代表每一项都补偿成功（典型：原本已存在的凭据值 DSH 不可回读 → 无法自动恢复）。
   * 此时引擎把失败项并入 `warnings`，并置 `rollbackFull=false`；界面据此**不得**
   * 显示成「已整体回滚」，必须列出未恢复项。
   * 旧宿主不返回 → undefined（按旧的「已整体回滚」文案处理，不误报）。
   */
  rollbackFull?: boolean;
  result: unknown;
}
/** POST /sync/rollback 响应：一键回滚的诚实结果（full=false 时 failed 列出未回滚项）。 */
interface SyncRollbackResponse {
  ok: boolean;
  /** 是否**每一项**都补偿成功（false = 部分回滚，配置可能停留在中间状态） */
  full: boolean;
  /**
   * 未回滚项（full=false 时非空）。`reason` = 为什么没能恢复；`manualHint` = 人工怎么补
   * （如「请重新补录该凭据」）。旧宿主不返回 → undefined（按「无未回滚项」处理）。
   */
  failed?: SyncRollbackFailedItem[];
  /** 同步历史写入失败（回滚本身已完成；仅提示） */
  historyWriteError?: string;
}
/** 单条未回滚项。 */
interface SyncRollbackFailedItem {
  /** 形如 `<adapter>:<ref>` */
  item: string;
  reason: string;
  manualHint?: string;
}
/**
 * 合并冲突成因（对齐宿主 src/sync/merge.ts 的 MergeConflictReason）。
 * 未在本联合里的字符串照样可能从宿主回传 —— 界面侧一律经 merge-view.ts 的
 * mergeReasonKey() 映射，未知值按 both-modified 措辞，**绝不渲染裸枚举**。
 */
type MergeConflictReason = 'both-modified' | 'modify-delete' | 'delete-modify' | 'no-ancestor' | 'binary' | 'format' | 'array' | 'section';
/** 分区级合并决策（'conflict' = 双侧改动重叠，必须由用户裁决）。 */
type MergeSectionDecision = 'useRemote' | 'keepLocal' | 'merge' | 'skip' | 'conflict';
/** 单条冲突的三列预览（已由宿主脱敏/序列化，界面负责截断）。 */
interface MergePreviewConflict {
  /** 冲突位置：JSON 分区是 top-level key；FilesSection 是 relativePath。 */
  path: string;
  kind: 'key' | 'file';
  reason?: MergeConflictReason;
  localPreview: string;
  remotePreview: string;
  ancestorPreview: string;
}
/**
 * 伴随分区（内容寻址分区，当前只有附件）的对象计数 —— **可选前向字段**。
 *
 * 为什么不复用 `autoMerged`：那个数是「自动合并并入的变更点个数」，附件要报的是
 * 「这次会往本机写几个对象」，两者口径不同，混用等于编数字。而且写进去的对象分成两路：
 * 随所选会话带入的（`selected`）与并集从对端带进来、本机会话并不引用的（`union`）——
 * 计划 D7 要求这两句分开报，且 `union` 为 0 时不出现。
 *
 * 每个字段缺省 = 未知：界面此时只说状态、不编数字（见 `merge-view.ts` 的 `companionCountsOf`）。
 */
interface MergePreviewCompanionCounts {
  /** 随所选会话写入的对象数（本机会话白名单内的引用） */
  selected: number;
  /** 并集带入的对端对象数（不被本机会话引用） */
  union: number;
  /** 被剔除 / 未入包的对象数（可选；缺省时界面不报这一句） */
  dropped?: number;
  /** 载荷体积（字节，可选） */
  sizeBytes?: number;
}
/** 单个分区的合并预览。 */
interface MergePreviewSection {
  id: SectionId;
  decision: MergeSectionDecision;
  /** 自动合并并入的变更点数量（仅自动合并成功时有意义） */
  autoMerged?: number;
  conflictCount: number;
  conflicts: MergePreviewConflict[];
  /** 伴随分区的对象计数（宿主当前不回传 ⇒ 缺省；界面只说状态，不编数字） */
  companionCounts?: MergePreviewCompanionCounts;
}
/** 预览摘要（可自动应用 / 待裁决 / 冲突条目 / 无变化）。 */
interface MergePreviewSummary {
  auto: number;
  review: number;
  conflicts: number;
  skipped: number;
}
/** POST /sync/merge-preview 请求体（只读；密码仅内存传输，绝不落盘/落日志）。 */
interface MergePreviewPayload {
  /** 远端快照 id；缺省 = 最新 */
  snapshotId?: string;
  /** 解密密码（仅当远端快照加密时使用；缺省 = 已保存的 DECRYPT 凭据） */
  decryptPassword?: string;
  /** 跨机路径映射（与一键同步同一口径） */
  pathMappings?: PathMapping[];
}
/** POST /sync/merge-preview 响应（只读三方合并结果）。 */
interface MergePreviewResponse {
  ok: boolean;
  snapshotId: string;
  /** 是否存在共同基准快照（false = 退化为两方比较，双侧不一致一律按冲突） */
  hasAncestor: boolean;
  sections: MergePreviewSection[];
  summary: MergePreviewSummary;
  /** 失败/降级原因（仅在 ok=false 等场景出现） */
  message?: string;
  /** 失败的结构化原因（issue 116）：`'remote-empty'` = 远端还没有任何快照 —— 首次同步的正常起点，不是故障。 */
  reason?: 'remote-empty';
}
/** 统一间隔类型。 */
type AutosyncInterval = '5m' | '15m' | '30m' | '60m' | '6h' | '12h' | '24h';
/** 最近一次自动同步执行状态。 */
type AutosyncRunStatus = 'success' | 'skipped' | 'failed' | 'partial';
/** 自动应用的最高风险等级（low = 只自动落低风险分区；medium = plugins/mcp 也自动落盘）。 */
type AutosyncAutoApplyTier = 'low' | 'medium';
/** 双侧都改（真冲突）时的策略（ask = 保留冲突待人工裁决；local = 保留本机并推上去）。 */
type AutosyncConflictPolicy = 'ask' | 'local';
/** GET/POST /sync/autosync 响应：自动同步状态。 */
interface AutosyncStatusResponse {
  enabled: boolean;
  interval: AutosyncInterval;
  /** 真·自动同步：本地改动即时触发（缺省 true；host 读取层已补缺省） */
  realtime?: boolean;
  /** realtime 下的远端轮询间隔（ms；缺省 60000） */
  remoteCheckMs?: number;
  /** 自动应用的最高风险等级（缺省 medium：plugins/mcp 也自动落盘） */
  autoApplyTier?: AutosyncAutoApplyTier;
  /** 双侧都改时的策略（缺省 local：保留本机并推上去） */
  conflictPolicy?: AutosyncConflictPolicy;
  /**
   * 自动应用分区白名单：缺省 undefined = 仍按 `autoApplyTier` 的等级分流（旧行为）；
   * `[]` = 一个都不自动应用（两者语义不同，别把空数组当缺省）。
   */
  autoApplySections?: SectionId[];
  /** 自动应用失败是否整体回滚（缺省 true = 既有行为） */
  rollbackOnError?: boolean;
  /** 尚未落地到本机的分区（host 读 sync-state.json；读不到 = 空数组） */
  unlandedSections?: SectionId[];
  /**
   * issue #178：各分区**连续未落地轮数**（host 读 `sync-state.json` 的 `unlandedRounds`）。
   *
   * **缺省 = 未知**（老 state / 状态读不到）：面板必须按「说不准」处理，绝不回落成 0 ——
   * 0 会被读成「本轮干净」，也就是「跟随远端删除可信」这句谎话。
   */
  unlandedRounds?: Record<string, number>;
  lastRunAt?: string;
  lastCheckStatus?: 'upToDate' | AutosyncRunStatus;
  lastSyncAt?: string;
  lastRunStatus?: AutosyncRunStatus;
  lastRunMessage?: string;
  /**
   * issue #79：本轮跳过的**结构化原因码**（界面按码取字典，绝不渲染裸枚举）。
   * 取值与同步历史的 skipReason 同一套：conflict / mutation-locked / encrypted /
   * unconfigured / upToDate / unchanged。
   */
  lastRunSkipReason?: string;
  /** 跳过涉及的分区数（当前仅 conflict：远端另有 N 个分区待确认） */
  lastRunSkipCount?: number;
  consecutiveFailures: number;
  /** 距上次自动同步已过 ms（host 计算，供 UI 倒计时/立即触发判断） */
  elapsedMs: number;
  lastRunHistoryId?: string;
  /** 连续失败后的下次允许后台重试时刻（ISO-8601 UTC） */
  lastRunNextRetryAt?: string;
}
/** 自动同步执行记录（§3.7 AutosyncHistoryEntry）。 */
interface AutosyncHistoryEntry {
  /** 触发该次运行的同步通道（git / webdav；旧记录缺省 undefined） */
  transport?: SyncTransportType;
  direction: 'pull' | 'push' | 'both';
  status: 'success' | 'skipped' | 'failed' | 'partial';
  /** 跳过原因（冲突项 / 缺失依赖 / Install / 错误 / 无远端 / 网络） */
  skipReason?: string;
  /** 被跳过的冲突分区 id（冲突跳过时列出） */
  conflictedSections?: string[];
  /** 本次自动合并实际写入的分区 */
  appliedSections?: string[];
  /** 本次 push 产生的快照 id */
  pushedSnapshotId?: string;
  /** 本次 pull 来源快照 id */
  pulledSnapshotId?: string;
  error?: string;
  /** 本轮下行的用户可见告警（被保住的脱敏叶子 / 被扣下的叶级冲突） */
  warnings?: string[];
  /** 被保留待裁决的叶级冲突所在分区 */
  heldSections?: string[];
  /** SYN-05：冲突策略被强制降级为 ask */
  forced?: boolean;
  /** SEC-03：配置因安全白名单被拒绝时的原因 */
  configIssue?: string;
  notifiedAt?: string;
  /** 本次触发时的连续失败计数 */
  failureCountAtRun: number;
  createdAt: string;
}
/** 同步历史条目（Host 端返回；kind='autosync' 时 autosync 非空）。 */
interface SyncHistoryEntry {
  id: string;
  createdAt: string;
  kind: 'push' | 'pull' | 'apply' | 'autosync' | 'rollback';
  sectionCount?: number;
  reviewCount?: number;
  /** 快照类条目的触发通道（git / webdav；旧快照缺省 undefined） */
  transport?: string;
  autosync?: AutosyncHistoryEntry;
}
/** GET /sync/history 响应：{ entries }。 */
interface SyncHistoryResponse {
  entries: SyncHistoryEntry[];
}
/** POST /sync/github/start 响应：UI 展示用（device_code 只存宿主，绝不回传） */
interface GithubDeviceFlowStartResponse {
  /** 随机 flowId：后续 poll/cancel 凭它引用宿主侧登记的 device_code */
  flowId: string;
  /** 一次性用户码（用户在 GitHub 授权页输入） */
  userCode: string;
  /** GitHub 授权页 URL（用户浏览器打开） */
  verificationUri: string;
  /** 设备码过期秒数 */
  expiresIn: number;
  /** GitHub 建议轮询间隔秒数 */
  interval: number;
}
/** POST /sync/github/poll 响应状态 */
type GithubPollStatus = 'pending' | 'success' | 'denied' | 'expired' | 'error';
/** POST /sync/github/poll 响应：成功时 token 已由 Host 写入 DSH credentials（值永不回传） */
interface GithubPollResponse {
  status: GithubPollStatus;
  /** pending：下次轮询前应等待的毫秒数 */
  pollDelayMs?: number;
  /** 终止态错误码（GitHub error code） */
  errorCode?: string;
  /** 终止态可展示消息（来自 GitHub error_description / 宿主文案，不含秘密） */
  message?: string;
  /** success 时恒 true（凭据已配置）；便于 UI 直接刷新状态 */
  credentialConfigured?: boolean;
}
/** POST /sync/github/validate 响应：token 是否已配置 + 是否有效（GET /user；
 *  401 → 无效）。只回布尔 + 登录名（非敏感），token 值永不回传浏览器。 */
interface GithubValidateResponse {
  ok: boolean;
  /** token 是否存在于 DSH credentials */
  configured: boolean;
  /** token 是否有效（GitHub GET /user 成功；configured=false 时恒 false） */
  valid: boolean;
  /** GitHub 登录名（valid=true 时；非敏感展示位） */
  login?: string;
}
/** 远程同步浏览器半数据入口（备份与迁移页第 4 个 tab 的注入业务面） */
declare class SyncApi {
  readonly t: UiT;
  /**
   * sync 命名空间的翻译器（SYNC-LOCK-03）。**可选**：未注入时 `suggestedActionKey` 取不到，
   * 出口指引回退到 `hintKey` 白名单（与接线前行为一致；不抛、不渲染裸键）。
   *
   * 为什么不在这里自己构造：`sync.lock.*` / `sync.error.*Hint` 注册在 `SYNC_NS`
   * （`client/index.ts` 的 `ctx.locale.register`），只有 `ctx.locale.bind(SYNC_NS)` 能按当前
   * 语言取到；用 ui 字典反推语言是拿状态标签当数据，已明确否决。
   */
  readonly syncT?: (key: SyncKey) => string;
  constructor(t: UiT, syncT?: (key: SyncKey) => string);
  /** 读取同步状态（配置 / 凭据 / 上次同步时间 / 分区数 / 工作副本自检）。
   *
   * 两个与请求计时无关、只为调用场景服务的开关：
   *  - `timeoutMs`：首页只拿它填一个指标段，等不起同步族默认的 15 分钟档；
   *  - `workDirDetail`：只要「工作副本是否跟随地址」时传 false —— 宿主跳过 ahead / dirty /
   *    remoteSnapshots 那 5 条 git 子进程（Windows 每次约 80 ms，实测端点 730 ms → 170 ms）。
   *    同步页的 WorkDirCard 需要全量，保持缺省（true）。关掉时那三项由宿主如实回 null，
   *    界面显示「未知」，不会被当成 0。 */
  status(opts?: RequestOptions & {
    workDirDetail?: boolean;
  }): Promise<SyncStatusResponse>;
  /**
   * 重建 git 工作副本（issue #79 的自救入口）。
   *
   * - `relink`：只把 origin / push URL 重指向当前配置地址（非破坏性，不碰工作树与本地提交）；
   * - `adopt`：把当前地址的远端历史合并进工作副本（issue #104：换仓库 / 远端历史被重写后两条历史
   *   不相交，pull --ff-only 永远失败）。不改写本地提交、可 `git revert`，冲突由 host 自动 `merge --abort`；
   * - `reclone`：删除工作副本后重新 clone（**丢弃未上行的本地提交**）→ 必须带 `confirm: true`。
   *
   * 写动作：host 侧过 mutation gate（SAFE MODE / 环境锁）。
   */
  workdirReset(payload: {
    mode: 'relink' | 'adopt' | 'reclone';
    confirm?: boolean;
  }): Promise<{
    ok: boolean;
    mode: string;
    workDir: {
      facts: SyncWorkDirFacts;
    };
  }>;
  /**
   * cloud-sync 借鉴项 ②：连通性自检（**只读**）。
   *
   * 失败回 \`ok:false\` 而非抛错 —— 调用方必须按 \`result.ok\` 分流，把失败当**结论**展示，
   * 不要落进 catch（否则「连不上」会被渲染成崩溃）。
   */
  probe(payload: SyncPushPayload): Promise<SyncProbeResult>;
  /**
   * 分区条目清单（复用 /export-preview；**只读**，不写任何内容）。
   *
   * 用途：同步页的「逐会话勾选」需要单元清单（sessions 的每个会话目录 + 其所属工作区），
   * 而清单的权威来源就是导出预览那条路由（adapter.listUnits()）。类型用 type-only 引入 ——
   * 不会把 api.ts 的运行时依赖带进 bundle，也不会与之形成运行时循环。
   */
  exportPreview(only?: SectionId[]): Promise<ExportPreviewResponse>;
  /** 推送：导出 portable 分区 → 提交到私有 Git 仓库 → 更新 sync-state */
  push(payload: SyncPushPayload): Promise<SyncPushReport>;
  /**
   * P0-②：push 前只读预览（「将推送什么」，零写入远端）——body.preview=true 触发。
   *
   * 返回 `SyncPushPreviewView`（不是 engine 的 `SyncPushPreview`）：远端状态读不出时引擎会删掉
   * `remoteSnapshotCount`，缺键必须保成 `undefined`（= 未知），不能被当成 0。
   */
  pushPreview(payload: SyncPushPayload): Promise<SyncPushPreviewView>;
  /**
   * 「拉取即导入」：把远端快照**落地成本机 ZIP**，返回它的路径。
   * 拿到路径后交给导入向导 —— 与从备份文件导入**同一条路径**（可解锁、可选内容、可回滚），
   * 而不是另造一套"直接写配置"的通道。
   * 与 pull 的区别：pull 只回差异预览（临时 ZIP 用完即删）；本方法真的留下一个文件。
   */
  download(payload: SyncPullPayload & {
    name?: string;
  }): Promise<{
    ok: boolean;
    zipPath: string;
    snapshotId: string;
  }>;
  /**
   * 删除**远端**的一份快照（产物库「远端快照 → 删除」，不可恢复）。
   *
   * 只动远端：本机配置与同步基线都不变（宿主 `SyncEngine.deleteSnapshot`）；
   * 远端不存在时同样返回成功（transport 契约：不存在视为成功）。
   */
  deleteSnapshot(payload: SyncPushPayload & {
    snapshotId: string;
  }): Promise<{
    ok: boolean;
    snapshotId: string;
  }>;
  /** GitHub OAuth device flow：发起登录，返回一次性用户码 + 授权页 URL + flowId */
  githubStart(): Promise<GithubDeviceFlowStartResponse>;
  /** GitHub OAuth device flow：凭 flowId 轮询授权结果（成功时 token 已由 Host 写入 credentials） */
  githubPoll(flowId: string): Promise<GithubPollResponse>;
  /** GitHub OAuth device flow：取消（丢弃宿主侧登记，零副作用） */
  githubCancel(flowId: string): Promise<{
    ok: boolean;
  }>;
  /** GitHub token 有效性校验（判定「是否已登录」：token 存在且 GitHub API 接受；
   *  401 → valid:false 引导重新登录；非 401 错误向上抛，UI 兜底不误判登出） */
  githubValidate(): Promise<GithubValidateResponse>;
  /** 同步历史：列出本地祖先快照 + 自动同步执行记录（按 createdAt 倒序合并）。 */
  history(): Promise<SyncHistoryResponse>;
  /** 远端历史快照列表（供「选择历史快照」下拉）。 */
  snapshotsList(payload: SyncPushPayload): Promise<SyncSnapshotsListResponse>;
  /** 一键同步第一步：拉取 → 差异确认会话（items 逐项确认，暂不导入）。 */
  sync(payload: SyncStartPayload): Promise<SyncStartResponse>;
  /** 一键同步第二步：按用户对差异项的逐项决策执行导入。 */
  applyItems(payload: ApplyItemsPayload): Promise<ApplyItemsResponse>;
  /** 取消/清理差异确认会话（丢弃临时 ZIP，零副作用）。 */
  cancel(syncSessionId: string): Promise<{
    ok: boolean;
  }>;
  /** 保存同步分区选择（POST /sync/selection）：模式 + 勾选分区持久化到 Host。
   *  自动同步调度器与手动 push 共用此配置（刷新/重启后仍然生效）。 */
  saveSelection(payload: SyncSelectionPayload): Promise<SyncSelectionPayload>;
  /** 保存同步通道配置（POST /sync/config）：url/username/password（git: repoUrl/token）持久化。
   *  password/token 经 Host 写入 DSH credentials（值永不回传）；返回凭据布尔供 UI 刷新徽章。 */
  saveConfig(payload: SyncPushPayload): Promise<SyncConfigSaveResponse>;
  /** 断开同步通道配置（POST /sync/config 带 clear:true）：删除该通道的配置、凭据（token / 口令 /
   *  加密·解密密码）与自动同步开关。用户要求：配置过的通道必须能删掉，否则一条打不通的通道
   *  会永久占位，产物库远端源与自动同步只能一直报读取失败。**只解除本机绑定**，远端数据不动。 */
  clearChannel(channel: SyncTransportType): Promise<SyncChannelClearResponse>;
  /** 保存插件 UI 偏好（POST /sync/ui-prefs）：当前为上次选择的同步通道（ui-prefs.json，
   *  随 self 分区进导出备份）。纯偏好无 secret；失败由调用方静默降级（localStorage 兜底）。 */
  saveUiPrefs(payload: {
    lastSyncChannel?: SyncTransportType;
  }): Promise<{
    ok: boolean;
    lastSyncChannel?: SyncTransportType;
  }>;
  /** 一键回滚：按 restoreId 调用 backup→rollback（full=false 时 failed 列出未回滚项与人工提示） */
  rollback(payload: {
    restoreId: string;
  }): Promise<SyncRollbackResponse>;
  /**
   * T-ui-merge：远程合并**只读**预览（三方合并 + 冲突清单 + 摘要），零写入。
   *
   * 与 /sync/sync 的区别：这里不做导入计划、不登记同步会话，只回答「远端与本地差在哪、
   * 哪些分区需要我裁决」；密码只在请求体内传输（宿主绝不回传/落日志）。
   */
  mergePreview(payload?: MergePreviewPayload): Promise<MergePreviewResponse>;
}
/** String/symbol keyed dictionary type. */
type Dict<T = any, K extends string | symbol = string> = { [key in K]: T; };
/** Wrap a value in `Promise`, preserving the resolved type of existing promises. */
type Promisify<T> = Promise<T extends Promise<infer S> ? S : T>;
/** Accept a value or promise unless the value type is already promise-like. */
type Awaitable<T> = [T] extends [Promise<unknown>] ? T : T | Promise<T>;
/** The Standard Typed interface. This is a base type extended by other specs. */
interface StandardTypedV1<Input = unknown, Output = Input> {
  /** The Standard properties. */
  readonly "~standard": StandardTypedV1.Props<Input, Output>;
}
declare namespace StandardTypedV1 {
  /** The Standard Typed properties interface. */
  interface Props<Input = unknown, Output = Input> {
    /** The version number of the standard. */
    readonly version: 1;
    /** The vendor name of the schema library. */
    readonly vendor: string;
    /** Inferred types associated with the schema. */
    readonly types?: Types<Input, Output> | undefined;
  }
  /** The Standard Typed types interface. */
  interface Types<Input = unknown, Output = Input> {
    /** The input type of the schema. */
    readonly input: Input;
    /** The output type of the schema. */
    readonly output: Output;
  }
  /** Infers the input type of a Standard Typed. */
  type InferInput<Schema extends StandardTypedV1> = NonNullable<Schema["~standard"]["types"]>["input"];
  /** Infers the output type of a Standard Typed. */
  type InferOutput<Schema extends StandardTypedV1> = NonNullable<Schema["~standard"]["types"]>["output"];
}
/** The Standard Schema interface. */
interface StandardSchemaV1<Input = unknown, Output = Input> {
  /** The Standard Schema properties. */
  readonly "~standard": StandardSchemaV1.Props<Input, Output>;
}
declare namespace StandardSchemaV1 {
  /** The Standard Schema properties interface. */
  interface Props<Input = unknown, Output = Input> extends StandardTypedV1.Props<Input, Output> {
    /** Validates unknown input values. */
    readonly validate: (value: unknown, options?: StandardSchemaV1.Options | undefined) => Result<Output> | Promise<Result<Output>>;
  }
  /** The result interface of the validate function. */
  type Result<Output> = SuccessResult<Output> | FailureResult;
  /** The result interface if validation succeeds. */
  interface SuccessResult<Output> {
    /** The typed output value. */
    readonly value: Output;
    /** A falsy value for `issues` indicates success. */
    readonly issues?: undefined;
  }
  interface Options {
    /** Explicit support for additional vendor-specific parameters, if needed. */
    readonly libraryOptions?: Record<string, unknown> | undefined;
  }
  /** The result interface if validation fails. */
  interface FailureResult {
    /** The issues of failed validation. */
    readonly issues: ReadonlyArray<Issue>;
  }
  /** The issue interface of the failure output. */
  interface Issue {
    /** The error message of the issue. */
    readonly message: string;
    /** The path of the issue, if any. */
    readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
  }
  /** The path segment interface of the issue. */
  interface PathSegment {
    /** The key representing a path segment. */
    readonly key: PropertyKey;
  }
  /** The Standard types interface. */
  interface Types<Input = unknown, Output = Input> extends StandardTypedV1.Types<Input, Output> {}
  /** Infers the input type of a Standard. */
  type InferInput<Schema extends StandardTypedV1> = StandardTypedV1.InferInput<Schema>;
  /** Infers the output type of a Standard. */
  type InferOutput<Schema extends StandardTypedV1> = StandardTypedV1.InferOutput<Schema>;
}
/**
 * Base class for services that expose a named API on `ctx`.
 *
 * Subclasses call `super(ctx, name)` from their constructor. The service is
 * registered immediately and is automatically removed with the owning fiber.
 */
declare abstract class Service$1<out T = never> {
  protected ctx: Context;
  /** Symbol key of an instance method run after construction (class plugins). */
  static readonly init: unique symbol;
  /** Symbol key of the availability predicate passed to `ctx.provide()`. */
  static readonly check: unique symbol;
  /** Symbol key of the call body making a service callable (e.g. `ctx.logger()`). */
  static readonly invoke: unique symbol;
  /** Symbol key of the phantom intercept-metadata type parameter. */
  static readonly metadata: unique symbol;
  /** Symbol key of the helper deriving an extended service instance. */
  static readonly extend: unique symbol;
  /** Symbol key of the tracker metadata used for context tracing. */
  static readonly tracker: unique symbol;
  /** Symbol key of the intercept-metadata merge hook below. */
  static readonly mergeIntercept: unique symbol;
  /** Symbol key of the intercept-metadata resolution helper below. */
  static readonly resolveIntercept: unique symbol;
  [symbols.metadata]: T;
  /** The service name this instance is registered under. */
  name: string;
  /**
   * Register this instance as `name` in the current context.
   *
   * Calls `ctx.reflect.provide(name, this, this[Service.check])`, so the
   * service is unregistered automatically when the owning fiber unloads.
   * Services with a `[Service.invoke]` body return a callable instance.
   *
   * @param ctx — the context to register in (stored as `this.ctx`).
   * @param name — the service name; defaults to the static `provide` field.
   */
  constructor(ctx: Context, name: string);
  protected [symbols.filter](ctx: Context): boolean;
  protected [symbols.extend](props?: any): any;
  /**
   * Merge intercept metadata values, lowest precedence first.
   *
   * Override to customize merging; the default is a shallow `Object.assign`.
   *
   * @param values — the metadata values in increasing precedence.
   * @returns the merged metadata.
   */
  [symbols.mergeIntercept](...values: T[]): T;
  /**
   * Resolve the intercept metadata visible to the current caller.
   *
   * The metadata injected by the fiber that admits the access applies first,
   * then intercepts added by ancestor contexts, closest to the root first.
   * The values are combined with `[Service.mergeIntercept]`.
   *
   * @returns the merged metadata.
   */
  [symbols.resolveIntercept](): T;
  static [Symbol.hasInstance](instance: any): boolean;
}
/** Ordered collection of disposable values with O(1) deletion by value. */
declare class DisposableList<T extends WeakKey> {
  private sn;
  private map;
  private weak;
  get length(): number;
  push(value: T): () => boolean;
  delete(value: T): boolean;
  clear(): T[];
  [Symbol.iterator](): MapIterator<T>;
}
/** Shared symbols used to avoid public property-name collisions. */
declare const symbols: {
  shadow: symbol;
  caller: symbol;
  receiver: symbol;
  original: symbol;
  decorator: symbol;
  initHooks: symbol;
  checkProto: symbol;
  root: typeof Context.root;
  effect: typeof Context.effect;
  filter: typeof Context.filter;
  isolate: typeof Context.isolate;
  intercept: typeof Context.intercept;
  init: typeof Service$1.init;
  check: typeof Service$1.check;
  invoke: typeof Service$1.invoke;
  metadata: typeof Service$1.metadata;
  extend: typeof Service$1.extend;
  tracker: typeof Service$1.tracker;
  mergeIntercept: typeof Service$1.mergeIntercept;
  resolveIntercept: typeof Service$1.resolveIntercept;
};
/**
 * Service dependency declaration accepted by plugins and the `@Inject`
 * decorator.
 *
 * Array form requests services without intercept config. Object form maps each
 * service name to optional intercept config for the plugin context.
 */
type Inject<M = Dict> = (keyof M)[] | { [K in keyof M]?: M[K]; };
/** Context keys that correspond to services with typed intercept config. */
type InjectKey = keyof { [K in keyof Context & string as Context[K] extends {
  [symbols.metadata]: any;
} ? K : never]: any; };
/**
 * Decorator for declaring service dependencies on classes or class methods.
 *
 * On classes it contributes to the plugin's static `inject` map. On methods it
 * delays the method call until the declared services are available.
 */
/**
 * @param name — the required service name.
 * @param config — optional intercept metadata injected for that service.
 * @returns the class or method decorator.
 */
declare function Inject<K extends InjectKey>(name: K, config?: Context[K] extends {
  [symbols.metadata]: infer T;
} ? T : never): (value: any, decorator: ClassDecoratorContext<any> | ClassMethodDecoratorContext<any>) => void;
/** Utilities for normalizing plugin dependency declarations. */
declare namespace Inject {
  /**
   * Convert array/object/class-inherited inject metadata into a plain map.
   *
   * @param inject — the declaration to normalize; `null`/`undefined` add nothing.
   * @param result — the map to fill (service name → intercept config or `null`).
   * @returns `result`.
   */
  function resolve(inject: Inject | null | undefined, result?: Dict): Dict;
}
/** Supported plugin entrypoint shapes. */
type Plugin<T = any> = Plugin.Function<T> | Plugin.Constructor<T> | Plugin.Object<T>;
/** Types associated with plugin entrypoints and runtime records. */
declare namespace Plugin {
  /** Shared metadata understood by the plugin registry and related tooling. */
  interface Base<T = any> {
    /** Display name used for fiber diagnostics and logger names. */
    name?: string;
    /** Standard-schema validator applied to config before the plugin starts. */
    Config?: StandardSchemaV1<any, T>;
    /** Services the plugin requires; it only loads while all are available. */
    inject?: Inject;
    /** Service name(s) the plugin provides (read by `Service` and by loaders). */
    provide?: string | string[];
    /** Service names whose intercept config the plugin declares it consumes. */
    intercept?: Dict<boolean>;
  }
  interface Transform<S, T> {
    /** Marks the transform object as a schema/config transform. */
    schema?: true;
    /** Convert user-facing config to runtime config. */
    Config: (config: S) => T;
  }
  /** Function plugin called with `(ctx, config)`. */
  interface Function<T = any> extends Base<T> {
    (ctx: Context, config: T): any;
  }
  /** Class plugin constructed with `(ctx, config)`. */
  interface Constructor<T = any> extends Base<T> {
    new (ctx: Context, config: T): any;
  }
  /** Object plugin with an `apply(ctx, config)` method. */
  interface Object<T = any> extends Base<T> {
    apply(ctx: Context, config: T): any;
  }
  /** Mutable registry record shared by all fibers of one plugin callback. */
  interface Runtime {
    /** Display name copied from the first registered plugin shape. */
    name?: string;
    /** Every live fiber of this plugin (one per `ctx.plugin()` call). */
    fibers: DisposableList<Fiber>;
    /** The executable entrypoint all fibers share (registry identity key). */
    callback: globalThis.Function;
    /** Standard-schema validator applied to each fiber's config. */
    Config?: StandardSchemaV1;
  }
}
type Spread<T> = undefined extends T ? [config?: T] : [config: T];
type GetPluginParameters<P> = P extends ((ctx: Context, ...args: infer R) => any) ? R : P extends (new (ctx: Context, ...args: infer R) => any) ? R : P extends {
  apply(ctx: Context, ...args: infer R): any;
} ? R : never;
type GetPluginConfig<P> = P extends Plugin.Transform<infer S, any> ? S : GetPluginParameters<P>[0];
declare module './context.ts' {
  interface Context {
    /**
     * Run a callback once the requested services are available.
     *
     * Shorthand for `ctx.plugin({ inject, apply: callback })`: the callback
     * is unloaded and re-run whenever a required service changes.
     *
     * @param deps — required services, as an array or a name → config map.
     * @param callback — plugin body called with `(ctx, config)`.
     * @returns the fiber; awaiting it settles once loading finished.
     */
    inject(deps: Inject, callback: Plugin.Function<void>): Fiber & PromiseLike<Fiber>;
    /**
     * Load a plugin in the current context.
     *
     * @param plugin — a function, class, or `{ apply }` object plugin.
     * @param args — the plugin config, validated against its `Config` schema.
     * @returns the fiber; awaiting it settles once loading finished
     * (rejecting on config or startup errors).
     */
    plugin<P extends Plugin>(plugin: P, ...args: Spread<GetPluginConfig<P>>): Fiber & PromiseLike<Fiber>;
  }
}
/**
 * Plugin registry installed as `ctx.registry` and mixed into every context.
 *
 * It normalizes plugin shapes, tracks plugin runtimes, starts fibers, and
 * exposes map-like inspection over active plugin callbacks.
 */
declare class RegistryService {
  ctx: Context;
  private _counter;
  private _internal;
  constructor(ctx: Context);
  /** Allocate the next fiber uid (increments on every read). */
  get counter(): number;
  /** Number of registered plugin runtimes. */
  get size(): number;
  /**
   * Resolve a supported plugin shape to its executable callback.
   *
   * @param plugin — a function, class, or `{ apply }` object plugin.
   * @returns the callback identifying the plugin, or `undefined` if invalid.
   */
  resolve(plugin: Plugin): Function | undefined;
  /**
   * Look up the runtime record for a plugin.
   *
   * @param plugin — any supported plugin shape.
   * @returns the runtime, or `undefined` when the plugin is not registered.
   */
  get(plugin: Plugin): Plugin.Runtime | undefined;
  /**
   * Check whether a plugin has a registered runtime.
   *
   * @param plugin — any supported plugin shape.
   * @returns `true` when at least one fiber of the plugin exists.
   */
  has(plugin: Plugin): boolean;
  /**
   * Dispose every running fiber for a plugin and remove its runtime record.
   *
   * @param plugin — any supported plugin shape.
   * @returns the removed runtime, or `undefined` when none was registered.
   */
  delete(plugin: Plugin): Plugin.Runtime | undefined;
  /** Iterate the registered plugin callbacks. */
  keys(): MapIterator<Function>;
  /** Iterate the registered plugin runtimes. */
  values(): MapIterator<Plugin.Runtime>;
  /** Iterate `[callback, runtime]` pairs. */
  entries(): MapIterator<[Function, Plugin.Runtime]>;
  /**
   * Visit every registered runtime.
   *
   * @param callback — receives each runtime and its identifying callback.
   */
  forEach(callback: (value: Plugin.Runtime, key: Function) => void): void;
  /**
   * Start a callback once the requested dependencies are available.
   *
   * @param inject — required services, as an array or a name → config map.
   * @param callback — plugin body called with `(ctx, config)`.
   * @returns the fiber; awaiting it settles once loading finished.
   */
  inject(inject: Inject, callback: Plugin.Function<void>): Fiber & PromiseLike<Fiber>;
  /**
   * Start a plugin in the current context and return its fiber.
   *
   * Creates (or reuses) the plugin's runtime record, then starts a new fiber
   * under the current context. Throws if `plugin` is not a supported shape or
   * if the current fiber is already disposed.
   *
   * @param plugin — a function, class, or `{ apply }` object plugin.
   * @param config — the plugin config, validated against its `Config` schema.
   * @param getOuterStack — captures the caller stack for effect diagnostics.
   * @returns the fiber; awaiting it settles once loading finished.
   */
  plugin(plugin: Plugin, config?: any, getOuterStack?: () => string[]): Fiber & PromiseLike<Fiber>;
}
declare module './context.ts' {
  interface Context {
    /**
     * Read a service from the store without the inject requirement.
     *
     * @param name — the service name.
     * @param strict — when `true` (default), only return implementations
     * whose providing fiber is currently active.
     * @returns the service value, or `undefined` when not (yet) provided.
     */
    get<K extends string & keyof this>(name: K, strict?: boolean): undefined | this[K];
    /** Same as above for service names outside the typed `Context` surface. */
    get(name: string, strict?: boolean): any;
    /**
     * Overwrite a provided service's value.
     *
     * Only the fiber that provided the service may set it; setting an
     * unprovided name throws.
     *
     * @param name — the service name.
     * @param value — the new service value.
     */
    set<K extends string & keyof this>(name: K, value: undefined | this[K]): void;
    /** Same as above for service names outside the typed `Context` surface. */
    set(name: string, value: any): void;
    /**
     * Register a service implementation owned by the current fiber.
     *
     * The service becomes visible to dependents in the same isolation scope
     * once the fiber is active; it is unregistered (waking dependents) when
     * the returned disposer runs or the fiber unloads. Throws if the name is
     * already provided in this scope or declared as an accessor.
     *
     * @param name — the service name.
     * @param value — the service value.
     * @returns a disposer that unregisters the service.
     */
    provide<K extends string & keyof this>(name: K, value: undefined | this[K]): () => void;
    /** Same as above for service names outside the typed `Context` surface. */
    provide(name: string, value?: any): () => void;
    /**
     * Define a computed context property backed by get/set hooks.
     *
     * The accessor is removed when the current fiber unloads. Throws if the
     * name is already declared.
     *
     * @param name — the context property name.
     * @param options — the `get` hook and optional `set` hook.
     */
    accessor(name: string, options: Omit<Property.Accessor, 'type'>): void;
    /**
     * Expose selected members of a service directly on `ctx`.
     *
     * Each mixed-in key becomes an accessor that forwards to the service
     * (binding methods to it), so e.g. `ctx.on` forwards to `ctx.events.on`.
     * Mixins are removed when the current fiber unloads.
     *
     * @param name — the context property holding the source service.
     * @param mixins — keys to forward, or a source-key → ctx-key map.
     */
    mixin<K extends string & keyof this>(name: K, mixins: (keyof this & keyof this[K])[] | Dict<string>): void;
    /** Same as above with a source object instead of a context property name. */
    mixin<T extends {}>(source: T, mixins: (keyof this & keyof T)[] | Dict<string>): void;
  }
}
/** Context property definition known by the reflection service. */
type Property = Property.Service | Property.Accessor;
/** Property definition variants understood by `ReflectService`. */
declare namespace Property {
  /** Service property backed by a provided implementation. */
  interface Service {
    /** Discriminator. */
    type: 'service';
  }
  /** Computed context property backed by custom get/set hooks. */
  interface Accessor {
    /** Discriminator. */
    type: 'accessor';
    /** Compute the property value; throwing `error`, a stack-less placeholder, makes the access throw a native `Error` with its message and the caller stack. */
    get: (this: Context, receiver: any, error: Error) => any;
    /** Optional setter; return `false` to reject the write. Throwing `error`, the same placeholder as `get` receives, throws a native `Error` at the caller. */
    set?: (this: Context, value: any, receiver: any, error: Error) => boolean;
  }
}
/** Concrete service implementation record stored in the root reflect service. */
interface Impl {
  /** Unique identity of this provision. */
  uid: number;
  /** The service name. */
  name: string;
  /** The providing context, including its service isolation. */
  ctx: Context;
  /** Fibers retaining this implementation until their teardown finishes. */
  dependents: Set<Fiber>;
  /** Wake a provision disposer after its final dependent unloads. */
  release?: () => void;
  /** The current service value. */
  value?: any;
  /** Optional availability predicate consulted before dependents may load. */
  check?: () => boolean;
  isolate: symbol;
}
/**
 * Reflection and service-resolution layer installed as `ctx.reflect`.
 *
 * This service powers the context proxy, service registration, accessors, and
 * the mixins that expose core service methods directly on `ctx`.
 */
declare class ReflectService {
  ctx: Context;
  /** Proxy traps implementing service resolution for every context object. */
  static handler: ProxyHandler<Context>;
  /** Service implementations, keyed by isolation label. */
  store: Dict<Impl, symbol>;
  /** Declared context properties (services and accessors), by name. */
  props: Dict<Property>;
  private _implCounter;
  constructor(ctx: Context);
  /**
   * Read a service from the store without the inject requirement.
   *
   * @param name — the service name.
   * @param strict — when `true`, only return implementations whose providing
   * fiber is currently active.
   * @returns the service value, or `undefined` when not (yet) provided.
   */
  get(name: string, strict?: boolean): any;
  _getImpl(name: string, strict?: boolean): Impl | undefined;
  /**
   * Overwrite a provided service's value.
   *
   * @param name — the service name.
   * @param value — the new service value.
   * @param error — the context proxy's stack-less access-failure placeholder; unused.
   * @returns `true` on success.
   * @throws when `name` was never provided, or was provided by another fiber.
   */
  set(name: string, value: any, error?: Error): boolean;
  /**
   * Register a service implementation owned by the current fiber.
   *
   * See the `ctx.provide()` overload above for the full contract.
   *
   * @param name — the service name.
   * @param value — the service value.
   * @param check — optional availability predicate for dependents.
   * @returns a disposer that unregisters the service.
   */
  provide(name: string, value?: any, check?: () => boolean): Disposable<Promise<void>>;
  /**
   * Re-evaluate every fiber that requires one of the given services.
   *
   * @param names — the service names that changed.
   * @param filter — restricts notification to matching isolation scopes.
   */
  notify(names: string[], filter?: (ctx: Context, name: string) => boolean): void;
  /**
   * Define a computed context property backed by get/set hooks.
   *
   * @param name — the context property name.
   * @param options — the `get` hook and optional `set` hook.
   * @returns a disposer that removes the accessor.
   */
  accessor(name: string, options: Omit<Property.Accessor, 'type'>): Disposable<Promise<void>>;
  /**
   * Expose selected members of a service directly on `ctx`.
   *
   * See the `ctx.mixin()` overload above for the full contract.
   *
   * @param source — a context property name or a source object.
   * @param mixins — keys to forward, or a source-key → ctx-key map.
   * @returns a disposer that removes all created accessors.
   */
  mixin(source: any, mixins: string[] | Dict<string>): Disposable<Promise<void>>;
  /**
   * Attach this context's tracing wrapper to a value.
   *
   * @param value — the value to wrap.
   * @returns the traceable wrapper (or the value itself when not applicable).
   */
  trace<T>(value: T): T;
  /**
   * Wrap a callback so calls trace `this` and arguments to this context.
   *
   * @param callback — the function to wrap.
   * @returns a proxy delegating to `callback` with traced values.
   */
  bind<T extends Function>(callback: T): T;
}
declare module './context.ts' {
  interface Context extends Pick<Fiber, 'effect'> {
    /** The fiber (plugin runtime instance) that owns this context. */
    fiber: Fiber;
  }
}
interface AsyncDisposable<T extends Awaitable<void> = Awaitable<void>> extends PromiseLike<() => T> {
  (): T;
}
/**
 * Function returned by an effect to release resources during disposal.
 *
 * Disposers run in reverse registration order when the owning fiber unloads;
 * they may be async, in which case unloading awaits them.
 */
type Disposable<T = any> = () => T;
/**
 * Effect body result accepted by `ctx.effect()` and plugin startup.
 *
 * Either a single disposer, a promise of one, or a (possibly async) iterable
 * yielding several — generator effects register each yielded disposer as it
 * is produced.
 */
type Effect<T = any> = SyncEffect<T> | AsyncEffect<T>;
type SyncEffect<T = any> = Disposable<T> | Iterable<Disposable<T>, void, void>;
type AsyncEffect<T = any> = Promise<Disposable<T>> | AsyncIterable<Disposable<T>, void, void>;
/** Tree node used to expose nested effect labels for diagnostics. */
interface EffectMeta {
  /** Human-readable effect label, e.g. `ctx.on("event")` or `ctx.provide("name")`. */
  label: string;
  /** Metadata of nested effects registered while this effect ran. */
  children: EffectMeta[];
}
/**
 * Lifecycle state for one plugin fiber.
 *
 * `PENDING` — waiting for required services; `LOADING` — the plugin callback
 * is running; `ACTIVE` — loaded and providing; `FAILED` — the callback or its
 * config threw; `UNLOADING` — disposers are running; `DISPOSED` — the fiber
 * was removed and cannot restart.
 */
declare const enum FiberState {
  PENDING = 0,
  LOADING = 1,
  ACTIVE = 2,
  FAILED = 3,
  DISPOSED = 4,
  UNLOADING = 5
}
/**
 * Runtime instance of one plugin application.
 *
 * A fiber tracks dependency state, raw and effective config, lifecycle effects, and
 * cleanup for the plugin context returned by `ctx.plugin()`.
 */
declare class Fiber {
  parent: Context;
  inject: Dict<any>;
  runtime: Plugin.Runtime | null;
  /** Unique id within the registry; 0 for the root fiber, `null` once disposed. */
  uid: number | null;
  /** The context this fiber's plugin runs in (extends the parent context). */
  readonly ctx: Context;
  /** Raw plugin input retained for the next activation. */
  config: any;
  /** Current lifecycle state; transitions emit `internal/status`. */
  state: FiberState;
  /** Dispose this fiber: unload the plugin, then settle once cleanup finished. */
  readonly dispose: () => Promise<void>;
  /** Required implementations retained through dependent teardown. */
  committed: Readonly<Dict<Impl>> | undefined;
  /** Service implementations owned by this fiber, including isolated provisions. */
  readonly provisions: Set<Impl>;
  /** The in-flight load/unload transition, if one is currently running. */
  inertia: Promise<void> | undefined;
  readonly _hooks: Dict<DisposableList<Function>>;
  readonly _disposables: DisposableList<Disposable<any>>;
  protected context: Context;
  private _error;
  private _revision;
  private _configRevision;
  private _effectiveConfig;
  private _runner;
  private _store;
  private _release;
  /**
   * Create a fiber. Plugin authors normally obtain fibers from `ctx.plugin()`
   * rather than constructing them directly.
   *
   * @param parent — the context the plugin was loaded from.
   * @param config — raw config, validated against the runtime's schema.
   * @param inject — resolved dependency map (service name → intercept config).
   * @param runtime — the shared plugin runtime, or `null` for the root fiber.
   * @param getOuterStack — captures the caller stack for effect diagnostics.
   */
  constructor(parent: Context, config: any, inject: Dict<any>, runtime: Plugin.Runtime | null, getOuterStack: () => string[]);
  /** The plugin's display name, inherited from the nearest named ancestor, else `'root'`. */
  get name(): string;
  /**
   * Throw if the fiber has already been disposed.
   *
   * @returns nothing when the fiber is still active.
   * @throws {CordisError} `INACTIVE_EFFECT` when the fiber's uid has been cleared.
   */
  assertActive(): void;
  private _execute;
  /**
   * Register a cleanup-aware effect on this fiber.
   *
   * `execute` runs immediately; the disposers it produces are collected and
   * run (in reverse order) either when the returned disposer is called or
   * when the fiber unloads, whichever comes first. Calling the disposer twice
   * is a no-op. Throws `CordisError('INACTIVE_EFFECT')` if the fiber is
   * already disposed, and `TypeError` if `execute` returns an invalid shape.
   *
   * @param execute — the effect body; see {@link Effect} for accepted shapes.
   * @param label — effect label shown in `getEffects()` diagnostics.
   * @returns a disposer that tears the effect down and settles once done.
   */
  effect(execute: () => SyncEffect, label?: string): Disposable<Promise<void>>;
  /** Same as above for async effects; the disposer is also awaitable. */
  effect(execute: () => Effect, label?: string): AsyncDisposable<Promise<void>>;
  /**
   * Return metadata for currently registered effects.
   *
   * @returns one {@link EffectMeta} tree per labeled live effect.
   */
  getEffects(): EffectMeta[];
  private _getState;
  private _updateState;
  _checkImpl(name: string): boolean | undefined;
  _refresh(): void;
  private _setEpoch;
  /** Raw input retained for the next activation, without evaluating expressions or validating it. */
  get rawConfig(): unknown;
  /** Retain raw input without changing the running config or triggering an update. */
  set rawConfig(config: unknown);
  /**
   * The object passed to plugin activation or the latest successful update that retained the instance.
   * Candidate resolution does not publish it; volatile updates retain its references.
   * Undefined before activation and readable after unload; callers requiring a live instance check `state`.
   */
  get effectiveConfig(): unknown;
  /**
   * Evaluate and validate a candidate using this fiber's `internal/config` hooks and runtime schema.
   * Does not publish the result, replace raw input, or commit running volatile references.
   * Required injections must be available when a hook uses them.
   * @param config Raw candidate input.
   * @returns The candidate's resolved config, retaining the schema's result identity.
   * @throws {ValidationError} when the runtime schema rejects the candidate; hook errors propagate.
   */
  resolveConfig(config: unknown): unknown;
  private _reload;
  private _unload;
  /**
   * Wait for current lifecycle work and rethrow startup errors.
   *
   * @returns this fiber, once it has settled into a stable state.
   * @throws the config-validation or plugin-startup error, if any.
   */
  await(): Promise<this>;
  /**
   * Dispose and immediately reload this plugin with its current config.
   *
   * @returns a promise resolving once the reload settled.
   * @throws {CordisError} `INACTIVE_EFFECT` when the fiber is already disposed.
   */
  restart(): Promise<void>;
  /**
   * Resolve a candidate, retain its raw config and apply it through the update waterfall.
   * @param config Raw config; pending fibers defer resolution until activation.
   * @param noSave Suppress the persistence notification when true.
   * @returns The awaited update/restart result, or undefined when a synchronous listener handles it.
   * @throws {ValidationError} when an active fiber's candidate is invalid.
   */
  update(config: any, noSave?: boolean): Awaitable<void>;
}
/** Extract the parameter tuple from a function type. */
type Parameters$1<F> = F extends ((...args: infer P) => any) ? P : never;
/** Extract the return type from a function type. */
type ReturnType$1<F> = F extends ((...args: any) => infer R) ? R : never;
/** Extract the explicit `this` type from a function type. */
type ThisType<F> = F extends ((this: infer T, ...args: any) => any) ? T : never;
/**
 * Event dispatch strategy used by the event service.
 *
 * `emit` runs synchronous listeners without awaiting them, `parallel` awaits
 * all listeners together, `serial` awaits them in order until one bails,
 * `bail` stops on the first synchronous bail value, and `waterfall` composes
 * listeners around a final `next` callback.
 */
type DispatchMode = 'emit' | 'parallel' | 'serial' | 'bail' | 'waterfall';
declare module './context.ts' {
  interface Context {
    /**
     * Dispatch an event, running all listeners concurrently.
     *
     * @param name — the event name.
     * @param args — arguments passed to every listener.
     * @returns a promise resolving once every listener has settled.
     */
    parallel<K extends keyof Events>(name: K, ...args: Parameters$1<Events[K]>): Promise<void>;
    /** Same as above, with an explicit `this` for listeners (also used for filtering). */
    parallel<K extends keyof Events>(thisArg: NoInfer<ThisType<Events[K]>>, name: K, ...args: Parameters$1<Events[K]>): Promise<void>;
    /**
     * Dispatch an event synchronously, ignoring listener return values.
     *
     * Every listener still registered when its turn comes runs even when one
     * throws; their synchronous errors are thrown together as one
     * `AggregateError` afterwards, and a rejected promise returned by a
     * listener is logged through its logger instead.
     *
     * @param name — the event name.
     * @param args — arguments passed to every listener.
     */
    emit<K extends keyof Events>(name: K, ...args: Parameters$1<Events[K]>): void;
    /** Same as above, with an explicit `this` for listeners (also used for filtering). */
    emit<K extends keyof Events>(thisArg: NoInfer<ThisType<Events[K]>>, name: K, ...args: Parameters$1<Events[K]>): void;
    /**
     * Dispatch an event, awaiting listeners in order until one bails.
     *
     * @param name — the event name.
     * @param args — arguments passed to each listener.
     * @returns the first bail value (non-null, non-false, non-undefined), if any.
     */
    serial<K extends keyof Events>(name: K, ...args: Parameters$1<Events[K]>): Promisify<ReturnType$1<Events[K]>>;
    /** Same as above, with an explicit `this` for listeners (also used for filtering). */
    serial<K extends keyof Events>(thisArg: NoInfer<ThisType<Events[K]>>, name: K, ...args: Parameters$1<Events[K]>): Promisify<ReturnType$1<Events[K]>>;
    /**
     * Dispatch an event, calling listeners in order until one bails.
     *
     * @param name — the event name.
     * @param args — arguments passed to each listener.
     * @returns the first bail value (non-null, non-false, non-undefined), if any.
     */
    bail<K extends keyof Events>(name: K, ...args: Parameters$1<Events[K]>): ReturnType$1<Events[K]>;
    /** Same as above, with an explicit `this` for listeners (also used for filtering). */
    bail<K extends keyof Events>(thisArg: NoInfer<ThisType<Events[K]>>, name: K, ...args: Parameters$1<Events[K]>): ReturnType$1<Events[K]>;
    /**
     * Dispatch an event whose last argument is a `next` continuation.
     *
     * Each listener wraps the rest of the chain: calling `next()` invokes the
     * next listener (finally the built-in behavior); not calling it vetoes.
     *
     * @param name — the event name.
     * @param args — listener arguments; the final one is the innermost `next`.
     * @returns the outermost listener's return value.
     */
    waterfall<K extends keyof Events>(name: K, ...args: Parameters$1<Events[K]>): ReturnType$1<Events[K]>;
    /** Same as above, with an explicit `this` for listeners (also used for filtering). */
    waterfall<K extends keyof Events>(thisArg: NoInfer<ThisType<Events[K]>>, name: K, ...args: Parameters$1<Events[K]>): ReturnType$1<Events[K]>;
    /**
     * Register an event listener owned by the current fiber.
     *
     * @param name — the event name to listen for.
     * @param listener — called with the dispatch arguments.
     * @param options — listener options; a boolean is shorthand for `prepend`.
     * @returns a disposer removing the listener; `true` if it was still registered.
     */
    on<K extends keyof Events>(name: K, listener: Events[K], options?: boolean | EventOptions): () => boolean;
    /**
     * Same as `on()`, but the listener disposes itself after its first call.
     *
     * @param name — the event name to listen for.
     * @param listener — called at most once with the dispatch arguments.
     * @param options — listener options; a boolean is shorthand for `prepend`.
     * @returns a disposer removing the listener; `true` if it was still registered.
     */
    once<K extends keyof Events>(name: K, listener: Events[K], options?: boolean | EventOptions): () => boolean;
  }
}
/** Options accepted by `ctx.on()` and `ctx.once()`. */
interface EventOptions {
  /** Add the listener before existing listeners for the same event. */
  prepend?: boolean;
  /** Receive the event regardless of context filter checks. */
  global?: boolean;
}
/** Registered listener record stored by the event service. */
interface Hook extends EventOptions {
  ctx: Context;
  callback: (...args: any[]) => any;
  /** Set once the listener is unregistered; an active dispatch snapshot skips it. */
  removed?: boolean;
}
/**
 * Event bus installed as `ctx.events` and mixed into every context.
 *
 * The service supports concurrent, synchronous, serial, bail, and waterfall
 * dispatch and automatically disposes listeners with their owning fiber.
 */
declare class EventsService {
  private ctx;
  _hooks: Record<keyof any, Hook[]>;
  constructor(ctx: Context);
  private _resolve;
  /**
   * Resolve bound callbacks using the event's context filter.
   *
   * DSH retains callback enumeration so a caller can contain each observer
   * failure separately. A callback whose listener was unregistered before it
   * is called does not run; in `waterfall` mode it calls `next` instead.
   *
   * @param type Dispatch mode reported to observers.
   * @param args Dispatch arguments, consumed through the event name.
   * @returns Matching callbacks bound to the dispatch receiver.
   */
  dispatch(type: string, args: any[]): ((...args: any[]) => any)[];
  /**
   * Run listeners concurrently and wait for all of them.
   *
   * @param args — optional `this`, the event name, then listener arguments.
   * @returns a promise resolving once every listener has settled.
   */
  parallel(...args: any[]): Promise<void>;
  /**
   * Run listeners synchronously without waiting for returned promises.
   *
   * Every listener runs: a synchronous throw is collected and rethrown as one
   * {@link AggregateError} after the remaining listeners, while a rejected
   * promise returned by a listener is logged through that listener's logger.
   *
   * @param args — optional `this`, the event name, then listener arguments.
   */
  emit(...args: any[]): void;
  /**
   * Run listeners in order, awaiting each, until one returns a bail value.
   *
   * @param args — optional `this`, the event name, then listener arguments.
   * @returns the first bail value (see {@link isBailed}), if any.
   */
  serial(...args: any[]): Promise<any>;
  /**
   * Run listeners synchronously until one returns a bail value.
   *
   * @param args — optional `this`, the event name, then listener arguments.
   * @returns the first bail value (see {@link isBailed}), if any.
   */
  bail(...args: any[]): any;
  /**
   * Compose listeners around the final `next` callback.
   *
   * The last dispatch argument is treated as the innermost `next`. Listeners
   * run outermost-first; a listener that does not call `next()` vetoes the
   * rest of the chain, including the built-in behavior.
   *
   * @param args — optional `this`, the event name, listener arguments, then `next`.
   * @returns the outermost listener's return value.
   */
  waterfall(...args: any[]): any;
  private register;
  private unregister;
  /**
   * Register an event listener owned by the current fiber.
   *
   * The listener is removed automatically when the fiber unloads. Throws
   * `CordisError('INACTIVE_EFFECT')` if the fiber is already disposed.
   *
   * @param name — the event name to listen for.
   * @param listener — called with the dispatch arguments.
   * @param options — listener options; a boolean is shorthand for `prepend`.
   * @returns a disposer removing the listener; `true` if it was still registered.
   */
  on(name: string | symbol, listener: (...args: any) => any, options?: boolean | EventOptions): any;
  /**
   * Register an event listener that disposes itself after the first call.
   *
   * @param name — the event name to listen for.
   * @param listener — called at most once with the dispatch arguments.
   * @param options — listener options; a boolean is shorthand for `prepend`.
   * @returns a disposer removing the listener; `true` if it was still registered.
   */
  once(name: string | symbol, listener: (...args: any) => any, options?: boolean | EventOptions): any;
}
/**
 * Built-in framework events used by core services and extension points.
 *
 * Plugin and status events track fiber lifecycle, service events observe
 * dependency registration, update/get/set/listener events allow core services
 * to intercept runtime operations, and `internal/dispatch` exposes event-bus
 * diagnostics before public events are delivered.
 */
interface Events {
  [key: symbol]: (...args: any[]) => any;
  /** A plugin fiber was created or its uid was cleared on disposal. */
  'internal/plugin'(fiber: Fiber): void;
  /** A fiber changed lifecycle state; receives the fiber and its previous state. */
  'internal/status'(fiber: Fiber, oldValue: FiberState): void;
  /** A service binding was refreshed in the matching isolation scope. */
  'internal/service'(this: Context, name: string, value: any): void;
  /**
   * Apply resolved config; omitting `next()` keeps the current instance.
   * @param resolvedConfig - the evaluated and validated candidate.
   * @param next - restarts the fiber and waits for its lifecycle work.
   * @mode waterfall
   */
  'internal/update'(this: Fiber, resolvedConfig: any, next: () => Awaitable<void>): Awaitable<void>;
  /**
   * Persist original config from a programmatic update, before its lifecycle transition.
   * @param fiber - the updated fiber.
   * @param originalConfig - the raw candidate; omitted when update uses noSave.
   * @mode emit
   */
  'internal/commit'(fiber: Fiber, originalConfig: any): void;
  /**
   * Resolve plugin config after injections are active; candidate resolution does not publish it.
   * @param fiber - the fiber whose candidate is being resolved.
   * @param next - obtains the raw candidate from inner listeners.
   * @mode waterfall
   */
  'internal/config'(fiber: Fiber, next: () => any): any;
  /** Waterfall: a service is being read through the context proxy. */
  'internal/get'(ctx: Context, name: string, error: Error, next: () => any): any;
  /** Waterfall: a service is being written through the context proxy. */
  'internal/set'(ctx: Context, name: string, value: any, error: Error, next: () => boolean): boolean;
  /** Bail: a listener is being registered; a non-null result replaces registration. */
  'internal/listener'(this: Context, name: string, listener: any, prepend: boolean): void;
  /** An event is being dispatched to listeners (fired for non-internal events only). */
  'internal/dispatch'(mode: DispatchMode, name: string | symbol, args: any[], thisArg: any): void;
}
/** Logger method name and severity category. */
type LoggerType = 'error' | 'info' | 'warn' | 'debug';
/** Callable shape for one logger severity method. */
type LoggerMethod = (format: any, ...param: any[]) => void;
/** Formatter used to resolve a printf-style placeholder. */
type Formatter = (value: any, exporter: Exporter, message: Message) => any;
/** Structured log record delivered to exporters. */
interface Message {
  sn: number;
  ts: number;
  name: string;
  type: LoggerType;
  level: number;
  args: any[];
  fiber?: WeakRef<Fiber>;
}
/** Sink that receives structured log messages. */
interface Exporter {
  colors?: number | false;
  maxLength?: number;
  levels?: Record<string, number>;
  formatters?: Record<string, Formatter>;
  export(message: Message): void;
}
/** Options used when creating a named logger facade. */
interface LoggerOptions {
  /** The logger name shown with each message. */
  name: string;
  /** Message fields merged into every record from this logger. */
  meta?: Partial<Message>;
  /** Default maximum level exported when an exporter has no own threshold. */
  level?: number;
}
/** Logger facade identity, inherited message metadata, and optional minimum level. */
interface Logger extends LoggerOptions {}
/** Logger facade severity methods. */
interface Logger extends Record<LoggerType, LoggerMethod> {}
/** Logger facade for one named subsystem. */
declare class Logger {
  private service;
  static color(exporter: Exporter, code: number, value: any, decoration?: string): string;
  static code(name: string, level?: false | number): number;
  static format(exporter: Exporter, message: Message): string;
  constructor(options: LoggerOptions, service: LoggerService);
  private _method;
}
/** Logger service configuration merged from context intercepts. */
declare namespace LoggerService {
  interface Intercept {
    name?: string;
    level?: number;
  }
}
/** Callable `ctx.logger` service shape. */
interface LoggerService extends Record<LoggerType, LoggerMethod> {
  (name?: string): Logger;
}
/**
 * Built-in logging service.
 *
 * Call `ctx.logger()` to create a named logger, or call `ctx.logger.info()`
 * directly to log with the current fiber-derived name.
 */
declare class LoggerService {
  [symbols.metadata]: LoggerService.Intercept;
  bufferSize: number;
  buffer: Message[];
  ctx: Context;
  _snMessage: number;
  _snExporter: number;
  exporters: Map<number, Exporter>;
  constructor(ctx: Context);
  /**
   * Register an exporter and dispose it with the current fiber.
   *
   * @param exporter — the sink that receives structured log messages.
   * @returns a disposer that removes the exporter.
   */
  exporter(exporter: Exporter): Disposable<Promise<void>>;
  [symbols.invoke](name?: string): Logger;
}
/**
 * Public shape of a Cordis context.
 *
 * The concrete `Context` class is proxied at runtime, so this interface is
 * augmented by core services and plugins to describe the properties that may
 * be read from `ctx`.
 */
interface Context {
  /** The root context of the application; every child context shares it. */
  [symbols.root]: this;
  /** Isolation map: service name → scope label. Lookups for a name resolve within its label. */
  [symbols.isolate]: Dict<symbol>;
  /** Intercept map: service name → intercept metadata merged into that service's resolved metadata. */
  [symbols.intercept]: Dict;
  /** Base URL used to resolve relative plugin/module specifiers, if the runtime sets one. */
  baseUrl?: string | undefined;
  /** The event bus. Its methods are also mixed onto `ctx` (`ctx.on`, `ctx.emit`, ...). */
  events: EventsService;
  /** The logging service. Call `ctx.logger(name)` for a named logger. */
  logger: LoggerService;
  /** The reflection layer backing the context proxy (`ctx.get`, `ctx.provide`, ...). */
  reflect: ReflectService;
  /** The plugin registry. Its methods are mixed onto `ctx` (`ctx.plugin`, `ctx.inject`). */
  registry: RegistryService;
}
/**
 * Root and child dependency containers for Cordis plugins.
 *
 * A context is a proxy: normal property reads go through the service resolver,
 * while `extend()`, `isolate()`, and `intercept()` create scoped child
 * contexts without mutating their parent.
 */
declare class Context {
  /** Symbol key of the root context: `ctx[Context.root]` is the application's root context, shared by every child context. */
  static readonly root: unique symbol;
  /** Symbol key under which a disposer exposes its {@link EffectMeta} diagnostics tree. */
  static readonly effect: unique symbol;
  /** Symbol key for a context's listener filter, consulted on every event dispatch. */
  static readonly filter: unique symbol;
  /** Symbol key of the isolation map: `ctx[Context.isolate]` maps each service name to its scope label. */
  static readonly isolate: unique symbol;
  /** Symbol key of the intercept map: `ctx[Context.intercept]` maps each service name to its intercept metadata. */
  static readonly intercept: unique symbol;
  /**
   * Returns true for Cordis context proxies and context prototypes.
   *
   * Works across realms and across multiple copies of cordis, because the
   * brand is keyed by a global symbol rather than by `instanceof`.
   *
   * @param value — the value to test.
   * @returns `true` if `value` is a Cordis context, narrowing its type.
   */
  static is(value: any): value is Context;
  /** Create the root context and install the built-in services. */
  constructor();
  /**
   * Create a child context with extra metadata on top of the current scope.
   *
   * The child prototypally inherits every property of this context; own
   * properties of `meta` shadow the inherited ones. The parent is not mutated.
   *
   * @param meta — own properties (including symbol keys) to define on the child.
   * @returns a child context inheriting from this one.
   */
  extend(meta?: {}): this;
  /**
   * Create a child context with an independent service scope for `name`.
   *
   * Below the returned context, reads and writes of the service `name`
   * resolve against the new label instead of the parent's, so a different
   * implementation can be provided without affecting the parent scope.
   * Passing the same `label` to two `isolate()` calls joins their scopes.
   * The returned context and plugins started below it never fall back to the
   * enclosing plugin's injected `name`, even when `label` equals the parent's
   * label; until a provider in the new scope supplies `name`, reading it throws.
   *
   * @param name — the service name to isolate.
   * @param label — scope label to join; defaults to a fresh unique symbol.
   * @returns a child context whose `name` service resolves in the new scope.
   */
  isolate(name: string, label?: symbol): this;
  /**
   * Add service-specific intercept metadata for plugins started below this
   * context.
   *
   * Plugins loaded under the returned context see `config` merged into the
   * service's resolved intercept metadata (injected metadata first, then
   * ancestor intercepts; see `Service[symbols.resolveIntercept]`). The parent
   * context is not affected.
   *
   * @param name — the service name whose metadata to intercept.
   * @param config — the intercept metadata to merge for that service.
   * @returns a child context carrying the additional intercept entry.
   */
  intercept<K extends InjectKey>(name: K, config: Context[K] extends {
    [symbols.metadata]: infer T;
  } ? T : never): this;
  intercept(name: string, config: any): this;
}
/** 本插件 Client 半的注入业务面：每个 settings.section 注册项都拿到同一个 api 实例 */
interface ConfigManagerSectionInjected {
  api: ConfigManagerApi;
  /** 远程同步 API（同步页使用，主 section 注册时注入） */
  syncApi: SyncApi;
  /** 远程同步 locale（dsh-sync-lite-sync 命名空间，主 section 注册时注入） */
  syncT: import('@deepseek-ai/dsh-client-ui-slots').TranslateNS<'dsh-sync-lite-sync'>;
  /**
   * 客户端展示层翻译器（`src/ui/i18n.ts` 的 UiT）：行内/报告类文案用它，设置页文案用 t。
   * **两本字典键域不同**，同名键（如 library.title）在两边各写一次不算重复。
   */
  uiT: UiT;
}
declare const zh: {
  readonly 'section.label': '备份与迁移';
  readonly 'section.description': '导出 / 导入 / 迁移 DSH 配置（备份不含密钥，加密备份可选）';
  readonly 'section.settings': '设置';
  readonly 'section.ui': 'UI 偏好';
  readonly 'section.providers': 'Provider 与模型';
  readonly 'section.plugins': '插件清单';
  readonly 'section.mcp': 'MCP 服务器';
  readonly 'section.prompts': '提示词';
  readonly 'section.skills': '技能';
  readonly 'section.agentPresets': 'Agent 预设';
  readonly 'section.agentInstructions': '全局指令';
  readonly 'section.workspaces': '工作区';
  readonly 'section.pluginFiles': '插件散落配置';
  readonly 'section.credentialsStatus': '凭据状态';
  readonly 'section.secrets': '密钥';
  readonly 'section.sessions': '历史会话';
  readonly 'section.self': '配置管理器设置';
  readonly 'section.pluginData': '插件数据';
  readonly 'section.pluginAssets': '插件资产';
  readonly 'section.attachments': '会话附件';
  readonly 'section.extras': '附加文件';
  readonly 'section.sharedAgents': '共享 Agents 目录';
  readonly 'view.about': '关于';
  readonly 'about.snippet.environment': '### 环境 / Environment';
  readonly 'about.releaseNotes.rateLimited': 'GitHub API 速率限制（Rate limit exceeded），请稍后再试或直接在 GitHub 上查看。';
  readonly 'about.releaseNotes.fetchFailed': 'GitHub API 请求失败 ({status} {statusText})';
  readonly 'about.releaseNotes.timeout': 'GitHub API 请求超时（{seconds} 秒无响应），请检查网络或代理后重试。';
  readonly 'about.snippet.plugin': '- 插件版本 / Plugin: {version}';
  readonly 'about.snippet.dsh': '- DSH 版本 / DSH: {version}';
  readonly 'about.snippet.platform': '- 平台 / Platform: {platform}';
  readonly 'about.snippet.pluginDir': '- 插件清单目录 / Plugin dir: {dir}';
  readonly 'common.close': '关闭';
  readonly 'common.done': '完成';
  readonly 'common.cancel': '取消';
  readonly 'common.labelSeparator': '：';
  readonly 'common.back': '上一步';
  readonly 'common.next': '下一步';
  readonly 'common.retry': '重试';
  readonly 'common.saveFailed': '浏览器存储写入失败：当前进度仍在本页内存中，刷新会丢失';
  readonly 'common.startedInBackground': '已在后台开始执行，可在「运行中」查看进度';
  readonly 'common.loading': '加载中…';
  readonly 'common.unknownError': '未知错误';
  readonly 'common.parens': '（{text}）';
  readonly 'about.cli.help': '列出全部 CLI 命令与用法（离线可用）';
  readonly 'about.cli.snapshots': '列出本机回滚快照（无需 DSH 运行）';
  readonly 'about.cli.restore': '恢复到导入前状态（离线）';
  readonly 'about.cli.reinstall': '一键重装 DSH（救援）';
  readonly 'common.listSeparator': '、';
  readonly 'toast.copied': '已复制到剪贴板';
  readonly 'toast.copyFailed': '复制失败，请手动选择文本复制';
  readonly 'overview.health.ok': '配置状态良好';
  readonly 'overview.health.noBackup': '尚无任何备份';
  readonly 'overview.health.scheduleFailed': '上次定时备份失败，建议检查备份设置';
  readonly 'overview.health.autosyncFailed': '上次自动同步失败，建议检查同步设置';
  readonly 'overview.health.autosyncPending': '存在待裁决的同步冲突，需要确认';
  readonly 'overview.health.recovery': '存在未解决的恢复事项，需要处理';
  readonly 'overview.health.autoBackupOff': '自动备份已关闭，目前只有手动备份';
  readonly 'overview.health.recoveryAction': '前往「事故恢复」处理';
  readonly 'overview.health.autosyncAction': '前往同步页排查';
  readonly 'overview.health.autosyncPendingAction': '前往同步页裁决冲突';
  readonly 'overview.metric.backups': '备份文件';
  readonly 'overview.metric.snapshots': '安全快照';
  readonly 'overview.metric.schedule': '定时备份';
  readonly 'overview.metric.sync': '远程同步';
  readonly 'overview.metricShort.backups': '备份';
  readonly 'overview.metricShort.snapshots': '快照';
  readonly 'overview.metricShort.schedule': '定时';
  readonly 'overview.metricShort.sync': '同步';
  readonly 'overview.state.on': '开启';
  readonly 'overview.state.off': '关闭';
  readonly 'overview.state.configured': '已配置';
  readonly 'overview.state.unconfigured': '未配置';
  readonly 'overview.meta.lastBackup': '{time}';
  readonly 'overview.meta.noBackup': '尚无记录';
  readonly 'overview.meta.scheduleOn': '{time}';
  readonly 'overview.meta.scheduleOff': '建议开启';
  readonly 'overview.meta.scheduleFail': '上次备份失败';
  readonly 'overview.meta.syncOn': '{time}';
  readonly 'overview.meta.syncOff': '未配置';
  readonly 'overview.meta.autosyncFail': '自动同步失败';
  readonly 'overview.meta.autosyncFailCount': '自动同步连续失败 {count} 次';
  readonly 'overview.meta.autosyncPending': '{n} 个分区待裁决';
  readonly 'overview.meta.syncUnavailable': '读取超时';
  readonly 'overview.meta.never': '从未运行';
  readonly 'overview.time.now': '刚刚';
  readonly 'overview.time.min': '{n} 分钟前';
  readonly 'overview.time.hour': '{n} 小时前';
  readonly 'overview.time.day': '{n} 天前';
  readonly 'overview.quick.backup': '立即备份';
  readonly 'overview.quick.backupDone': '备份完成';
  readonly 'overview.quick.backupSkippedDisabled': '已跳过：定时备份未启用（没有生成任何备份文件）';
  readonly 'overview.quick.backupSkippedRunning': '已跳过：上一次备份仍在运行中';
  readonly 'overview.quick.backupSkippedConflict': '已跳过：另一项任务正在执行（防重）';
  readonly 'overview.quick.backupSkippedLocked': '已跳过：另一个任务正在使用环境锁，稍后重试即可';
  readonly 'overview.quick.backupSkippedLockStale': '已跳过：存在残留环境锁（上次任务异常退出留下，重试与重启都不会自愈）——请到「事故恢复」回收';
  readonly 'overview.quick.backupSkippedLockUnavailable': '已跳过：环境锁暂时不可用（锁目录读写失败或状态未知），请稍后重试并查看宿主日志';
  readonly 'overview.quick.backupSkippedSafeMode': '已跳过：插件处于 SAFE MODE（外部操作失败后自动阻断写入）——请到「事故恢复」处理后重试';
  readonly 'overview.quick.backupSkippedOther': '已跳过：备份服务当前无法执行（详情见宿主日志）';
  readonly 'overview.quick.backupFailed': '备份失败：{message}';
  readonly 'overview.activity.title': '最近活动';
  readonly 'overview.activity.colTime': '时间';
  readonly 'overview.activity.colEvent': '动作';
  readonly 'overview.activity.colDetail': '详情';
  readonly 'overview.activity.colResult': '结果';
  readonly 'overview.activity.empty': '暂无操作记录';
  readonly 'overview.activity.openMerge': '有冲突分区等你裁决：点这一行到同步页处理';
  readonly 'overview.activity.unavailable': '活动记录读取失败（这不是「没有记录」）';
  readonly 'overview.loadFailed': '有 {count} 项数据读取失败：{message} —— 下面的指标可能不完整';
  readonly 'overview.accessMode.title': '当前访问方式不被允许读取本机数据。';
  readonly 'overview.accessMode.origin': '页面地址：{origin}。';
  readonly 'overview.accessMode.hint': '面板只接受本机回环访问，或宿主已信任的地址与已登录会话。改法：用 ssh -L 3080:127.0.0.1:3080 隧道后从 localhost 打开；或以 dsh web --host 127.0.0.1 启动后在本机访问；若本就在可信地址上，重新打开 dsh web 打印的访问链接（会话可能已过期）。';
  readonly 'overview.empty.title': '开始保护你的配置';
  readonly 'overview.empty.step1': '创建第一份备份';
  readonly 'overview.empty.step2': '导出 ZIP 带走';
  readonly 'overview.empty.step3': '新机器导入回来';
  readonly 'overview.kind.import': '导入';
  readonly 'overview.kind.restore': '恢复';
  readonly 'overview.kind.rollback': '回滚';
  readonly 'overview.kind.profile-create': '新建档案';
  readonly 'overview.kind.profile-select': '设置下次启动档案';
  readonly 'overview.kind.profile-switch': '切换配置档案';
  readonly 'overview.kind.profile-delete': '删除配置档案';
  readonly 'overview.kind.profile-rename': '重命名配置档案';
  readonly 'overview.kind.profile-save': '保存配置档案';
  readonly 'overview.kind.profile-import': '导入配置档案';
  readonly 'overview.kind.sync-apply': '同步应用';
  readonly 'overview.kind.autosync': '自动同步';
  readonly 'overview.kind.recovery': '恢复事项';
  readonly 'overview.kind.backup': '定时备份';
  readonly 'overview.kind.backup-manual': '手动备份';
  readonly 'overview.kind.snapshot-delete': '删除快照';
  readonly 'overview.kind.snapshot-prune': '清理快照';
  readonly 'overview.kind.other': '其他操作';
  readonly 'export.encrypt': '加密备份';
  readonly 'export.encryptHint': '用密码加密整个备份文件（AES-256-GCM）。密码仅用于本次加密，不会写入备份或任何配置文件；导入时必须输入该密码才能解锁。';
  readonly 'export.password': '备份加密密码';
  readonly 'export.passwordConfirm': '确认密码';
  readonly 'export.passwordMismatch': '两次输入的密码不一致';
  readonly 'export.passwordRequired': '加密备份必须设置密码';
  readonly 'export.passwordSavedPlaceholder': '已保存（留空即沿用）';
  readonly 'export.clearSavedPassword': '清除已保存密码';
  readonly 'export.includeSecrets': '导出密钥';
  readonly 'export.includeSecretsHint': '把真实密钥（凭据值）写入备份。密钥必须以加密形式保存：勾选时会自动选中「加密备份」；取消「加密备份」会同时取消「导出密钥」。';
  readonly 'export.run': '开始导出';
  readonly 'export.download': '下载备份文件';
  readonly 'export.saved': '已保存到下载目录：{name}';
  readonly 'export.selectionWarnings': '以下分区为设备相关数据，跨设备导入时可能不适用：';
  readonly 'export.fileName': '自定义文件名';
  readonly 'export.fileNameHint': '留空自动命名（dsh-config-<日期>.zip）；无需手动输入 .zip 后缀，保存时自动补全。仅允许字母数字、空格、- _ .。';
  readonly 'export.fileNameInvalid': '文件名不合法：仅允许字母数字、空格、- _ .，不能包含路径分隔符。';
  readonly 'export.note': '备注';
  readonly 'export.notePlaceholder': '例如：迁移前的完整备份 / 2026-08 存档';
  readonly 'export.compositionTitle': '本次将导出';
  readonly 'export.compositionPartial': '将导出 {sections} 个分区 · 已读取 {units} 个条目 · 约 {size}（含未读取分区，实际不少于该值）';
  readonly 'export.compositionEmpty': '没有勾选任何可导出的内容';
  readonly 'picker.title': '选择要导出的内容';
  readonly 'picker.search': '搜索分区或条目…';
  readonly 'picker.selectAll': '全选';
  readonly 'picker.selectNone': '全不选';
  readonly 'picker.expand': '展开';
  readonly 'picker.collapse': '收起';
  readonly 'picker.partial': '部分';
  readonly 'picker.blankSession': '新会话';
  readonly 'picker.highRisk': '高风险';
  readonly 'picker.highRiskHint': '该分区来自公共仓库、未经官方审核：勾选后会在本机安装插件 / 写入文件 / 注入全局指令。导入前会创建可回滚快照，风险由你确认。';
  readonly 'picker.locked': '捆绑';
  readonly 'picker.lockedHint': '与同组条目必须一起导出（例如 pnpm patch 声明与其补丁文件），取消任一都会整组取消。';
  readonly 'picker.selectedOf': '已选 {selected}/{total}';
  readonly 'picker.matchCount': '匹配 {sections} 个分区 · {units} 个条目';
  readonly 'picker.subagentsGroup': '子代理会话';
  readonly 'picker.attachmentsGroup': '附件';
  readonly 'picker.fileCount': '{count} 个文件';
  readonly 'picker.summary': '将导出 {sections} 个分区 · {units} 个条目 · 约 {size}';
  readonly 'picker.loading': '正在读取可导出的条目…';
  readonly 'picker.loadingItems': '正在读取条目…';
  readonly 'picker.loadingSection': '读取中…';
  readonly 'picker.empty': '没有匹配的分区或条目';
  readonly 'picker.unitsUnavailable': '部分分区的条目清单读取失败，这些分区将整体导出。';
  readonly 'picker.sectionLoadFailed': '读取失败 · 将整体导出';
  readonly 'picker.deviceSpecific': '设备相关';
  readonly 'picker.sensitive': '敏感';
  readonly 'picker.showAll': '显示全部（共 {count} 条）';
  readonly 'picker.summaryImport': '{sections} 个分区 · {units} 个条目';
  readonly 'picker.pluginRoot': '插件';
  readonly 'picker.pluginLeafPlugin': '插件清单条目';
  readonly 'picker.pluginAreaUnread': '未读取';
  readonly 'picker.pluginAreaAbsent': '无内容';
  readonly 'picker.bucketPlugins': '插件补丁与工作区配置';
  readonly 'picker.bucketLooseFiles': '插件散落配置';
  readonly 'picker.groupHint.extensions': '只列出能证明归属的条目：某个插件不在这里，不代表本机没有它的配置。';
  readonly 'group.general': '通用';
  readonly 'group.ai': 'AI';
  readonly 'group.extensions': '插件与扩展';
  readonly 'group.mcp': 'MCP / 工具';
  readonly 'group.customization': '定制';
  readonly 'group.automation': '自动化';
  readonly 'group.workspace': '工作区';
  readonly 'group.ui': '界面';
  readonly 'group.optional': '可选数据';
  readonly 'import.nothingSelected': '未勾选任何内容';
  readonly 'import.excludedByUser': '取消勾选 {count} 项（未导入、未入快照）';
  readonly 'import.consult.hint': '只读分析：先看结论与依据，确认后再选择要导入的内容。';
  readonly 'consult.title': '迁移前咨询';
  readonly 'library.pullTitle': '拉取远端快照';
  readonly 'library.pulling': '正在拉取并导入…';
  readonly 'library.downloadTitle': '下载远端快照';
  readonly 'library.downloading': '正在拉取并下载…';
  readonly 'library.pullBadge': '同步中';
  readonly 'library.pullFailedNoWrite': '这次没有产出可用的备份文件；本机配置与同步基线都没变（拉取全程只读）。';
  readonly 'import.consult.unavailable': '暂时无法生成咨询报告（不影响继续导入）。';
  readonly 'import.picker.title': '选择要导入的内容';
  readonly 'import.picker.hint': '不勾选的条目不会被导入、也不会进快照；随时可以回到这一步修改。';
  readonly 'export.needsConfirm.badge': '整棵目录 · {files} 个文件 / {size}';
  readonly 'export.needsConfirm.title': '确认导出这一整棵目录';
  readonly 'export.needsConfirm.message': '这一步会把整个顶层目录的内容全部写进备份包，不会逐文件询问。\n\n本次合计：{count} 个目录、{files} 个文件、约 {size}。\n\n{list}';
  readonly 'export.needsConfirm.unitLine': '· {label}（{files} 个文件 / {size}）';
  readonly 'export.needsConfirm.confirm': '确认导出';
  readonly 'import.stage.select': '选择';
  readonly 'import.stage.analyze': '分析';
  readonly 'import.stage.decide': '预览与决策';
  readonly 'import.stage.confirm': '确认';
  readonly 'import.stage.execute': '执行';
  readonly 'import.stage.done': '完成';
  readonly 'import.stepper.label': '第 {current} 步，共 {total} 步：{label}';
  readonly 'import.select.title': '选择备份文件';
  readonly 'import.select.hint': '选择本机导出的 dsh-config-*.zip 备份文件开始导入。分析阶段只读，不会修改任何配置。';
  readonly 'import.select.browse': '选择 ZIP 文件';
  readonly 'import.select.reselect': '重新选择';
  readonly 'import.select.cancel': '取消选择';
  readonly 'import.select.file': '已选择：{name}';
  readonly 'import.select.dropPrompt': '拖放 .zip 备份文件到此处，或点击选择';
  readonly 'import.select.taskIdle': '未选择文件';
  readonly 'import.select.done': '已完成 ✓';
  readonly 'import.select.failed': '上传失败';
  readonly 'import.compatibility.title': '兼容性';
  readonly 'import.compatibility.score': '兼容性评分：{score}';
  readonly 'import.compatibility.items': '条目 {count} 个';
  readonly 'import.compatibility.size': '体积 {size}';
  readonly 'import.compatibility.hint': '评分只看备份格式、DSH 版本方向、平台与包内缺失分区，不阻断导入；具体原因见下方逐条说明。';
  readonly 'import.executableEntries.title': '备份包含可执行文件，本插件不会执行它';
  readonly 'import.executableEntries.count': '（{count} 个）';
  readonly 'import.executableEntries.unknownSection': '未归属分区';
  readonly 'import.preview.title': '导入预览';
  readonly 'import.preview.willChange': '将变更 {count} 项';
  readonly 'import.preview.unchanged': '已一致跳过 {count} 项';
  readonly 'import.preview.settings': '设置更新 {count}';
  readonly 'import.preview.plugins': '插件待安装 {count}';
  readonly 'import.preview.mcp': 'MCP 新增 {count}';
  readonly 'import.preview.prompts': '提示词 {count}';
  readonly 'import.preview.paths': '路径映射 {count}';
  readonly 'import.preview.rebase': '已自动重定基（备份来自另一台机器的基础路径）：{from} → {to}；这一步不需要手工映射';
  readonly 'import.preview.secrets': '密钥待补录 {count}';
  readonly 'import.preview.conflicts': '冲突 {count}';
  readonly 'import.preview.restart': '导入后需重启 DSH 生效';
  readonly 'import.confirm.execute': '确认导入';
  readonly 'import.confirm.warning': '导入会修改当前 DSH 配置，执行前自动创建快照。';
  readonly 'import.confirm.warningNoRollback': '导入会修改当前 DSH 配置，执行前自动创建快照；已取消整体回滚 —— 单项失败会继续，已写入内容不回退。';
  readonly 'import.confirm.encrypted': '将用备份密码解密并恢复 {count} 个凭据。';
  readonly 'import.rollbackOnError': '失败时整体回滚（推荐）';
  readonly 'import.log.title': '导入日志';
  readonly 'import.log.empty': '等待命令输出…';
  readonly 'import.log.newOutput': '↓ 新输出';
  readonly 'import.log.counts': '成功 {ok} · 跳过 {skip} · 警告 {warn} · 失败 {fail}';
  readonly 'import.log.filterProblems': '只看问题';
  readonly 'import.log.filterAll': '显示全部';
  readonly 'import.log.problemsEmpty': '本次没有失败或警告的项';
  readonly 'import.done': '完成';
  readonly 'import.skipCurrent': '跳过当前插件';
  readonly 'import.skipPending': '正在跳过…';
  readonly 'import.retrySkipped': '重试失败/跳过的项 ({count})';
  readonly 'import.secrets.title': '补录密钥';
  readonly 'import.secrets.hint': '以下凭据未随备份导出（安全设计）。如需在目标 DSH 使用，请手动补录；留空将跳过。';
  readonly 'import.secrets.optional': '（可选）';
  readonly 'import.secrets.required': '（必需）';
  readonly 'import.secrets.none': '无需补录密钥';
  readonly 'import.decrypt.badge': '加密备份';
  readonly 'import.decryptArchive.title': '解锁加密备份';
  readonly 'import.decryptArchive.hint': '此备份已整体加密（整个文件被密码保护）。输入导出时设置的密码即可解密并继续导入——备份内的加密凭据也会用同一密码自动恢复，全程只需输入这一次密码；密码仅本次使用，绝不落盘。';
  readonly 'import.decryptArchive.passwordPlaceholder': '输入备份加密密码';
  readonly 'import.decryptArchive.passwordSaved': '密码已保存';
  readonly 'import.decryptArchive.passwordSavedPlaceholder': '已保存（留空即沿用）';
  readonly 'import.decryptArchive.clearSavedPassword': '清除已保存密码';
  readonly 'import.decryptArchive.unlock': '解锁并继续';
  readonly 'import.decrypt.previewHint': '加密备份：凭据已由解锁密码自动恢复，无需再次输入密码。';
  readonly 'import.conflicts.title': '解决冲突';
  readonly 'import.conflicts.keepCurrent': '保留当前';
  readonly 'import.conflicts.useImported': '使用备份';
  readonly 'import.conflicts.review': '稍后决定';
  readonly 'import.conflicts.severityError': '错误';
  readonly 'import.conflicts.detailCurrent': '当前';
  readonly 'import.conflicts.detailImported': '备份';
  readonly 'import.conflicts.empty': '无冲突项';
  readonly 'import.conflicts.unresolved': '还有 {count} 项未决策';
  readonly 'import.conflicts.keepCurrentAll': '全部保留当前配置';
  readonly 'import.conflicts.useImportedAll': '全部使用备份配置';
  readonly 'import.conflicts.group.danger': '包含可执行文件';
  readonly 'import.conflicts.group.unknown': '其它分区';
  readonly 'import.conflicts.group.keepCurrentAll': '本组全部保留当前配置';
  readonly 'import.conflicts.group.useImportedAll': '本组全部使用备份配置';
  readonly 'import.conflicts.group.pending': '{count} 项未决';
  readonly 'import.paths.title': '路径映射';
  readonly 'import.paths.hint': '备份中的绝对路径在目标机器可能不存在，请为每条路径指定新位置（留空将跳过该路径）。';
  readonly 'import.paths.root': '导入到（可选）';
  readonly 'import.paths.rootHint': '包内每个工作区落到该目录下的同名子目录；重名自动加 -2、-3。留空 = 保持备份里的原路径。';
  readonly 'import.paths.rootPlaceholder': '例如 D:\\work';
  readonly 'import.paths.old': '原路径';
  readonly 'import.paths.new': '新路径';
  readonly 'import.paths.kind.missing': '需指定新位置';
  readonly 'import.paths.kind.platformMismatch': '跨平台路径';
  readonly 'import.paths.kind.homeMismatch': '基础路径不同';
  readonly 'import.paths.unresolved': '还有 {count} 条路径未映射（留空将跳过该路径，可以继续）';
  readonly 'import.paths.empty': '无需映射路径';
  readonly 'import.paths.applySuggested': '填入建议路径';
  readonly 'import.paths.browse': '选择本机路径';
  readonly 'import.paths.picker.title': '选择本机路径';
  readonly 'import.paths.picker.up': '上一层';
  readonly 'import.paths.picker.home': '主目录';
  readonly 'import.paths.picker.thisPc': '此电脑';
  readonly 'import.paths.picker.useCurrent': '使用当前目录';
  readonly 'import.paths.picker.empty': '这个目录里没有可进入的项';
  readonly 'import.paths.picker.truncated': '只显示前 {count} 项';
  readonly 'import.paths.picker.notFound': '这个路径不存在（已为你打开上一级）';
  readonly 'import.paths.picker.denied': '没有读取这个目录的权限';
  readonly 'import.paths.picker.notAbsolute': '请填绝对路径（如 D:\\ 或 /）';
  readonly 'import.paths.picker.failed': '读取这个目录失败';
  readonly 'import.extras.readOnly.title': '这些不会被写入';
  readonly 'import.extras.readOnly.hint': '结构上不可写、或整文件即秘密：本次导入只把它们列出来，不提供写入开关。';
  readonly 'import.extras.readOnly.unwritable': '结构上不可写';
  readonly 'import.extras.readOnly.sensitive': '敏感文件，任何决议都不写';
  readonly 'import.extras.danger.bootCritical': '启动关键';
  readonly 'home.schedule.title': '定时备份';
  readonly 'snapshots.status': '状态';
  readonly 'snapshots.delete': '删除';
  readonly 'snapshots.deleted': '已删除快照';
  readonly 'snapshots.deleteConfirmTitle': '删除快照';
  readonly 'snapshots.deleteConfirm': '确认删除 {time} 创建的快照？该导入前回滚点将被永久删除，不可恢复。';
  readonly 'snapshots.status.pending': '进行中';
  readonly 'snapshots.status.done': '已完成';
  readonly 'snapshots.status.rolled-back': '已回滚';
  readonly 'snapshots.status.unknown': '未知';
  readonly 'snapshots.planTitle': '恢复计划预览';
  readonly 'snapshots.noActions': '该快照无可用恢复动作（或全部跳过）。';
  readonly 'snapshots.execute': '执行恢复';
  readonly 'snapshots.executing': '恢复执行中…';
  readonly 'snapshots.confirmTitle': '确认恢复';
  readonly 'snapshots.confirmRestore': '确认执行恢复？会先把当前文件备份到一个安全位置，再删除导入期间新增的插件。';
  readonly 'snapshots.reportTitle': '恢复报告';
  readonly 'snapshots.reportDone': '完成';
  readonly 'snapshots.restored': '已还原';
  readonly 'snapshots.removedPlugins': '已卸载插件';
  readonly 'snapshots.manualHints': '需人工处理';
  readonly 'snapshots.failed': '失败';
  readonly 'snapshots.skipped': '跳过';
  readonly 'snapshots.preRestoreDir': '恢复前安全备份目录：{dir}';
  readonly 'snapshots.plan.changed': '将被还原 {count}';
  readonly 'snapshots.plan.added': '新增 {count}';
  readonly 'snapshots.plan.deleted': '将被删除 {count}';
  readonly 'snapshots.plan.plugins': '卸载插件 {count}';
  readonly 'snapshots.plan.hints': '需人工处理 {count}';
  readonly 'snapshots.plan.skips': '无动作 {count}';
  readonly 'snapshots.plan.noStats': '未统计行数';
  readonly 'snapshots.plan.statsTruncated': '部分文件未统计行数';
  readonly 'snapshots.plan.group.changes': '将被还原';
  readonly 'snapshots.plan.group.deletes': '将被删除';
  readonly 'snapshots.plan.group.plugins': '卸载插件';
  readonly 'snapshots.plan.group.hints': '需人工处理';
  readonly 'snapshots.plan.group.skips': '无动作';
  readonly 'snapshots.plan.status.modified': '修改';
  readonly 'snapshots.plan.status.added': '新增';
  readonly 'snapshots.plan.status.deleted': '删除';
  readonly 'snapshots.plan.status.plugin': '卸载插件';
  readonly 'snapshots.plan.status.hint': '人工提示';
  readonly 'snapshots.plan.status.skip': '跳过';
  readonly 'snapshots.plan.beforeLabel': '本机';
  readonly 'snapshots.plan.afterLabel': '快照';
  readonly 'snapshots.plan.loadingDiff': '正在读取差异…';
  readonly 'snapshots.plan.diffIdentical': '两侧内容一致';
  readonly 'snapshots.plan.diffBinary': '二进制文件';
  readonly 'snapshots.plan.diffTooLarge': '文件过大（{size}）';
  readonly 'snapshots.plan.diffUnreadable': '无法读取该文件';
  readonly 'snapshots.plan.diffMissingBlob': '快照内缺少该文件内容';
  readonly 'snapshots.plan.diffEscape': '路径越界，已拒绝读取';
  readonly 'snapshots.plan.diffNotApplicable': '非文件内容变更';
  readonly 'snapshots.plan.diffDegraded': '差异过大，已按整块显示';
  readonly 'snapshots.plan.statSkipped.tooLarge': '体积超上限';
  readonly 'snapshots.plan.statSkipped.binary': '二进制';
  readonly 'snapshots.plan.statSkipped.budget': '超出数量上限';
  readonly 'snapshots.plan.statSkipped.unreadable': '未统计';
  readonly 'backupSchedule.title': '定时全量备份';
  readonly 'backupSchedule.hint': '恒不含 secret、不加密；要加密的备份请手动导出。';
  readonly 'backupSchedule.enabled': '启用定时备份';
  readonly 'backupSchedule.enabledHint': '每次启动先跑一次（距上次运行不足 1 小时则跳过）。';
  readonly 'backupSchedule.interval': '备份间隔';
  readonly 'backupSchedule.interval.6h': '每 6 小时';
  readonly 'backupSchedule.interval.12h': '每 12 小时';
  readonly 'backupSchedule.interval.24h': '每 24 小时';
  readonly 'backupSchedule.interval.7d': '每 7 天';
  readonly 'backupSchedule.interval.custom': '自定义（每周固定时刻）';
  readonly 'backupSchedule.customHint': '错过的时间点不补跑。';
  readonly 'backupSchedule.weekday': '星期';
  readonly 'backupSchedule.hour': '小时';
  readonly 'backupSchedule.minute': '分钟';
  readonly 'backupSchedule.weekday.sunday': '周日';
  readonly 'backupSchedule.weekday.monday': '周一';
  readonly 'backupSchedule.weekday.tuesday': '周二';
  readonly 'backupSchedule.weekday.wednesday': '周三';
  readonly 'backupSchedule.weekday.thursday': '周四';
  readonly 'backupSchedule.weekday.friday': '周五';
  readonly 'backupSchedule.weekday.saturday': '周六';
  readonly 'backupSchedule.save': '保存设置';
  readonly 'backupSchedule.saved': '设置已保存';
  readonly 'backupSchedule.runNow': '立即备份';
  readonly 'backupSchedule.lastRun': '上次运行';
  readonly 'backupSchedule.never': '从未运行';
  readonly 'backupSchedule.status.success': '成功';
  readonly 'backupSchedule.status.skipped': '已跳过';
  readonly 'backupSchedule.status.failed': '失败';
  readonly 'backupSchedule.consecutiveFailures': '定时备份连续失败 {count} 次，请检查配置（磁盘空间 / 权限 / 分区导出错误）';
  readonly 'backupSchedule.loading': '加载定时备份设置…';
  readonly 'backupSchedule.error': '定时备份设置加载失败';
  readonly 'backupSchedule.sectionsTitle': '备份范围';
  readonly 'backupSchedule.sectionsHint': '默认导出全部推荐配置分区；也可手动勾选需要的分区。';
  readonly 'backupSchedule.sectionsDefault': '默认推荐（全部配置分区）';
  readonly 'backupSchedule.sectionsCustom': '自定义 · 已选 {count} 个分区';
  readonly 'backupSchedule.sectionsCustomWithLimit': '自定义 · 已选 {count} 个分区（最近 {limit} 个会话）';
  readonly 'backupSchedule.sectionsPick': '选择分区';
  readonly 'backupSchedule.sectionsDialogTitle': '选择定时备份分区';
  readonly 'backupSchedule.sectionsResetDefault': '恢复默认';
  readonly 'backupSchedule.sectionsSelectAll': '全选';
  readonly 'backupSchedule.sectionsAtLeastOne': '至少选择一个分区。';
  readonly 'backupSchedule.sectionsIncludeAttachments': '同时备份会话引用的附件';
  readonly 'backupSchedule.sectionsSessionsLimit': '最近会话数量上限（留空 = 全部）';
  readonly 'backupSchedule.sectionsSessionsWorkspacesNote': '导出会话时会自动连带所属工作区记录。';
  readonly 'backupSchedule.sectionsAttachmentsLimitNote': '同时设置会话上限与附件时，附件仍按全部会话引用扫描以避免漏带。';
  readonly 'backupSchedule.sectionsRecommended': '默认推荐';
  readonly 'backupSchedule.sectionsPlatformSpecific': '跨平台注意';
  readonly 'backupSchedule.sectionsDeviceSpecific': '仅本机';
  readonly 'backupSchedule.sectionsConfirm': '确定';
  readonly 'backupSchedule.sectionsCancel': '取消';
  readonly 'backupSchedule.sectionsAreaPickedCount': '已选 {count} 个区域';
  readonly 'backupSchedule.sectionsAreasLoading': '正在读取插件数据区域…';
  readonly 'backupSchedule.sectionsAreasEmpty': '本机暂无可备份的数据区域';
  readonly 'backupSchedule.sectionsAreasFailed': '读取区域清单失败，仍可按整分区勾选';
  readonly 'backupSchedule.sectionsAreasRetry': '重试';
  readonly 'retention.title': '保留策略';
  readonly 'retention.titleScoped': '保留策略（快照 + 定时备份）';
  readonly 'retention.hint': '快照与定时备份共用；置顶快照与未收敛的恢复点恒豁免自动清理。';
  readonly 'retention.keepDays': '近期全保留';
  readonly 'retention.keepDaysHint': '近 N 天内的备份全部保留，再对更早的按下面几层稀释；0 = 关闭';
  readonly 'retention.keepLast': '最近保留';
  readonly 'retention.keepLastHint': '按时间保留最近 N 份；0 = 不按「最近」保留';
  readonly 'retention.keepMonthly': '每月保留';
  readonly 'retention.keepMonthlyHint': '每月额外保留最新 1 份，最多覆盖 N 个月；0 = 关闭';
  readonly 'retention.keepYearly': '每年保留';
  readonly 'retention.keepYearlyHint': '每年额外保留最新 1 份，最多覆盖 N 年；0 = 关闭';
  readonly 'retention.unit': '份';
  readonly 'retention.days': '天';
  readonly 'retention.months': '个月';
  readonly 'retention.years': '年';
  readonly 'retention.tiersOff': '仅保留最近 N 份';
  readonly 'backupFiles.hint': '定时备份自动保留最近 10 个，更早的会被删除。';
  readonly 'backupFiles.empty': '暂无备份文件';
  readonly 'backupFiles.delete': '删除';
  readonly 'backupFiles.deleteConfirmTitle': '删除备份文件';
  readonly 'backupFiles.deleteConfirm': '确认删除备份文件「{name}」？此操作不可恢复。';
  readonly 'backupFiles.deleted': '已删除备份文件「{name}」';
  readonly 'backupFiles.inspect': '查看 / 对比';
  readonly 'backupFiles.inspectLoading': '正在分析备份内容…';
  readonly 'backupFiles.inspectEmpty': '该备份无法分析（文件损坏或格式不支持）';
  readonly 'backupFiles.inspectSections': '包含的分区';
  readonly 'backupFiles.inspectDiff': '与此备份的差异（只读预览）';
  readonly 'backupFiles.inspectItems': '变更明细';
  readonly 'backupFiles.inspectGroup.conflicts': '冲突（需决策）';
  readonly 'backupFiles.inspectGroup.changes': '变更（将写入）';
  readonly 'backupFiles.inspectGroup.paths': '路径映射（需处理）';
  readonly 'backupFiles.inspectGroup.skipped': '已一致（无需处理）';
  readonly 'backupFiles.inspectGroup.others': '其他';
  readonly 'report.import.title': '导入结果';
  readonly 'report.needsRestart': '插件 / MCP 变更将在重启 DSH 后生效。';
  readonly 'nextSteps.title': '接下来需要处理';
  readonly 'nextSteps.done': '全部完成，无需额外处理';
  readonly 'nextSteps.restart.hint': '需重启 DSH 后生效（{count}）：';
  readonly 'nextSteps.secrets.hint': '未随备份导出、需在本机补录的凭据（{count}）：';
  readonly 'nextSteps.unresolved.hint': '未成功应用（{count}），可用下方按钮重试：';
  readonly 'starPrompt.title': '喜欢 Config Manager 吗？';
  readonly 'starPrompt.body': '如果你觉得这个插件有用，欢迎到 GitHub 点个 ⭐ Star 支持一下——你的支持是持续维护的最大动力！';
  readonly 'starPrompt.star': '去点 Star';
  readonly 'starPrompt.dismiss': '不再提示';
  readonly 'about.official': '官方';
  readonly 'about.version': '版本 {version}';
  readonly 'about.dshVersion': 'DSH {version}';
  readonly 'about.links': '相关链接';
  readonly 'about.star': '⭐ 在 GitHub 上点赞';
  readonly 'about.repo': 'GitHub 仓库';
  readonly 'about.docs': '使用文档';
  readonly 'about.issues': '反馈问题';
  readonly 'about.copyEnv': '复制环境信息';
  readonly 'about.authorLabel': '作者';
  readonly 'about.loading': '正在获取版本信息…';
  readonly 'about.retryStatus': '重新获取';
  readonly 'about.releaseNotes': '更新内容';
  readonly 'about.diag.label': '插件清单来源';
  readonly 'about.diag.profileDir': '目录：{path}';
  readonly 'about.diag.profile': 'profile：{profile}';
  readonly 'about.diag.pluginCount': '已识别插件：{count} 个';
  readonly 'about.diag.manifestUnreadable': '读不到 package.json：插件清单为空（核对 profile 与 DSH_HOME）';
  readonly 'about.diag.hint': '若与实际不符，请据此检查当前档案的启动方式（宿主 profileContext / 启动参数 --profile / 环境变量 DSH_PROFILE）与 DSH_HOME 环境变量。';
  readonly 'about.releaseNotes.title': '版本更新内容';
  readonly 'about.releaseNotes.loading': '正在获取更新内容…';
  readonly 'about.releaseNotes.loadingMore': '正在加载更多版本…';
  readonly 'about.releaseNotes.empty': '暂无发布记录';
  readonly 'about.releaseNotes.retry': '重试';
  readonly 'about.releaseNotes.viewOnGithub': '在 GitHub 上查看全部 Releases';
  readonly 'about.releaseNotes.viewSingleOnGithub': '在 GitHub 上查看此版本';
  readonly 'about.releaseNotes.allLoaded': '已加载全部版本记录';
  readonly 'about.releaseNotes.prerelease': '预发布';
  readonly 'about.releaseNotes.latest': '最新';
  readonly 'about.releaseNotes.noBody': '该版本暂无详细更新说明。';
  readonly 'about.releaseNotes.confirm': '确认';
  readonly 'about.releaseNotes.neverShow': '永不提示';
  readonly 'about.cli.title': 'CLI 救援工具';
  readonly 'about.cli.hint': 'GUI 运行在 DSH 内部——DSH 无法启动时，独立安装的 CLI（dsh-sync-lite）是第一救援手段：列快照 / 离线恢复 / 一键重装 DSH，全程无需 DSH 运行。安装一次即可在任何机器上用：';
  readonly 'about.cli.docs': 'CLI 使用文档';
  readonly 'about.cli.copyInstall': '复制安装命令';
  readonly 'about.cli.copyCommand': '复制命令';
  readonly 'about.update.checkedAt': '上次检查：{time}';
  readonly 'about.update.sourceFresh': '刚刚查询';
  readonly 'about.update.sourceCached': '缓存结果';
  readonly 'about.access.title': '访问范围';
  readonly 'about.access.open': '去维护与诊断';
  readonly 'about.access.hint': '本面板只接受两种来源：本机回环地址（127.0.0.1 / localhost），或宿主已信任的地址与已登录的 dsh web 会话。用 dsh web --host <局域网地址> 启动后从别的机器打开时，页面能加载但读不到本机数据——改用 ssh -L 3080:127.0.0.1:3080 隧道从 localhost 打开即可。CLI 与 agent 工具不受此限制。';
  readonly 'profiles.title': '档案';
  readonly 'profiles.subtitle': '管理 DSH 自带的 profile（$DSH_HOME/profiles/<name>）：每个档案 = 一套插件组合（bundles）+ 依赖 + patch 层，用 dsh --profile <name> 启动。';
  readonly 'profiles.loading': '加载档案中…';
  readonly 'profiles.empty': '还没有任何档案';
  readonly 'profiles.refresh': '刷新';
  readonly 'profiles.machine.title': '本机概况';
  readonly 'profiles.machine.dshVersion': 'DSH 版本';
  readonly 'profiles.machine.dataDir': '数据目录';
  readonly 'profiles.machine.plugins': '已装插件';
  readonly 'profiles.machine.disk': '磁盘占用';
  readonly 'profiles.machine.pluginsValue': '{count} 个';
  readonly 'profiles.machine.diskValue': '{size} · {files} 个文件';
  readonly 'profiles.machine.unknown': '未知';
  readonly 'profiles.dataDir.title': '数据目录';
  readonly 'profiles.dataDir.hint': '以下目录都在当前档案的数据目录下；清理入口在「维护与诊断」的磁盘占用卡。';
  readonly 'profiles.dataDir.exports': '备份文件';
  readonly 'profiles.dataDir.snapshots': '导入前快照';
  readonly 'profiles.dataDir.sync': '同步覆盖与工作副本';
  readonly 'profiles.dataDir.rollbackPoints': '工作区与会话回滚';
  readonly 'profiles.dataDir.rowValue': '{size} · {files} 个文件';
  readonly 'profiles.current': '当前运行';
  readonly 'profiles.running.title': '运行状态';
  readonly 'profiles.running.none': '没有正在运行的实例';
  readonly 'profiles.running.port': '端口 {port}';
  readonly 'profiles.running.open': '打开';
  readonly 'profiles.running.copyPort': '复制端口';
  readonly 'profiles.running.badge': ':{port} 运行中';
  readonly 'profiles.running.portBadge': ':{port}';
  readonly 'profiles.running.originCurrent': '当前实例';
  readonly 'profiles.running.originOwned': '本插件启动';
  readonly 'profiles.running.originExternal': '其他实例';
  readonly 'profiles.running.startedAt': '启动于 {time}';
  readonly 'profiles.running.badgePlain': '运行中';
  readonly 'profiles.stop': '停止';
  readonly 'profiles.stop.hint': '停止本插件启动的这个实例（先请它自己退出，优雅期超时才强制终止进程树）';
  readonly 'profiles.stop.hintExternal': '该档案的实例由另一个 DSH 实例（或手动启动）运行——停止会结束那个进程';
  readonly 'profiles.stop.currentHint': '这就是你正在用的这个实例：不能在它自己的界面里停自己，请关闭该窗口/终端（或到启动它的那个实例里停止）';
  readonly 'profiles.stopMessageExternal': '确认停止档案「{name}」的实例（端口 {port}）？它由另一个 DSH 实例（或手动启动）运行，停止会关闭那个实例。';
  readonly 'profiles.stopTitle': '停止实例';
  readonly 'profiles.stopMessage': '确认停止档案「{name}」的实例（端口 {port}）？该实例里正在进行的会话会被中断。';
  readonly 'profiles.stop.done': '已停止档案「{name}」的实例';
  readonly 'profiles.stop.forced': '已停止档案「{name}」的实例（进程未在优雅期内退出，已结束其进程树）';
  readonly 'profiles.stop.gone': '档案「{name}」的实例早已不在（残留记录已清理）';
  readonly 'profiles.copy': '复制命令';
  readonly 'profiles.copied': '已复制重启命令';
  readonly 'profiles.launch': '启动';
  readonly 'profiles.launch.hint': '用该档案另起一个独立 DSH 实例（自动挑空闲端口、自动打开浏览器）；当前实例不受影响。只支持 Web 形态档案。';
  readonly 'profiles.launch.notWeb': '「{name}」不是 Web 形态，不能作为独立实例启动。请在终端运行：';
  readonly 'profiles.launch.managed': '「{name}」由桌面版独占，命令行无法启动。请在桌面端应用里打开它并安装插件。';
  readonly 'profiles.launch.started': '已启动档案「{name}」的独立实例（端口 {port}）';
  readonly 'profiles.launch.pending': '档案「{name}」的进程已启动（端口 {port}），但 {seconds} 秒内未确认就绪 —— 请看日志确认：';
  readonly 'profiles.launch.open': '打开新实例';
  readonly 'profiles.launch.copyUrl': '复制 URL';
  readonly 'profiles.launch.copiedUrl': '已复制认证 URL';
  readonly 'profiles.launch.warn.notReady': '未能确认 Web 服务已就绪（可能仍在启动，或启动失败）';
  readonly 'profiles.launch.warn.urlNotFound': '没能从启动日志里抓到带 token 的认证 URL — 请从日志里复制 URL 打开';
  readonly 'profiles.launch.log': '日志';
  readonly 'profiles.create.title': '新建档案';
  readonly 'profiles.create.hint': '在 $DSH_HOME/profiles/<name> 下创建标准 profile（package.json + cordis.patch.yml + pnpm-workspace.yaml）；第三方插件需要在该档案里单独安装。';
  readonly 'profiles.create.nameLabel': '档案名';
  readonly 'profiles.create.placeholder': '例如 writing / rescue';
  readonly 'profiles.create.templateLabel': '起步模板';
  readonly 'profiles.create.action': '创建档案';
  readonly 'profiles.create.done': '已创建档案「{name}」';
  readonly 'profiles.nameRequired': '请输入档案名';
  readonly 'profiles.nameTooLong': '档案名最长 64 个字符';
  readonly 'profiles.nameInvalid': '档案名不合法：禁止路径分隔符（/ \\）、"."、".." 与 "node_modules"';
  readonly 'profiles.nameReserved': '「{name}」是 DSH 保留名（web / headless / sdk / sdk-minimal / acp / desktop），不能手动创建';
  readonly 'profiles.list.title': '全部档案';
  readonly 'profiles.list.count': '共 {count} 个';
  readonly 'profiles.row.summary': '{bundles} 个层 · patch {patch} 条 · 依赖 {deps}';
  readonly 'profiles.detail.info': '档案信息';
  readonly 'profiles.bundles.count': '{count} 个 bundle 层';
  readonly 'profiles.shape.web': 'Web';
  readonly 'profiles.shape.headless': 'Headless';
  readonly 'profiles.shape.generic': '自定义';
  readonly 'profiles.shape.incomplete': '未完成的副本';
  readonly 'profiles.incomplete.from': '从「{name}」复制';
  readonly 'profiles.incomplete.startedAt': '开始于 {time}';
  readonly 'profiles.incomplete.dir': '目录 {path}';
  readonly 'profiles.incomplete.hint': '这是一次被中断的档案复制：没有 package.json，无法启动。确认不需要后可直接删除（只删这个目录，不影响其它档案）。';
  readonly 'profiles.list.incompleteCount': '未完成副本 {count} 个（不可启动）';
  readonly 'profiles.delete.incompleteMessage': '确认删除未完成的副本「{name}」？将物理删除整个目录（含已拷入的部分文件），不可恢复。';
  readonly 'profiles.issue.manifestInvalid': 'package.json 损坏';
  readonly 'profiles.issue.patchTooLarge': 'patch 文件过大（未展示原文）';
  readonly 'profiles.bundles': '插件层（bundles）';
  readonly 'profiles.deps': '依赖';
  readonly 'profiles.patchReload.live': 'patch 热生效';
  readonly 'profiles.patchReload.startup': 'patch 仅启动应用';
  readonly 'profiles.patchEntries': '{count} 条 patch';
  readonly 'profiles.bundles.none': '（无）';
  readonly 'profiles.nodeModules.yes': '已装 node_modules';
  readonly 'profiles.nodeModules.no': '未装 node_modules';
  readonly 'profiles.updatedAt': '更新于 {time}';
  readonly 'profiles.dir': '目录';
  readonly 'profiles.detail': '详情';
  readonly 'profiles.detailTitle': '档案详情：{name}';
  readonly 'profiles.detail.manifest': 'package.json';
  readonly 'profiles.detail.patch': 'cordis.patch.yml';
  readonly 'profiles.detail.patchMissing': '（无 patch 文件）';
  readonly 'profiles.detail.patchTooLarge': '（patch 文件过大，未加载原文）';
  readonly 'profiles.rename': '重命名';
  readonly 'profiles.renameTitle': '重命名档案';
  readonly 'profiles.renameMessage': '将档案「{name}」重命名为：';
  readonly 'profiles.rename.done': '已重命名为「{name}」';
  readonly 'profiles.delete': '删除';
  readonly 'profiles.deleteTitle': '删除档案';
  readonly 'profiles.deleteMessage': '确认删除档案「{name}」？将物理删除整个目录（含 node_modules），不可恢复。';
  readonly 'profiles.delete.done': '已删除档案「{name}」';
  readonly 'profiles.deleteCurrentWarning': '这是当前运行中的档案：删除后本次运行仍可用，但重启会失败。';
  readonly 'profiles.deleteCurrentConfirm': '仍要删除当前档案';
  readonly 'profiles.duplicate': '复制';
  readonly 'profiles.rowMenu.label': '更多档案动作';
  readonly 'profiles.duplicateTitle': '复制档案';
  readonly 'profiles.duplicateMessage': '把档案「{name}」复制成一份新档案：';
  readonly 'profiles.duplicate.nameLabel': '副本档案名';
  readonly 'profiles.duplicate.includeModules': '同时复制 node_modules（副本立刻可用）';
  readonly 'profiles.duplicate.includeModulesHint': '同体积 · 约 30 秒 · 不勾选则副本启动前需装依赖';
  readonly 'profiles.duplicate.onlyManifest': '无 node_modules：仅复制清单与 patch';
  readonly 'profiles.duplicate.done': '已复制为档案「{name}」';
  readonly 'profiles.duplicate.duration': '耗时 {duration}';
  readonly 'profiles.duplicate.warn.depsNotInstalled': '副本没有带 node_modules：直接启动会因解析不到 bundle 而失败，先在副本目录安装依赖：';
  readonly 'profiles.duplicate.copiedInstall': '已复制安装命令';
  readonly 'profiles.error.exists': '同名档案已存在';
  readonly 'profiles.error.notFound': '档案不存在（可能已被删除）';
  readonly 'profiles.error.currentProfile': '该操作不能作用于当前运行中的档案';
  readonly 'profiles.error.invalidName': '档案名不合法';
  readonly 'profiles.error.invalidNameInput': '档案名不合法：不能为空、不能含 / 或 \\、不能是 . / .. / node_modules，最长 64 个字符';
  readonly 'profiles.error.reservedName': 'DSH 保留名不能手动创建';
  readonly 'profiles.error.unknownTemplate': '未知的起步模板';
  readonly 'profiles.error.notLaunchable': '该档案不是 Web 形态，没有浏览器界面（请用终端运行 dsh --profile <名>）';
  readonly 'profiles.error.managedProfile': '「desktop」档案由 DeepSeek Harness Desktop 应用独占管理：删掉或改名会让桌面端下次启动时按 web 模板重建一个空档案（已装插件全部消失）。请在桌面端应用里管理它。';
  readonly 'profiles.error.launcherUnavailable': '定位不到 dsh 启动器（非标准启动方式），请手动运行 dsh --profile <名>';
  readonly 'profiles.error.launchFailed': '档案实例启动失败';
  readonly 'profiles.error.alreadyRunning': '该档案的实例已经在运行（先停止再启动）';
  readonly 'profiles.error.notRunning': '该档案没有正在运行的实例（可能已被手动关闭）';
  readonly 'profiles.error.stopFailed': '停止实例失败';
  readonly 'profiles.error.instanceRunning': '该档案的实例正在运行，请先停止再删除';
  readonly 'profiles.error.deleteFailed': '删除失败：档案目录被占用或权限不足，档案仍在磁盘上';
  readonly 'profiles.error.copyFailed': '复制失败：已回滚，磁盘上不留半套副本';
  readonly 'profiles.error.generic': '操作失败：{message}';
  readonly 'import.compatibility.sections': '{count} 个分区';
  readonly 'import.compatibility.plugins': '已装 {installed} · 待装 {toInstall}';
  readonly 'import.compatibility.paths': '{count} 项路径处理';
  readonly 'import.compatibility.secrets': '{count} 项密钥补录';
  readonly 'import.compatibility.score.excellent': '优秀';
  readonly 'import.compatibility.score.good': '良好';
  readonly 'import.compatibility.score.partial': '部分兼容';
  readonly 'import.compatibility.score.unsupported': '不支持';
  readonly 'import.compatibility.sectionsTitle': '备份包含的分区';
  readonly 'import.compatibility.planning': '正在生成导入计划：宿主要把整包逐分区比对一遍，大备份可能要几分钟，期间页面会没有反应，请不要重复点击。';
  readonly 'nav.home': '首页';
  readonly 'nav.export': '导出';
  readonly 'nav.import': '导入';
  readonly 'nav.sync': '同步';
  readonly 'nav.market': '市场';
  readonly 'nav.quickMenu': '快捷菜单';
  readonly 'shell.running.restore': '快照恢复';
  readonly 'shell.status.idle': '就绪';
  readonly 'shell.status.running': '{count} 个任务运行中';
  readonly 'shell.status.recovery': '恢复待处理';
  readonly 'shell.status.runningAction': '查看运行中的任务';
  readonly 'runs.loading': '正在读取任务列表…';
  readonly 'runs.loadFailed': '读取任务列表失败：{message}';
  readonly 'runs.empty': '近期没有任何任务（运行中的任务会实时出现在这里）';
  readonly 'runs.emptyHistoryHint': '已经完成的操作记录在「迁移历史」里。';
  readonly 'runs.reread': '重新读取';
  readonly 'runs.staleList': '列表仍在屏上，只是没能刷新。';
  readonly 'runs.logExpand': '展开执行日志';
  readonly 'runs.logCollapse': '收起执行日志';
  readonly 'runs.retentionHint': '刚结束的任务只保留 30 分钟。';
  readonly 'runs.runningBadge': '{count} 个运行中';
  readonly 'runs.awaitingBadge': '{count} 个等待你选择';
  readonly 'runs.awaitingDecision': '等待你选择';
  readonly 'runs.decideNow': '去选择';
  readonly 'runs.cancelAction': '终止…';
  readonly 'runs.counts': '成功 {ok} · 警告 {warn} · 失败 {fail} · 跳过 {skip}';
  readonly 'runs.syncOutcomeSections': '失败分区：{sections}';
  readonly 'runs.syncOutcomeSectionsConflicts': '失败分区：{sections} · 未裁决冲突 {conflicts} 条';
  readonly 'runs.syncOutcomeConflicts': '未裁决冲突 {conflicts} 条';
  readonly 'runs.kind.export': '导出';
  readonly 'runs.kind.import': '导入';
  readonly 'runs.kind.autosync': '自动同步';
  readonly 'runs.kind.sync-apply': '从远端合并';
  readonly 'runs.kind.backup-schedule': '定时备份';
  readonly 'runs.kind.restore': '快照恢复';
  readonly 'runs.kind.profile-switch': '档案切换';
  readonly 'runs.kind.recovery': '事故恢复';
  readonly 'runs.kind.operation': '配置写操作';
  readonly 'runs.op.backup-schedule-put': '保存定时备份设置';
  readonly 'runs.op.disk-usage-cleanup': '清理磁盘空间';
  readonly 'runs.op.foreign-import': '从其它 Agent 打包导入';
  readonly 'runs.op.backup-file-delete': '删除备份文件';
  readonly 'runs.op.history-retention': '保存迁移历史策略';
  readonly 'runs.op.plugin-update': '更新插件';
  readonly 'runs.op.profile-create': '新建配置档案';
  readonly 'runs.op.profile-copy': '复制配置档案';
  readonly 'runs.op.profile-rename': '重命名配置档案';
  readonly 'runs.op.profile-delete': '删除配置档案';
  readonly 'runs.op.snapshot-delete': '删除快照';
  readonly 'runs.op.sync-v2-restore': '恢复同步版本';
  readonly 'runs.op.sync-v2-restore-copy': '退回恢复副本';
  readonly 'runs.op.sync-v2-conflict-resolve': '解决同步冲突';
  readonly 'runs.op.sync-v2-undo-apply': '撤销同步变更';
  readonly 'runs.op.sync-v2-run': '同步执行';
  readonly 'runs.op.sync-workdir-reset': '重置同步工作副本';
  readonly 'runs.op.sync-push': '推送同步';
  readonly 'runs.op.sync-snapshot-delete': '删除远端快照';
  readonly 'runs.op.sync-apply': '从远端合并';
  readonly 'runs.op.sync-rollback': '同步回滚';
  readonly 'runs.op.sync-merge-apply': '应用同步合并';
  readonly 'runs.op.session-repair': '修复会话';
  readonly 'runs.op.session-layout-repair': '归位会话布局';
  readonly 'runs.op.rollback-cleanup': '清理回滚点';
  readonly 'runs.op.rollback-rewind': '回退到回滚点';
  readonly 'runs.op.rollback-delete': '删除回滚点';
  readonly 'runs.op.fork-reconcile': '清理残留子会话';
  readonly 'runs.op.recovery-confirm': '确认事故恢复';
  readonly 'runs.op.recovery-verify': '校验事故恢复';
  readonly 'runs.op.recovery-dismiss': '放弃事故恢复';
  readonly 'runs.op.model-backup': 'Agent 备份';
  readonly 'runs.op.model-restore': 'Agent 快照恢复';
  readonly 'runs.op.model-sync-push': 'Agent 推送同步';
  readonly 'runs.op.model-sync-apply': 'Agent 同步合并';
  readonly 'runs.op.model-import-apply': 'Agent 导入应用';
  readonly 'runs.status.running': '运行中';
  readonly 'runs.status.done': '已完成';
  readonly 'runs.status.failed': '失败';
  readonly 'runs.progress.running': '执行中';
  readonly 'runs.progress.done': '已完成';
  readonly 'runs.progress.failed': '已失败';
  readonly 'runs.cancelTitle': '终止这个任务';
  readonly 'runs.cancelCost': '已应用 {applied} 项、未执行 {pending} 项';
  readonly 'runs.cancelCostUnknown': '已应用项数未知（宿主未上报进度计数）';
  readonly 'runs.cancel.rollback': '回滚到导入前';
  readonly 'runs.cancel.rollbackDesc': '撤销本次导入已应用的全部改动，回到导入前的快照状态';
  readonly 'runs.cancel.keep': '保留已应用项';
  readonly 'runs.cancel.keepDesc': '只停掉未执行的部分，已经写进配置的内容留在本机；随后会自动做一次启动安全审计';
  readonly 'runs.cancelKeepWarn': '「保留」会留下一笔未完成的导入：审计只能压低 DSH 启动失败的概率，不能保证。若 DSH 起不来，用「事故恢复 / SAFE MODE」或离线 CLI 处理。';
  readonly 'runs.recommended': '推荐';
  readonly 'runs.cancelAbort': '继续运行';
  readonly 'runs.cancelConfirm': '确认终止';
  readonly 'runs.cancelRequestedToast': '已请求终止：将在当前计划项完成后暂停';
  readonly 'runs.cancelWaiting': '已请求终止 · 等当前步骤结束 · 已等 {minutes} 分钟';
  readonly 'runs.cancelWaitingJustNow': '已请求终止 · 等当前步骤结束';
  readonly 'runs.cancelStuck': '长时间没有到达安全点。若出现「跳过当前插件」请先点它；仍不行请重启 DSH —— 环境锁由本进程持有，重启即释放，不重启时其他写操作会一直被拒（423）。';
  readonly 'runs.lock.title': '环境锁';
  readonly 'runs.lock.needsAction': '需要处理';
  readonly 'runs.lock.held': '使用中';
  readonly 'runs.lock.attentionDesc': '残留锁（持有进程已不存在）或锁状态无法判定：重试/重启都不会自愈，需显式回收。';
  readonly 'runs.lock.heldDesc': '被另一项任务持有，会自行释放；若它就是上方卡住的那次导入，只能重启 DSH。';
  readonly 'runs.lock.recover': '回收残留锁';
  readonly 'runs.lock.recoverOk': '已回收残留锁';
  readonly 'runs.lock.recoverRefused': '未回收（{state}）：只有「持有者已确证死亡」的残留锁才允许回收，活锁会自行释放';
  readonly 'runs.lock.recoverFailed': '回收失败：{message}';
  readonly 'runs.lock.readFailed': '读不到环境锁状态：{message}';
  readonly 'runs.skipRequestedToast': '已请求跳过当前插件';
  readonly 'runs.decisionAcceptedToast': '已提交你的选择';
  readonly 'runs.decisionTooLateToast': '来不及了：等待超时已按安全侧默认（回滚）继续';
  readonly 'runs.actionFailed': '操作失败：{message}';
  readonly 'runs.unsupported': '该任务不支持手动终止';
  readonly 'shell.versionMismatch': '插件已更新（宿主 {host} / 界面 {client}），请重启 DSH 使新版本完全生效。';
  readonly 'overview.result.success': '成功';
  readonly 'overview.result.failed': '失败';
  readonly 'overview.result.skipped': '跳过';
  readonly 'overview.result.pending': '待裁决';
  readonly 'overview.activity.copy': '复制';
  readonly 'overview.activity.redacted': '（文件名已脱敏）';
  readonly 'overview.sections.entries': '{count} 项';
  readonly 'overview.sections.pluginsExcludesSelf': '插件数不含备份插件自身（{self}）：市场「已安装」的计数里包含它';
  readonly 'overview.nav.activity': '运行中';
  readonly 'overview.nav.about': '关于';
  readonly 'nav.more': '更多';
  readonly 'palette.label': '命令面板';
  readonly 'palette.shortcut': '⌘/Ctrl+K';
  readonly 'palette.hint': '↑↓ 选择 · ↵ 执行 · Esc 关闭';
  readonly 'task.title.about': '关于';
  readonly 'task.title.export': '导出配置';
  readonly 'task.title.history': '迁移历史';
  readonly 'task.title.import': '导入配置';
  readonly 'task.title.market': '逛市场';
  readonly 'task.title.publish': '发布到市场';
  readonly 'task.title.runs': '运行中';
  readonly 'task.title.sync-merge': '从远端合并到本机';
  readonly 'task.back': '← 返回{page}';
  readonly 'common.infoHint': '查看说明';
  readonly 'about.update.title': '插件更新';
  readonly 'about.update.offline': '检查更新会访问 npm registry；离线或受限网络下失败属正常，不影响其它功能。';
  readonly 'about.update.current': '当前版本 {version}';
  readonly 'about.update.upToDate': '已是最新版本';
  readonly 'about.update.available': '有新版本 {latest}';
  readonly 'about.update.failed': '检查失败：{error}';
  readonly 'about.update.commandHint': '装完需重启 DSH';
  readonly 'about.update.copyCommand': '复制升级命令';
  readonly 'about.update.noCommand': '未识别到当前档案，或该档案由桌面端独占管理 —— 请在 DSH 的插件页更新本插件。';
  readonly 'about.update.check': '检查更新';
  readonly 'about.update.recheck': '重新检查';
  readonly 'about.update.apply': '立即更新';
  readonly 'about.update.applied': '已更新到 {version}，重启 DSH 后生效';
  readonly 'about.update.dialog.title': '更新到 {version}';
  readonly 'about.update.dialog.from': '当前版本 {current}';
  readonly 'about.update.dialog.published': '本次更新 · {date}';
  readonly 'about.update.dialog.exactHint': '装的是 npm 上的精确版本 {version}。装完这个弹窗会提示重启，不会自己重启 DSH。';
  readonly 'about.update.dialog.loadingNotes': '正在获取更新说明…';
  readonly 'about.update.dialog.notesFailed': '获取更新说明失败：{error}（不影响更新）';
  readonly 'about.update.dialog.noNotes': '未找到 v{version} 的发布说明，可直接更新。';
  readonly 'about.update.dialog.notExact': '未找到 v{version} 的发布说明，以下为最新一条发布内容。';
  readonly 'about.update.dialog.viewOnGithub': '在 GitHub 查看全部版本';
  readonly 'about.update.dialog.viewReleaseOnGithub': '在 GitHub 查看此版本';
  readonly 'about.update.dialog.install': '立即更新';
  readonly 'about.update.dialog.installing': '正在更新，请稍候…';
  readonly 'about.update.dialog.done': '更新完成：已安装 v{version}。';
  readonly 'about.update.dialog.restart': '需完全退出并重启 DSH 才会生效';
  readonly 'about.update.code.invalidVersion': '版本号无效，未能更新。';
  readonly 'about.update.code.profileUnknown': '无法识别当前档案，请在 DSH 的插件页更新本插件。';
  readonly 'about.update.code.unsupportedProfile': '桌面端档案由桌面应用独占管理，请在 DSH 的插件页更新本插件。';
  readonly 'about.update.code.nonRegistryInstall': '当前是本机/开发来源安装（link/file/git），不会用 registry 版本覆盖它 —— 请在来源目录更新。';
  readonly 'about.update.code.notNewer': '目标版本不高于当前版本，无需更新。';
  readonly 'about.update.code.installFailed': '更新失败：{error}';
  readonly 'palette.group.action': '动作';
  readonly 'palette.group.library': '产物库';
  readonly 'palette.group.navigate': '前往';
  readonly 'palette.group.rescue': '处置';
  readonly 'palette.group.view': '视图';
  readonly 'palette.placeholder': '输入命令或搜索…';
  readonly 'palette.empty': '没有匹配的命令';
  readonly 'shell.runs.title': '运行';
  readonly 'environment.title': '环境';
  readonly 'environment.tab.health': '健康';
  readonly 'environment.tab.profiles': '档案';
  readonly 'environment.tab.space': '空间';
  readonly 'environment.tab.maintenance': '维护与诊断';
  readonly 'profiles.version.dsh': 'DSH {version}';
  readonly 'profiles.version.format': '会话格式 v{version}';
  readonly 'profiles.format.newer': '对话在此实例不可见';
  readonly 'profiles.format.older': '对话在该档案不可见';
  readonly 'nextSteps.sessionsRestart.hint': '写入 {count} 个会话文件；DSH 只在启动时建立会话列表与工作区投影 —— 桌面端退出应用重开，CLI 档案重启 dsh。';
  readonly 'import.source.title': '来源与兼容性';
  readonly 'import.source.dsh': 'DSH 版本：{source} → 本机 {target}';
  readonly 'import.source.platform': '平台：{source} → 本机 {target}';
  readonly 'import.source.schema': '备份格式：v{version}';
  readonly 'import.source.reasons': '判定依据';
  readonly 'import.sessionFormat.skipped': '本次按「跳过」处置未导入 {count} 条会话（格式版本高于本机 DSH，导入了也看不到）';
  readonly 'import.sessionFormat.retryPlan': '重新生成计划';
  readonly 'import.sessionFormat.option.abort': '中止导入（推荐）';
  readonly 'import.sessionFormat.hint.abort': '在计划阶段就停下，不写入任何内容。';
  readonly 'import.sessionFormat.option.skip': '跳过这些会话';
  readonly 'import.sessionFormat.hint.skip': '这些会话默认不勾选（可在内容选择器改回），其余分区照常导入。';
  readonly 'import.sessionFormat.option.guide': '仅提示，照常导入';
  readonly 'import.sessionFormat.hint.guide': '会话文件照常写入，但本机 DSH 里看不到这些对话。';
  readonly 'import.sessionFormat.title': '本机读不了的会话';
  readonly 'import.sessionFormat.blocked': '已按「中止」停止，未写入任何内容 —— 改选「跳过」或「仅提示」后重新生成计划。';
  readonly 'import.sessionFormat.summary': '包内 {count} 条会话是 v{newer} 格式，本机只支持 v{target}：DSH 会静默跳过，不报错也不出现在工作区';
  readonly 'import.sessionFormat.sampled': '格式体检是抽查：已检查 {checked} 条，另有 {skipped} 条未检查（未检查的按可读处理，不参与本次处置）';
  readonly 'import.sessionFormat.guide.upgrade': '把本档案的 DSH 升级到支持 v{newer} 的版本（当前支持 v{target}）后重新导入；或在导出机用不高于 v{target} 的 DSH 重新导出。';
  readonly 'import.sessionFormat.guide.doctor': '离线体检本机存量会话（只读）：';
  readonly 'import.sessionFormat.guide.copy': '复制离线体检命令';
  readonly 'import.sessionCompare.title': '与本机逐条比对';
  readonly 'import.sessionCompare.summary': '已比对 {compared} 条同名会话：一致 {identical}、包内更新 {packAhead}、本机更新 {localAhead}、分叉 {diverged}、本机没有 {fresh}';
  readonly 'import.sessionCompare.overwrite': '导入会覆盖掉本机 {units} 条会话里的 {events} 条新消息（这些内容只在本机、备份包里没有）—— 需要留下它们请先导出当前状态';
  readonly 'import.sessionCompare.hint': '导入是以备份包为准的恢复：同名会话会被包内版本替换，不做追加合并（双机日常同步请用同步通道）。';
  readonly 'import.sessionCompare.unreadable': '另有 {count} 条本机会话读不出来（格式或文件异常），未参与比对 —— 这不等于它们与包内一致。';
  readonly 'import.sessionCompare.attachmentsMissing': '包内 {count} 个被对话引用的附件没有随包（{ids} …）：恢复后这些图片/文件会显示为缺失。';
  readonly 'import.sessionCompare.sampled': '逐条比对是抽查：已比对 {compared} 条，另有 {skipped} 条未比对（未比对不代表一致）。';
  readonly 'import.sessionCompare.verdict.identical': '一致';
  readonly 'import.sessionCompare.verdict.packAhead': '包内更新';
  readonly 'import.sessionCompare.verdict.localAhead': '本机更新';
  readonly 'import.sessionCompare.verdict.diverged': '已分叉';
  readonly 'import.sessionCompare.verdict.fresh': '本机没有';
  readonly 'import.sessionCompare.verdict.unreadable': '读不出';
  readonly 'backupFiles.encryptedHint': '整包加密的备份：导入时需先输入备份密码解锁（文件本身没有损坏）';
  readonly 'library.expand': '展开 {name}';
  readonly 'library.moreActions': '更多操作';
  readonly 'backupFiles.inspectEncrypted': '这是整包加密的备份，无法直接查看内容：请点「导入」——向导会先让你输入备份密码解锁，解锁后即可看到包含的分区与差异。';
  readonly 'library.source.all': '全部';
  readonly 'library.kind.snapshot': '本机快照';
  readonly 'library.kind.backupFile': '备份文件';
  readonly 'library.kind.remote': '远端快照';
  readonly 'library.remoteDevice': '由 {device} 推送';
  readonly 'library.kind.market': '市场配置';
  readonly 'library.title': '产物库';
  readonly 'library.searchPlaceholder': '搜索文件名 / 备注 / 快照 id';
  readonly 'library.sourceFailed': '{count} 个来源读取失败';
  readonly 'library.snapshotsUnreadable': '快照目录读取失败：可能有快照读不出';
  readonly 'snapshots.planChanged': '环境在预览后发生了变化，恢复已取消 —— 请重新预览确认';
  readonly 'library.snapshotReferencedByRecovery': '该快照是事故恢复的回滚点，已拒绝删除（请先处理恢复事项）';
  readonly 'library.snapshotReferenceUnreadable': '读不到恢复引用清单，已保守拒绝删除（请重试）';
  readonly 'library.retry': '重试';
  readonly 'library.emptyFiltered': '没有匹配的产物';
  readonly 'library.empty': '暂无产物';
  readonly 'library.emptyHint': '本机快照、备份文件、远端快照与市场配置都汇总到这一页。先做一份备份，这里就有东西了。';
  readonly 'library.sort.time': '时间倒序';
  readonly 'library.sort.name': '名称';
  readonly 'library.sort.hint': '切换排序：时间倒序 / 名称';
  readonly 'library.delete': '删除';
  readonly 'library.remoteDeleteTitle': '删除远端快照';
  readonly 'library.remoteDeleteConfirm': '确认删除远端快照 {time}？该文件将从远端仓库中删除，不可恢复。';
  readonly 'library.remoteDeleteBaseline': '注意：这是当前的同步基线（本机上次同步到的那份）。删除不会改动本机配置，但下次同步会重新比对远端最新快照。';
  readonly 'library.remoteDeleted': '已删除远端快照';
  readonly 'library.summary.count': '共 {count} 个';
  readonly 'library.summary.filtered': '{shown} / {total} 个';
  readonly 'library.new.export': '手动导出';
  readonly 'library.new.import': '从文件导入';
  readonly 'library.new.market': '逛市场';
  readonly 'import.reason.crossPlatform': '跨平台：备份来自 {source}，本机是 {target}';
  readonly 'palette.rescue.recovery': '事故恢复';
  readonly 'palette.rescue.mode': '救援模式';
  readonly 'palette.rescue.rollback': '回滚点（工作区 + 会话回退）';
  readonly 'import.reason.schemaUnsupported': '包内 schema 版本 v{version} 超出本插件支持范围';
  readonly 'import.reason.missingSections': '备份声明但包内缺失 {count} 个分区：{sections}';
  readonly 'import.reason.sourceNewer': '备份来自更新的 DSH（{source} → 本机 {target}）：可能有本机不认识的配置';
  readonly 'import.reason.sourceOlder': '备份来自更旧的 DSH（{source} → 本机 {target}）：向后兼容';
  readonly 'foreign.source.title': '从其它 agent 导入';
  readonly 'foreign.source.hint': '读取本机已装的其它 agent 配置，先看清将导入什么，再交给既有的导入向导（分析只读，零写入）。';
  readonly 'foreign.source.subtitle': '读取本机已装的其它 agent 配置 · 分析只读，零写入';
  readonly 'foreign.source.detectedTitle': '检测到的来源';
  readonly 'foreign.source.detectedCount': '{count} 个';
  readonly 'foreign.source.undetectedToggle': '未检测到 {count} 个';
  readonly 'foreign.source.loading': '正在检测本机配置…';
  readonly 'foreign.source.empty': '未检测到任何可导入的其它 agent 配置。';
  readonly 'foreign.source.unknown': '未识别的来源。';
  readonly 'foreign.source.claude-code': 'Claude Code';
  readonly 'foreign.source.hermes': 'Hermes';
  readonly 'foreign.source.cursor': 'Cursor';
  readonly 'foreign.source.codex': 'Codex CLI';
  readonly 'foreign.source.copilot': 'GitHub Copilot CLI';
  readonly 'foreign.source.antigravity': 'Google Antigravity';
  readonly 'foreign.source.gemini': 'Gemini CLI';
  readonly 'foreign.source.reasonix': 'Reasonix';
  readonly 'foreign.source.opencode': 'OpenCode';
  readonly 'foreign.source.mimocode': 'MimoCode';
  readonly 'foreign.source.zcode': 'ZCode';
  readonly 'foreign.source.grokbuild': 'Grok Build';
  readonly 'foreign.source.openclaw': 'OpenClaw';
  readonly 'foreign.source.pi': 'Pi';
  readonly 'foreign.source.kimi': 'Kimi CLI';
  readonly 'foreign.source.kilocode': 'Kilo Code';
  readonly 'foreign.source.qoder': 'Qoder';
  readonly 'foreign.source.chatgpt': 'ChatGPT';
  readonly 'foreign.source.workbuddy': 'WorkBuddy';
  readonly 'foreign.source.qwen': '千问办公';
  readonly 'foreign.source.continue': 'Continue';
  readonly 'foreign.source.cline': 'Cline';
  readonly 'foreign.source.goose': 'Goose';
  readonly 'foreign.source.dsh4': 'DSH 会话日志（V4 代次）';
  readonly 'foreign.source.zed': 'Zed';
  readonly 'foreign.source.crush': 'Crush';
  readonly 'foreign.source.teleagent': 'TeleAgent';
  readonly 'foreign.source.trae': 'Trae';
  readonly 'foreign.source.vibe': 'Vibe';
  readonly 'foreign.source.dsh': 'DSH 会话日志（V0-V3 代次）';
  readonly 'foreign.action.import': '开始导入';
  readonly 'foreign.packing.title': '正在生成备份包';
  readonly 'foreign.packing.badge': '处理中';
  readonly 'foreign.packing.hint': '读取来源目录并写入一份临时 ZIP；宿主不回报打包进度，所以这里不显示百分比。完成后自动进入导入向导。';
  readonly 'foreign.action.refresh': '重新检测';
  readonly 'foreign.importFailed': '导入失败：{reason}';
  readonly 'foreign.previewTitle': '将导入的内容';
  readonly 'foreign.previewSections': '包含分区：{sections}';
  readonly 'foreign.previewDryRun': '只读预览 · 零写入';
  readonly 'foreign.previewReset': '来源已变化：上一次的产包结果作废，请重新「开始导入」。';
  readonly 'foreign.lossy.title': '已知有损';
  readonly 'foreign.lossy.hint': '下面三条是「外部配置 → bundle → 导入」这条流水线的既有行为：都不阻断导入，兼容性评分也不会为它们给出原因。';
  readonly 'foreign.lossy.applies': '本包适用';
  readonly 'foreign.lossy.notApplies': '本包不涉及';
  readonly 'foreign.credentialRefs': '需补录凭据 {count} 项（值未带出）';
  readonly 'foreign.credentialRefsNone': '无需补录凭据';
  readonly 'foreign.skipped': '未迁移 {count} 项';
  readonly 'foreign.skip.unsupported-hooks': 'settings 的 hooks：DSH 无对等结构，未迁移';
  readonly 'foreign.skip.unsupported-commands': '斜杠命令：与 DSH 提示词不是同一语义，本次未迁移';
  readonly 'foreign.skip.credentials-not-migrated': '凭据字段只记录名字，值不读取也不迁移';
  readonly 'foreign.skip.skill-missing-file': '技能目录缺少 SKILL.md，未迁移';
  readonly 'foreign.skip.skill-invalid-frontmatter': '技能 frontmatter 非法（缺 name/description 或不是合法 YAML），DSH 会静默丢弃，故未迁移';
  readonly 'foreign.skip.skill-invalid-name': '技能名含非法字符或路径穿越，未迁移';
  readonly 'foreign.skip.mcp-server-empty': 'MCP 条目既无 command 也无 url，未迁移';
  readonly 'foreign.skip.mcp-type-sse-coerced': 'MCP type=sse：按带 url 的 http 处理';
  readonly 'foreign.skip.mcp-credential-redacted': 'MCP 值里发现凭据字段：值已丢弃，只保留字段名与引用名';
  readonly 'foreign.skip.source-unreadable': '外部文件读不到、超限或解析失败';
  readonly 'foreign.skip.source-empty-file': '配置文件存在但为空（0 字节）：如实上报，不产出空分区';
  readonly 'foreign.skip.source-location-overridden': '配置位置被环境变量覆盖，按覆盖后的位置读取';
  readonly 'foreign.skip.session-cwd-derived': '会话记录里没有 cwd：按源侧目录名推导出工作目录，且该目录在本机确实存在（推不出来的一律按「缺少 cwd」跳过）';
  readonly 'foreign.skip.source-needs-explicit-path': '该来源没有自动探测位置：必须显式提供导出文件路径（自动探测永远不会命中）';
  readonly 'foreign.skip.session-format-version-unknown': '本机 DSH 会话格式版本未知：不猜版本，整批会话未迁移';
  readonly 'foreign.skip.session-format-unsupported': '本机 DSH 会话格式版本不受支持，该会话未迁移';
  readonly 'foreign.skip.session-missing-cwd': '会话记录缺少 cwd，无法归位到工作区';
  readonly 'foreign.skip.session-unsafe-id': '会话文件名不能作为安全路径段，未迁移';
  readonly 'foreign.skip.session-empty': '会话没有任何可迁移的事件';
  readonly 'foreign.skip.session-unparsable': '会话存在解析不出来的行，未迁移';
  readonly 'foreign.skip.unsupported-session-record': '该类型的会话记录本版不迁移';
  readonly 'foreign.skip.session-id-conflict': '同 id 会话已存在：不覆盖，跳过并保留本机既有的那条';
  readonly 'foreign.skip.skill-id-conflict': '技能重名：先到先得，其余跳过';
  readonly 'foreign.skip.sessions-not-migrated': '该来源的对话存储形态本版不迁移（只报告，不产出会话分区）';
  readonly 'foreign.skip.memory-report-only': '记忆文件只报告、不导入（正文不进备份包）';
  readonly 'foreign.skip.skill-category-flattened': '技能带分类层级：已压平为 DSH 的单层技能目录';
  readonly 'foreign.skip.legacy-rules-file': '旧式规则文件：DSH 无对等结构，只报告';
  readonly 'foreign.skip.instructions-merged': '多份指令源被合并为一个全局指令文件';
  readonly 'foreign.skip.instructions-override-selected': '命中更高优先级的指令文件（override），按它导入';
  readonly 'foreign.skip.trae-db-key-invalid': 'Trae 加密会话库的密钥对不上（换版或密钥被覆盖）：页面头校验不通过，本次未读出任何会话';
  readonly 'foreign.skip.trae-db-too-large': 'Trae 加密会话库超出本来源的体积上限：未解密，未读出任何会话（全局 1 GiB 上限未改动）';
  readonly 'foreign.skip.trae-db-decrypt-failed': 'Trae 加密会话库无法解密：文件被截断、不是 SQLCipher 形态或读取失败，本次未读出任何会话';
  readonly 'foreign.skip.trae-db-schema-mismatch': 'Trae 加密会话库解密成功但表结构不符（缺 chat_session / history_v2 或必需列）：不猜字段，本次未读出任何会话';
  readonly 'foreign.conflict.policy': '同 id 冲突不覆盖本机内容：跳过并逐条报告';
  readonly 'foreign.copyAgentPrompt': '复制转换提示词';
};
/** 字典键联合（注册处 compile-time 校验） */
type ConfigManagerKey = keyof typeof zh;
type ConfigManagerSectionProps = PropsRuntime<'settings.section'> & ConfigManagerSectionInjected & {
  t: TranslateNS<'dsh-sync-lite'>;
};
interface ExportViewProps {
  api: ConfigManagerApi;
  t: TranslateNS<'dsh-sync-lite'>;
  /**
   * P1-1b：勾选迁移预览用的展示层翻译器（`ui/i18n.ts` 的 UiT）。
   * 缺省时迁移提示整块不渲染（开关关着 / 旧宿主），导出页行为与改造前一致。
   */
  uiT?: UiT;
  /**
   * P1-1b：`previewIdentityMigration` 的结果（身份迁移会映射多少勾选、多少映射不上）。
   * 缺省 = 没有迁移事实 ⇒ 不渲染任何提示。**开关关着时宿主不会给这个值。**
   */
  identityMigration?: IdentityMigrationPreview;
}
interface ImportWizardViewProps {
  api: ConfigManagerApi;
  t: TranslateNS<'dsh-sync-lite'>;
}
interface SyncPanelProps {
  api: SyncApi;
  t: TranslateNS<'dsh-sync-lite-sync'>;
  cmT: TranslateNS<'dsh-sync-lite'>;
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Config Manager 表面文案。 */
    'dsh-sync-lite': ConfigManagerKey;
    /** 远程同步设置区块文案。 */
    'dsh-sync-lite-sync': SyncKey;
  }
}
/** 必需服务（fiber inject 等待 —— slots/locale 必须先就绪）。 */
export declare const inject: string[];
/**
 * 注册 Config Manager 设置页。
 * @param ctx - client root context（slots + locale 服务）。
 */
export declare function apply(ctx: Context): void;
export type { ConfigManagerApiError, ConfigManagerKey, ConfigManagerSectionProps, DownloadResult, ExportViewProps, ImportWizardViewProps, ServiceStatus, SyncKey, SyncPanelProps, UploadResponse };

		return module.exports;
	}
});