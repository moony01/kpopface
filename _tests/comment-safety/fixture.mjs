import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const databaseImage = 'public.ecr.aws/supabase/postgres:17.6.1.166';
const restImage = 'public.ecr.aws/supabase/postgrest:v14.5';
export const publicFields = ['id', 'created_at', 'nickname', 'content', 'face_type', 'parent_id'];
export const table = '/kft_comments?select=' + publicFields.join(',');
const sqlFile = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

function docker(args, input) {
    return execFileSync('docker', ['--host', 'unix:///var/run/docker.sock', ...args], {
        env: { PATH: process.env.PATH },
        encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 30_000
    });
}

async function ready(operation) {
    let last;
    for (let tries = 0; tries < 80; tries++) {
        try {
            if (operation()) return;
        } catch (error) {
            last = error;
        }
        await wait(250);
    }
    throw new Error('Synthetic service did not become ready', { cause: last });
}

export async function openFixture({ phase = 'emergency', idType = 'bigint', baselineCheck, beforeRelease } = {}) {
    const runId = randomUUID().slice(0, 8);
    const database = 'kft-comments-db-' + runId;
    const rest = 'kft-comments-api-' + runId;
    const jwtSecret = randomBytes(32).toString('hex');
    let databaseStarted = false;
    let restStarted = false;

    function token(claims = {}) {
        const parts = [{ alg: 'HS256', typ: 'JWT' }, {
            role: 'anon', exp: Math.floor(Date.now() / 1000) + 1800, ...claims
        }].map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.');
        return parts + '.' + createHmac('sha256', jwtSecret).update(parts).digest('base64url');
    }

    function sql(input) {
        return docker(['exec', '-i', database, 'psql', '-XqAt', '-h', '127.0.0.1', '-U', 'fixture_admin',
            '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], input).trim();
    }

    function request(method, path, { headers, body } = {}) {
        const args = ['exec', '-i', database, 'curl', '-qgsSi', '--max-time', '4', '-X', method];
        for (const [name, value] of new Headers(headers)) {
            args.push('-H', value ? name + ': ' + value : name + ';');
        }
        if (body !== undefined) args.push('--data-binary', '@-');
        args.push('http://127.0.0.1:3017' + path);
        const response = docker(args, body);
        const boundary = response.indexOf('\r\n\r\n');
        const [statusLine, ...rawHeaders] = response.slice(0, boundary).split('\r\n');
        const resultHeaders = new Headers();
        for (const line of rawHeaders) {
            const index = line.indexOf(':');
            resultHeaders.append(line.slice(0, index), line.slice(index + 1).trim());
        }
        const status = Number(statusLine.split(' ')[1]);
        const text = response.slice(boundary + 4);
        return { status, headers: resultHeaders, body: text, data: text ? JSON.parse(text) : null };
    }

    function api(method, path, { key, body, headers } = {}) {
        const outgoing = new Headers(headers);
        if (key) outgoing.set('authorization', 'Bearer ' + key);
        if (body !== undefined) outgoing.set('content-type', 'application/json');
        return request(method, path, { headers: outgoing, body: body === undefined ? undefined : JSON.stringify(body) });
    }

    function close() {
        try {
            if (restStarted) docker(['rm', '-fv', rest]);
        } finally {
            if (databaseStarted) docker(['rm', '-fv', database]);
        }
    }

    try {
        docker(['run', '-d', '--pull=never', '--network', 'none', '--name', database,
            '--user', 'postgres', '--tmpfs', '/fixture:uid=100,gid=101,mode=0700',
            '--entrypoint', '/bin/sh', databaseImage, '-ec',
            'initdb -D /fixture/pg -U fixture_admin --auth=trust >/dev/null; exec postgres -D /fixture/pg -h 127.0.0.1 -k /fixture']);
        databaseStarted = true;
        await ready(() => sql('SELECT 1;') === '1');
        sql(idType === 'integer' ? sqlFile('baseline.sql').replaceAll('bigint', 'integer') : sqlFile('baseline.sql'));
        baselineCheck?.(sql);
        if (phase === 'previous' || phase === 'emergency') {
            sql(sqlFile('emergency.sql'));
            if (phase === 'previous') {
                sql('REVOKE INSERT (nickname, password, content, face_type, parent_id) ON public.kft_comments FROM anon, authenticated;');
            }
        } else if (phase === 'pre57' || phase === 'release') {
            sql(idType === 'integer' ? sqlFile('pre57-grants.sql').replaceAll('bigint', 'integer') : sqlFile('pre57-grants.sql'));
            beforeRelease?.(sql);
            if (phase === 'release') {
                sql(sqlFile('../../_ops/comment-safety/57-preserve-deleted-parent.sql'));
            }
        } else {
            throw new Error('Unrecognized comment fixture phase');
        }
        docker(['run', '-d', '--pull=never', '--name', rest, '--network', 'container:' + database,
            '-e', 'PGRST_DB_URI=postgres://authenticator@127.0.0.1:5432/postgres',
            '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_JWT_SECRET=' + jwtSecret,
            '-e', 'PGRST_SERVER_PORT=3017', '-e', 'PGRST_SERVER_HOST=127.0.0.1', restImage]);
        restStarted = true;
        await ready(() => api('GET', table).status === 200);
        return { request, api, sql, close, token };
    } catch (error) {
        close();
        throw error;
    }
}

export function sdkTransport(fixture, calls) {
    return async (input, init) => {
        const url = new URL(input);
        if (url.origin !== 'http://127.0.0.1:3017' || !url.pathname.startsWith('/rest/v1/')) {
            throw new Error('Synthetic SDK transport permits only the local REST path');
        }
        const result = fixture.request(init.method, url.pathname.slice('/rest/v1'.length) + url.search, init);
        calls?.push({ url, init, result });
        return new Response(result.body || null, { status: result.status, headers: result.headers });
    };
}
