import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';

const sdkPath = join(homedir(), '.cache/kft-comment-fixture/supabase-js-2.39.3.cjs');
const sdkIntegrity = '+exuGmToMCgcfiTDu+P+1aCmlH2Mis7lstkjVmVHdwvJqtNNqhxMreqsIe6bVstn';

export function sdkBytes() {
    const file = readFileSync(sdkPath);
    if (createHash('sha384').update(file).digest('base64') !== sdkIntegrity) {
        throw new Error('SDK does not match the deployed layout integrity');
    }
    return file;
}

export function appSource(version) {
    if (version === 'cached') {
        return execFileSync('git', ['show', '0b155b3:static/js/comment.js'], {
            cwd: new URL('../../', import.meta.url),
            encoding: 'utf8'
        });
    }
    return readFileSync(new URL('../../static/js/comment.js', import.meta.url), 'utf8');
}

function loadSdk() {
    const sandbox = {
        URL, Headers, Request, Response, TextEncoder, TextDecoder, WebSocket,
        fetch: () => Promise.reject(new Error('Network is disabled in the SDK fixture')),
        document: { currentScript: { tagName: 'SCRIPT', src: 'http://127.0.0.1/fixture-sdk.js' } },
        setTimeout, clearTimeout, setInterval, clearInterval
    };
    sandbox.self = sandbox;
    sandbox.window = sandbox;
    sandbox.location = new URL('http://127.0.0.1/fixture');
    vm.runInNewContext(sdkBytes().toString(), sandbox, { filename: 'supabase-2.39.3.cjs' });
    return sandbox.supabase;
}

export function fixtureApp(version, { origin, apiKey, fetch, fields, alerts = [], document }) {
    const sdk = loadSdk();
    const context = {
        window: {
            supabase: {
                createClient: () => sdk.createClient(origin, apiKey, {
                    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
                    global: { fetch }
                })
            }
        },
        document: document || {
            readyState: 'loading', documentElement: { lang: 'en' }, addEventListener() {},
            getElementById: (id) => fields[id] || null
        },
        console: { log() {}, warn() {}, error() {} },
        alert: (message) => alerts.push(message)
    };
    vm.createContext(context);
    vm.runInContext(appSource(version), context, { filename: 'comment-' + version + '.js' });
    return context;
}

export function commentFields(nickname, password, content) {
    return Object.fromEntries(Object.entries({ nickname, password, content, facetype: 'SM' })
        .map(([name, value]) => ['cmt-' + name, { value, focus() {} }]));
}
