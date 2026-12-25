/** 默认档案名：只有它使用历史根 `<dataDir>/sync`（零迁移） */
export declare const SYNC_DEFAULT_PROFILE = "web";
/** 非默认档案的作用域父目录（在 dataDir 下与历史 `sync/` 平级） */
export declare const SYNC_SCOPES_DIR_NAME = "sync-profiles";
/**
 * 同步 token 的 DSH credentials 引用名（POSIX env-var 形态，满足 CredentialRef 品牌要求）。
 * token 只经 credentialRef 读写（写入由请求体触发，读取在每次 git 网络操作时 resolve），
 * 永不进 repoUrl / argv / commit / 同步文件 / 日志。
 */
export declare const SYNC_CREDENTIAL_REF = "DSH_SYNC_LITE_SYNC_TOKEN";
/**
 * WebDAV 通道口令的独立 DSH credentials 引用（与 git token 槽位分离）。
 * 口令只经 credentialRef 读写，永不进 URL / 请求头 / 日志。
 */
export declare const SYNC_WEBDAV_CREDENTIAL_REF = "DSH_SYNC_LITE_SYNC_WEBDAV_PASSWORD";
/**
 * 同步快照「加密密码 / 解密密码」的 DSH credentials 引用名前缀（按通道各自独立）。
 *
 * 为什么放 DSH credentials：加密/解密密码跨会话必须可用（否则每次推送都要重新输入），
 * 但**绝不允许**写进 sync-selection.json 一类同步文件（那等于把密码推上远端）。
 * 引用名形如 DSH_SYNC_LITE_SYNC_ENCRYPT_PASSWORD_GIT。
 */
export declare const SYNC_ENCRYPT_PASSWORD_REF_PREFIX = "DSH_SYNC_LITE_SYNC_ENCRYPT_PASSWORD";
export declare const SYNC_DECRYPT_PASSWORD_REF_PREFIX = "DSH_SYNC_LITE_SYNC_DECRYPT_PASSWORD";
/**
 * 导出页「备份加密密码」的 DSH credentials 引用名（跨重启记忆）。
 *
 * 与同步密码同一安全口径：值只经 credentialRef 写入 DSH credentials（导出执行路由的
 * 请求体触发），状态路由只回「是否已保存」布尔 —— 值绝不进 manifest / 备份 / 日志 / 响应。
 */
export declare const EXPORT_PASSWORD_REF = "DSH_SYNC_LITE_EXPORT_PASSWORD";
/** 导入页「备份解密密码」的 DSH credentials 引用名（跨重启记忆；安全口径同上）。 */
export declare const IMPORT_PASSWORD_REF = "DSH_SYNC_LITE_IMPORT_PASSWORD";
/**
 * 归一档案名：非法 / 缺省一律回落默认档案。
 *
 * 为什么回落而不是抛错：档案名来自宿主（`host.profile`）；一个坏名字不该让插件在
 * 启动期炸掉，写出历史根（默认作用域）也仍是一致的状态，最多是「没分档」。
 */
export declare function normalizeSyncProfile(raw: unknown): string;
/** 档案名 → 凭据后缀（`Test1` → `__TEST1`；默认档案 → 空串，保持历史槽位名） */
export declare function syncScopeSuffix(profile: unknown): string;
/**
 * 把「历史（不带后缀）」凭据槽位名映射到某档案。
 *
 * 只接受已经算好的历史名（调用点仍是 `SYNC_CREDENTIAL_REF` / `cloudSecretRef(x)` 那些常量），
 * 因此全仓槽位名仍然一处声明，不会出现第二套命名规则。
 */
export declare function scopedSyncRef(ref: string, profile: unknown): string;
/** ('ENCRYPT'|'DECRYPT', 'git'|'webdav'|...) → 该通道的凭据引用名（可按档案加后缀）。 */
export declare function syncPasswordRef(kind: 'ENCRYPT' | 'DECRYPT', channel: string, profile?: unknown): string;
/** 一个档案的同步作用域（由 `syncScopeFor` 产出，纯数据 + 派生槽位名）。 */
export interface SyncScope {
    /** 归一后的档案名（非法名回落默认档案） */
    profile: string;
    /** 是否默认档案（= 历史根，路径零迁移） */
    isDefault: boolean;
    /** 全机一份的同步根：只用来读 `backup-schedule.json`，**不要**用它读同步配置 */
    rootDir: string;
    /** 本档案的同步作用域目录：同步引擎的全部状态都在这里 */
    dir: string;
    /** 本档案的 git / GitHub token 槽位 */
    tokenRef: string;
    /** 本档案的 WebDAV 口令槽位 */
    webdavPasswordRef: string;
    /** 历史槽位名 → 本档案槽位名（云端点密钥等按需映射） */
    scopeRef(ref: string): string;
    /** 本档案的加密 / 解密密码槽位 */
    passwordRef(kind: 'ENCRYPT' | 'DECRYPT', channel: string): string;
}
/**
 * 由插件数据根与档案名算出同步作用域。
 *
 * @param dataDir 插件数据根（`$DSH_HOME/dsh-sync-lite` 或 `config.dataDir`）
 * @param profile 宿主给的档案名（`host.profile`）；缺省 / 非法 = 默认档案
 */
export declare function syncScopeFor(dataDir: string, profile?: unknown): SyncScope;
/**
 * 只有作用域目录、没有档案作用域的装配面（测试夹具 / 手工装配）→ 历史单作用域语义。
 *
 * 语义是**等价**而非猜测：历史布局里「作用域目录」就是默认档案的作用域（rootDir === dir），
 * 槽位名也就是历史槽位名。因此这里给出的是「默认档案」这一确定的解释，不碰档案判定。
 * 生产路径一律走 `syncScopeFor(dataDir, profile)`；类型上 `RoutesEnv.syncScope` 是必填的，
 * 漏传只可能出现在 `as never` 之类的未类型化夹具里。
 */
export declare function syncScopeOrDefault(syncDir: string, scope?: SyncScope): SyncScope;
/**
 * 从同步作用域目录还原该目录所属的档案作用域。
 *
 * 只给仅有 `syncDir` 的装配面使用（v2 host-diff / timeline 等）：
 * - `<dataDir>/sync-profiles/<profile>` → 与写入端 `syncScopeFor(dataDir, profile)` 完全一致；
 * - 默认目录 `<dataDir>/sync` 与测试/历史用的顶层临时目录 → `syncScopeOrDefault(syncDir)`，
 *   保持默认档案无后缀槽位与历史行为逐字不变。
 *
 * 不提供跨档案回退：非默认目录只返回它自己的 scope，槽位缺失就是缺失。
 */
export declare function syncScopeFromDir(syncDir: string): SyncScope;
/**
 * 首次启用某档案的作用域时，从历史根继承的文件。
 *
 * 继承哪些：同步目标与「怎么同步」的配置（sync-config / cloud / selection / autosync / ui-prefs）
 * —— 这些档案在此前就是共用历史根的配置，不继承 = 升级后同步「凭空未配置」。
 *
 * **不继承**：`work/`（git 工作副本，按新目标重克隆即可；复制一份反而会指向旧 origin）、
 * `incoming/`、`snapshots/`（远端内容缓存）、`sync-state.json` 与 `sync-history.json`
 * （那是本机同步流水；复制等于伪造「我在另一档案里同步过」）。
 */
export declare const SYNC_SCOPE_ADOPT_FILES: readonly ['sync-config.json', 'sync-cloud-config.json', 'sync-selection.json', 'sync-autosync.json', 'ui-prefs.json'];
/**
 * 采纳已处理标记（放在作用域目录内）。
 *
 * 为什么不能用「目录存在」当已采纳：`apply()` 启动时会先 `mkdirSync(syncDir)` 保证目录存在，
 * 这样任何非默认档案在启动瞬间就“已采纳”，历史配置与凭据永远搬不过来。
 * 判据改成独立标记：空目录（刚 mkdir 出来）仍算首次；有内容的目录不再复制、不覆盖。
 */
export declare const SYNC_SCOPE_ADOPT_MARKER = ".sync-scope-adopted";
/** 历史槽位名 → 新档案槽位名（采纳时按「值只在进程内搬一次」复制，绝不落盘）。 */
export declare function syncScopeLegacyCredentialRefs(scope: SyncScope): Array<{
    from: string;
    to: string;
}>;
/**
 * 采纳历史根：非默认档案首次启动、自己的作用域目录还不存在时，把历史配置复制一份过来。
 *
 * 幂等由作用域目录内的 `SYNC_SCOPE_ADOPT_MARKER` 决定：标记存在即跳过。
 * 首次判断不看「目录存在与否」—— `apply()` 会在调用前先建出空目录：
 *  - 目录不存在或为空：首次采纳，只复制白名单里仍不存在的文件（绝不覆盖）；
 *  - 目录已存在且有内容、但没有标记（旧版本或用户自建）：视为已在使用，不复制也不覆盖，只补标记。
 * 任何单个文件复制或标记写入失败都只记日志、不影响其它文件 ——
 * 采纳是尽力而为的兼容动作，绝不能让插件启动失败。
 *
 * @returns 实际复制过来的文件名（未采纳 / 已采纳时为空数组）
 */
export declare function adoptLegacySyncScope(scope: SyncScope, log?: (message: string) => void): Promise<string[]>;
