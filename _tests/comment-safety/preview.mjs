import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { candidateId, previewAppSource, seedPreviewPagination, submitComment } from './emergency-case.mjs';
import { openFixture, table } from './fixture.mjs';
import { sdkBytes } from './sdk.mjs';

const hash = candidateId();
const migrationSha256 = createHash('sha256')
    .update(readFileSync(new URL('../../_ops/comment-safety/57-preserve-deleted-parent.sql', import.meta.url))).digest('hex');
if (process.argv.includes('--hash')) {
    console.log(hash);
    process.exit(0);
}

const localUrl = 'http://127.0.0.1:3817';
const fixture = await openFixture({ phase: 'release' });
const policy = [
    "default-src 'none'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
    "connect-src 'self'", "img-src 'self' data:", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'"
].join('; ');

function result(res, status, type, content) {
    res.writeHead(status, {
        'Content-Type': type, 'Content-Security-Policy': policy, 'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'
    });
    res.end(content);
}

try {
    const sdk = sdkBytes();
    const stylesheet = readFileSync(new URL('../../static/css/comment-v3.css', import.meta.url));
    const include = readFileSync(new URL('../../_includes/comment_section_en.html', import.meta.url), 'utf8');
    const card = include.slice(include.indexOf('<div class="comment-unified-card">'), include.lastIndexOf('</div>'));
    const key = fixture.token({ exp: Math.floor(Date.now() / 1000) + 24 * 60 * 60 });
    const scripts = {};
    const seed = [];
    for (const version of ['cached', 'candidate']) {
        scripts[version] = previewAppSource(version);
        for (const [kind, parentId] of [['original', null], ['reply', 3]]) {
            const content = version + ' preview ' + kind;
            const submission = await submitComment(fixture, version, content, parentId);
            const [call] = submission.calls;
            if (call?.result.status !== 201 || call.result.body !== '') {
                throw new Error('Synthetic preview registration failed for ' + version + ' ' + kind);
            }
            const [row] = fixture.api('GET', table + '&content=eq.' + encodeURIComponent(content)).data;
            if (!row || row.parent_id !== parentId) throw new Error('Synthetic preview re-read failed');
            seed.push({ version, kind, status: call.result.status, row: row.id, parent_id: row.parent_id });
        }
    }

    const deletion = fixture.api('POST', '/rpc/delete_comment', {
        body: { row_id: 1, password_input: 'alice-fixture' }
    });
    if (deletion.data !== true) throw new Error('Synthetic preview could not prepare the deleted parent');
    seedPreviewPagination(fixture);
    const pageSize = 10;
    const pages = [0, pageSize].map((offset) => {
        const response = fixture.api('GET', table + '&parent_id=is.null&order=created_at.desc,id.desc'
            + '&offset=' + offset + '&limit=' + pageSize, { headers: { Prefer: 'count=exact' } });
        return { offset, rows: response.data.length, range: response.headers.get('content-range') };
    });
    const evidence = {
        phase: 'release-57', migrationSha256, sha256: hash, source: '3fde18d', cached: '0b155b3', sdk: '2.39.3',
        previousCandidate: 'a32112f31bddc47d3d875d8152da2e7ef9927f29a66263ad944f96383d2741ee',
        js: Object.fromEntries(Object.entries(scripts).map(([version, script]) =>
            [version, createHash('sha256').update(script).digest('hex')])),
        pagination: { pageSize, pages },
        seed, deletedParent: 1, preservedReplies: [2, 4], readOnly: true
    };
    const config = [
        'const originalCreateClient = window.supabase.createClient;',
        'window.supabase.createClient = () => originalCreateClient(window.location.origin, ' + JSON.stringify(key) + ', {',
        '  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },',
        '  global: { fetch(input, init) {',
        '    const target = new URL(input, location.origin);',
        '    if (target.origin !== location.origin || target.pathname !== "/rest/v1/kft_comments") {',
        '      return Promise.reject(new Error("Only the synthetic comments endpoint is available"));',
        '    }',
        '    return fetch(target, init);',
        '  } }',
        '});'
    ].join('\n');

    const server = createServer((req, res) => {
        if (req.method !== 'GET') {
            res.setHeader('Allow', 'GET');
            result(res, 405, 'application/json', '{"message":"Read-only synthetic preview"}');
            return;
        }
        const route = new URL(req.url, localUrl);
        const version = route.searchParams.get('client') === 'cached' ? 'cached' : 'candidate';
        if (route.pathname === '/') {
            result(res, 200, 'text/html; charset=utf-8', [
                '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
                '<title>Kpopface synthetic comment preview</title><link rel="stylesheet" href="/comments.css">',
                '<body><h1>Comment compatibility: synthetic preview</h1>',
                '<nav><a href="/?client=candidate">Candidate</a> · <a href="/?client=cached">Deployed cache</a> · <a href="/evidence.json">Fixture evidence</a></nav>',
                '<p>Client: ' + version + '. The preview is read-only. The fixture has two pages of originals, including posts and replies submitted by both clients.</p>',
                '<div class="comment-section-wrapper">' + card + '</div>',
                '<script src="/fixture-sdk.js"></script><script src="/config.js"></script>',
                '<script src="/comment.js?client=' + version + '"></script></body></html>'
            ].join('\n'));
        } else if (route.pathname === '/fixture-sdk.js') {
            result(res, 200, 'text/javascript; charset=utf-8', sdk);
        } else if (route.pathname === '/config.js') {
            result(res, 200, 'text/javascript; charset=utf-8', config);
        } else if (route.pathname === '/comments.css') {
            result(res, 200, 'text/css; charset=utf-8', stylesheet);
        } else if (route.pathname === '/comment.js') {
            result(res, 200, 'text/javascript; charset=utf-8', scripts[version]);
        } else if (route.pathname === '/evidence.json') {
            result(res, 200, 'application/json', JSON.stringify(evidence));
        } else if (route.pathname === '/rest/v1/kft_comments') {
            try {
                const headers = new Headers();
                for (const name of ['accept', 'accept-profile', 'apikey', 'authorization', 'prefer', 'range', 'range-unit', 'x-client-info']) {
                    if (req.headers[name]) headers.set(name, req.headers[name]);
                }
                const upstream = fixture.request('GET', '/kft_comments' + route.search, { headers });
                for (const name of ['content-range', 'range-unit', 'preference-applied']) {
                    if (upstream.headers.has(name)) res.setHeader(name, upstream.headers.get(name));
                }
                result(res, upstream.status, upstream.headers.get('content-type') || 'application/json', upstream.body);
            } catch {
                result(res, 502, 'application/json', '{"message":"Synthetic REST unavailable"}');
            }
        } else {
            result(res, 404, 'text/plain; charset=utf-8', 'Not found');
        }
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(3817, '127.0.0.1', resolve);
    });
    console.log('Release 57 read-only synthetic preview: ' + localUrl);
    console.log('51 UI candidate SHA-256 ' + hash + '; release SQL SHA-256 ' + migrationSha256);
    function close() {
        server.close();
        server.closeAllConnections();
        fixture.close();
    }
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
} catch (error) {
    fixture.close();
    throw error;
}
