import { BROWSER_SESSION_CODE, HOST_TRUST_UNAVAILABLE_CODE, LOOPBACK_ONLY_CODE, UNTRUSTED_AUTHORITY_CODE, } from '../core/access-mode.js';
import { redact } from '../security/redaction.js';
import { clearRequestTrustResolver, setRequestTrustResolver } from './kit.js';
/** 无委托可用时的兜底（与改造前逐字一致）。 */
const LOOPBACK_ONLY = Object.freeze({
    status: 403,
    message: 'forbidden: loopback-only',
    code: LOOPBACK_ONLY_CODE,
});
function describe(error) {
    return error instanceof Error ? error.message : String(error);
}
function browserSessionRejection() {
    return { status: 401, message: 'unauthorized: browser-session', code: BROWSER_SESSION_CODE };
}
function untrustedAuthorityRejection() {
    return { status: 403, message: 'forbidden: untrusted-authority', code: UNTRUSTED_AUTHORITY_CODE };
}
const HOST_TRUST_UNAVAILABLE_REJECTION = Object.freeze({
    status: 503,
    message: 'service unavailable: host-trust-unavailable',
    code: HOST_TRUST_UNAVAILABLE_CODE,
});
/**
 * 解释 `connection.admit(request)` 的同步返回值。
 * 返回 `'malformed'` 表示非预期形状/未知 rejection（调用方记 warn 并 fail-closed）。
 */
function interpretAdmission(verdict) {
    if (verdict === null || typeof verdict !== 'object' || Array.isArray(verdict))
        return 'malformed';
    const record = verdict;
    // Promise/thenable：宿主类型是同步返回，绝不等待/放行
    if (typeof record['then'] === 'function')
        return 'malformed';
    const hasPeer = Object.prototype.hasOwnProperty.call(record, 'peer');
    const hasRejection = Object.prototype.hasOwnProperty.call(record, 'rejection');
    if (hasPeer === hasRejection)
        return 'malformed';
    if (hasPeer) {
        const peer = record['peer'];
        // PeerScope 是对象接口：非 null、非数组的 object 才放行（false/0/字符串等畸形值 fail-closed）
        if (typeof peer !== 'object' || peer === null || Array.isArray(peer))
            return 'malformed';
        return undefined;
    }
    const rejection = record['rejection'];
    if (rejection === 401)
        return browserSessionRejection();
    if (rejection === 403)
        return untrustedAuthorityRejection();
    if (rejection === 503)
        return HOST_TRUST_UNAVAILABLE_REJECTION;
    return 'malformed';
}
/**
 * 构造「非回环请求」的信任判定。
 *
 * @param readConnection 惰取 connection 服务（调用期读取：本插件 apply 时宿主服务可能还没组合）
 * @param log 诊断出口（判定抛错时留一行，随后 fail-closed）
 */
export function createHostRequestTrust(readConnection, log) {
    return (request) => {
        let service;
        try {
            // ctx.get 在插件已卸载 / 服务组合中会抛（不是返回 undefined）—— 围栏抛错会绕过
            // endpoint 的 try/catch 落到 webserver 的空体 400，所以这里自己接住。
            service = readConnection();
        }
        catch (error) {
            log?.warn('reading the connection service threw; falling back to loopback-only: ' + redact(describe(error)));
            return LOOPBACK_ONLY;
        }
        if (service === null || typeof service !== 'object')
            return LOOPBACK_ONLY;
        const candidate = service;
        let admitFn;
        try {
            admitFn = candidate.admit;
        }
        catch (error) {
            log?.warn('reading connection.admit threw; falling back to loopback-only: ' + redact(describe(error)));
            return LOOPBACK_ONLY;
        }
        if (typeof admitFn === 'function') {
            let verdict;
            try {
                // 成员调用：宿主的方法依赖 this（browserAuth / trustedHosts），抽出来单独调会丢绑定。
                verdict = admitFn.call(candidate, request);
            }
            catch (error) {
                log?.warn('connection.admit threw; falling back to loopback-only: ' + redact(describe(error)));
                return LOOPBACK_ONLY;
            }
            let admission;
            try {
                admission = interpretAdmission(verdict);
            }
            catch {
                admission = 'malformed';
            }
            if (admission === 'malformed') {
                log?.warn('connection.admit returned an unexpected result; falling back to loopback-only');
                return LOOPBACK_ONLY;
            }
            return admission;
        }
        // 只有 admit 不是函数时才读取旧方法（避免未来宿主对已移除属性定义抛错 getter 时误伤可用的 admit）
        let legacyFn;
        try {
            legacyFn = candidate.requestRejection;
        }
        catch (error) {
            log?.warn('reading connection.requestRejection threw; falling back to loopback-only: ' + redact(describe(error)));
            return LOOPBACK_ONLY;
        }
        if (typeof legacyFn !== 'function')
            return LOOPBACK_ONLY;
        let verdict;
        try {
            // 成员调用：宿主的方法依赖 this（browserAuth / trustedHosts），抽出来单独调会丢绑定。
            verdict = legacyFn.call(candidate, request);
        }
        catch (error) {
            log?.warn('connection.requestRejection threw; falling back to loopback-only: ' + redact(describe(error)));
            return LOOPBACK_ONLY;
        }
        if (verdict === undefined)
            return undefined;
        return verdict === 401 ? browserSessionRejection() : untrustedAuthorityRejection();
    };
}
/**
 * 把宿主信任面装进 kit 围栏（组合根只需一行）。
 *
 * 用 ctx.effect 安装 = 卸载/重载插件时自动卸回严格回环，不残留上一实例的判定闭包
 * （闭包捕获的是旧 ctx：旧实例卸载后它读到的 connection 服务可能是失效引用）。
 */
export function installHostRequestTrust(ctx, log) {
    ctx.effect(() => {
        const resolver = createHostRequestTrust(() => ctx.get('connection'), log);
        setRequestTrustResolver(resolver);
        // 只撤自己装的那一个：另一实例（bundle + 隔离 profile）可能已经覆盖了委托。
        return () => clearRequestTrustResolver(resolver);
    }, 'config-manager: request trust');
}
//# sourceMappingURL=request-trust.js.map