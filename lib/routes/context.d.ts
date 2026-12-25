/**
 * 路由组的显式依赖契约（零反向 import `../index.ts`）。
 *
 * 瘦身版：只保留「导入/恢复 + 远程同步（git/S3）」两组路由需要的字段。
 * 唯一构造点：src/index.ts 的 makeRouteEnv()（返回 `RouteEnvInferred`）。
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { CredentialProvider } from '@deepseek-ai/dsh-credentials';
import type { BootSafetyReport } from '../core/boot-safety.ts';
import type { Importer } from '../core/importer.ts';
import type { MsgFunc } from '../core/messages.ts';
import type { MigrationKind, MigrationResult, MigrationStore } from '../core/migration-history.ts';
import type { JournalRunContext } from '../core/phase3-host.ts';
import type { RunRegistry } from '../core/run-registry.ts';
import type { SessionMetaIndex } from '../core/session-meta.ts';
import type { ConfigAdapter, HostContext, Portability } from '../core/types.ts';
import type { GitHubAuthRest } from '../market/github-repos.ts';
import type { SectionId } from '../schema/types.ts';
import type { SectionRiskTier } from '../sync/auto-apply-sections.ts';
import type { GitWorkDirFacts } from '../sync/git/git-transport.ts';
import type { DeviceFlowStore, GitHubAuthClient } from '../sync/github-auth.ts';
import type { SyncConfig, SyncTransportType } from '../sync/sync-config.ts';
import type { SyncEngine } from '../sync/sync-engine.ts';
import type { SyncScope } from '../sync/sync-scope.ts';
import type { SyncSelection, SyncSelectionMode } from '../sync/sync-selection.ts';
import type { SyncSessionStore } from '../sync/sync-session.ts';
import type { MutationLockContext } from '../utils/env-lock.ts';
import type { ZipSafetyLimits } from '../utils/zip.ts';
export type SelectionView = {
    mode: SyncSelectionMode;
    sections: SectionId[];
    sessionsLimit: number;
    sessionsInclude: string[];
    pluginDataInclude?: string[];
    pluginAssetsInclude?: string[];
    encrypt: boolean;
    includeSecrets: boolean;
    deletePlugins: boolean;
    installPlugins: boolean;
};
/** 宿主上下文面向路由组的最小契约（`ConfigManagerHostContext` 结构兼容，零 `../index.ts` 依赖）。 */
export interface RoutesHostContext extends HostContext {
    readonly language: 'zh' | 'en';
    readonly profile: string;
    readonly profileDir: string;
    webPort?: number;
}
export type RouteEnvInferred = {
    adapters: ConfigAdapter<unknown>[];
    bootSafetyAudit: () => Promise<BootSafetyReport>;
    cancelDecisionTimeoutMs: number;
    credentials: CredentialProvider;
    githubAuth: GitHubAuthClient;
    githubClientId: string | undefined;
    githubClientSecret: string | undefined;
    githubFlows: DeviceFlowStore;
    history: MigrationStore;
    host: RoutesHostContext;
    knownSyncSectionIds: Set<SectionId>;
    makeImporter: (limits?: ZipSafetyLimits) => Importer;
    makeSyncEngine: (cfg: SyncConfig, engineOpts?: {
        optInSections?: readonly SectionId[];
    }) => SyncEngine;
    meGitHubRest: GitHubAuthRest;
    meTokenProvider: () => Promise<string>;
    msg: MsgFunc;
    prepareSync: (body: Record<string, unknown>) => Promise<SyncConfig>;
    resolveSyncPassword: (ref: string) => Promise<string | undefined>;
    roots: string[];
    runAbortControllers: Map<string, AbortController>;
    runCancels: Map<string, {
        signal: AbortController;
        settle: (d: 'rollback' | 'keep') => void;
        decided: boolean;
    }>;
    runs: RunRegistry;
    selectionCache: Partial<Record<SyncTransportType, SyncSelection>>;
    selectionOptInSections: (channel: SyncTransportType, onlyAuto?: boolean) => SectionId[];
    selectionView: (channel: SyncTransportType) => Promise<SelectionView>;
    selectionViewByChannel: () => Promise<Record<SyncTransportType, SelectionView>>;
    syncCredentialsByChannelView: () => Promise<Record<SyncTransportType, {
        encryptPasswordConfigured: boolean;
        decryptPasswordConfigured: boolean;
    }>>;
    syncDir: string;
    syncPasswordConfigured: (ref: string) => Promise<boolean>;
    syncRootDir: string;
    syncScope: SyncScope;
    syncSectionCatalog: {
        id: SectionId;
        displayName: string;
        portability: Portability;
        defaultIncluded: boolean;
        riskTier: SectionRiskTier;
        autoSyncEligible: boolean;
    }[];
    syncSessions: SyncSessionStore;
    syncWorkDir: {
        inspect: (repoUrl: string, opts?: {
            detail?: boolean;
            subdir?: string;
        }) => Promise<{
            facts: GitWorkDirFacts;
        } | {
            error: string;
        }>;
        rebuild: (repoUrl: string, mode: 'relink' | 'adopt' | 'reclone', subdir?: string) => Promise<GitWorkDirFacts>;
    };
    sessionHealth: {
        homeDir: string;
        targetFormatVersion: () => number | undefined;
        workspaceKeys: () => Promise<ReadonlySet<string>>;
        knownSessionIds: () => Promise<ReadonlySet<string>>;
        sessionMeta: (ids: readonly string[]) => Promise<SessionMetaIndex>;
    };
    tmpDir: string;
    tryAppendHistory: (raw: {
        kind: MigrationKind;
        result: MigrationResult;
        sections: string[];
        operationId?: string;
        snapshotId?: string;
        runId?: string;
        source: 'api' | 'autosync' | 'backup-scheduler' | 'recovery' | 'cli' | 'internal';
        summary: string;
        error?: string;
    }) => Promise<string | undefined>;
    withMutationGate: (op: string, handler: (req: IncomingMessage, res: ServerResponse, lockCtx?: MutationLockContext, journalCtx?: JournalRunContext) => Promise<void>, opts?: {
        journaled?: boolean;
        deferredSnapshot?: boolean;
        tracked?: boolean;
    }) => ((req: IncomingMessage, res: ServerResponse) => Promise<void>);
};
export type RoutesEnv = RouteEnvInferred;
