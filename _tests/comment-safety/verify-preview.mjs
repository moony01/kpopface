import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { candidateId, previewAppSource } from './emergency-case.mjs';
import { publicFields } from './fixture.mjs';
import { appSource } from './sdk.mjs';

const origin = 'http://127.0.0.1:3817';
const priorCacheGet = '5cd12388b6c04e264300e2902aa22bc79c3a2355b57839582c78edc97c026f2f';
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

async function read(path, query, headers) {
    const url = new URL(path, origin);
    for (const [key, value] of Object.entries(query || {})) url.searchParams.set(key, value);
    const response = await fetch(url, { headers, redirect: 'error' });
    return { status: response.status, headers: response.headers, bytes: Buffer.from(await response.arrayBuffer()) };
}

function publicRead(query, headers) {
    return read('/rest/v1/kft_comments', { select: publicFields.join(','), ...query }, headers);
}

function rows(result) {
    const data = JSON.parse(result.bytes);
    for (const row of data) assert.deepEqual(Object.keys(row).sort(), [...publicFields].sort());
    return data;
}

function evidence(result) {
    return {
        http: result.status, range: result.headers.get('content-range'), sha256: sha256(result.bytes)
    };
}

const meta = JSON.parse((await read('/evidence.json')).bytes);
assert.equal(meta.sha256, candidateId(), 'Running fixture must match the UI candidate tested on disk');
assert.equal(meta.phase, 'release-57');
assert.equal(meta.migrationSha256, sha256(readFileSync(new URL('../../_ops/comment-safety/57-preserve-deleted-parent.sql', import.meta.url))));
assert.equal(meta.readOnly, true);
assert.equal(meta.pagination.pageSize, 10);
assert.deepEqual(meta.seed.map(entry => [entry.version, entry.kind, entry.status, entry.row, entry.parent_id]), [
    ['cached', 'original', 201, 6, null], ['cached', 'reply', 201, 7, 3],
    ['candidate', 'original', 201, 8, null], ['candidate', 'reply', 201, 9, 3]
]);

const proof = {
    candidate: meta.sha256,
    migrationSha256: meta.migrationSha256,
    previousCandidate: meta.previousCandidate,
    cachedCommit: meta.cached,
    sdk: meta.sdk,
    seed: meta.seed,
    clients: {}
};

for (const client of ['candidate', 'cached']) {
    const js = await read('/comment.js', { client });
    assert.equal(js.status, 200);
    const source = appSource(client);
    const expected = previewAppSource(client);
    assert.equal(js.bytes.equals(Buffer.from(expected)), true);
    assert.equal(sha256(js.bytes), meta.js[client]);
    if (client === 'cached') assert.equal(sha256(js.bytes), priorCacheGet, 'Cached JS changed from prior QA');

    const listProof = [];
    const allRows = new Map();
    let first;
    for (const offset of [0, 10, 0]) {
        const order = client === 'cached' ? 'created_at.desc' : 'created_at.desc,id.desc';
        const rootReplyOrder = client === 'cached' ? 'created_at.asc' : 'created_at.asc,id.asc';
        const root = await publicRead({ parent_id: 'is.null', order, offset, limit: 10 }, { Prefer: 'count=exact' });
        assert.equal(root.status, 206);
        const data = rows(root);
        assert.equal(data.length, offset === 0 ? 10 : 3);
        assert.equal(root.headers.get('content-range'), offset === 0 ? '0-9/13' : '10-12/13');
        const rootIds = data.map(row => row.id);
        const replies = await publicRead({ parent_id: 'in.(' + rootIds.join(',') + ')', order: rootReplyOrder });
        assert.equal(replies.status, 200);
        const children = rows(replies);
        assert.ok(children.every(row => rootIds.includes(row.parent_id)));
        for (const row of [...data, ...children]) allRows.set(row.id, row);
        const entry = {
            offset, root: evidence(root), replies: evidence(replies), rootIds,
            replyParentPairs: children.map(row => [row.id, row.parent_id])
        };
        listProof.push(entry);
        if (!first) first = entry;
        else if (offset === 0) assert.deepEqual(entry, first, 'Page and reply re-reads must be byte stable');
    }

    for (const seed of meta.seed) assert.equal(allRows.get(seed.row)?.parent_id, seed.parent_id);
    const deleted = allRows.get(meta.deletedParent);
    assert.deepEqual([deleted.nickname, deleted.content, deleted.parent_id], ['', '', null]);
    assert.deepEqual(meta.preservedReplies.map(id => allRows.get(id)?.parent_id), [1, 1]);
    proof.clients[client] = { sourceJsSha256: sha256(source), servedJsSha256: sha256(js.bytes), listProof };
}

const denied = await read('/rest/v1/kft_comments', { select: 'password' });
assert.equal(denied.status, 401);
proof.passwordSelect = { http: denied.status };
console.log(JSON.stringify(proof, null, 2));
