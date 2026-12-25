export interface WebPortBox {
    value: number | null;
}
export interface WebServerPortLike {
    readonly port: number | undefined;
}
export interface WebPortHostLike {
    webPort?: number;
}
export interface WebPortLog {
    warn(message: string): void;
}
export interface WebPortEffectContext {
    effect(callback: () => () => void, label: string): unknown;
    get(name: string): unknown;
}
export interface AppReadyLike {
    onReady(listener: () => void): () => void;
}
export interface InstallWebPortOptions {
    webServer: WebServerPortLike;
    webPort: WebPortBox;
    host: WebPortHostLike;
    ctx: WebPortEffectContext;
    onReady: () => void;
    log?: WebPortLog;
}
/**
 * 端口就绪后写入 `webPort.value` / `host.webPort` 并触发 `onReady`（重新自报带端口的心跳）。
 * 端口已就绪时立即执行；否则挂到 `appReady.onReady`（可随插件卸载取消）。
 */
export declare function installWebPortWhenReady(opts: InstallWebPortOptions): void;
