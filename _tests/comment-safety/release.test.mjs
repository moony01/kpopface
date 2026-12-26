import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { submitComment } from './emergency-case.mjs';
import { openFixture, publicFields, table } from './fixture.mjs';

function rpc(fixture, name, body, expected) {
    const result = fixture.api('POST', '/rpc/' + name, { body });
    assert.equal(result.status, 200);
    assert.equal(result.data, expected);
}

function read(fixture, filter) {
    const result = fixture.api('GET', table + filter);
    assert.equal(result.status, 200);
    for (const row of result.data) assert.deepEqual(Object.keys(row).sort(), [...publicFields].sort());
    return result.data;
}

for (const [phase, idType] of [['pre57', 'bigint'], ['release', 'bigint'], ['release', 'integer']]) {
    test('both direct-insert clients and existing management contract on ' + phase + ' (' + idType + ')', { timeout: 60_000 }, async (t) => {
        const fixture = await openFixture({ phase, idType, beforeRelease(sql) {
            if (phase !== 'pre57') return;
            const migration = readFileSync(new URL('../../_ops/comment-safety/57-preserve-deleted-parent.sql', import.meta.url), 'utf8');
            sql('GRANT SELECT (password) ON public.kft_comments TO anon;');
            assert.throws(() => sql(migration), /57: existing column permissions/);
            sql('REVOKE SELECT (password) ON public.kft_comments FROM anon;');
            assert.equal(sql("SELECT to_regnamespace('kft_comment_57') IS NULL;"), 't');
            assert.equal(sql("SELECT count(*) FROM public.kft_comments;"), '5');
        } });
        t.after(fixture.close);

        for (const version of ['cached', 'candidate']) {
            for (const parent of [null, 3]) {
                const content = version + (parent === null ? ' 57 root' : ' 57 reply');
                const submitted = await submitComment(fixture, version, content, parent);
                assert.equal(submitted.calls.length, 1);
                const [call] = submitted.calls;
                assert.equal(call.url.pathname, '/rest/v1/kft_comments');
                assert.equal(call.result.status, 201);
                assert.equal(call.result.body, '');
                const [stored] = read(fixture, '&content=eq.' + encodeURIComponent(content));
                assert.equal(stored.parent_id, parent);
                rpc(fixture, 'update_comment', { row_id: stored.id, password_input: 'fixture-only', new_content: 'Guest changed' }, true);
                assert.equal(read(fixture, '&id=eq.' + stored.id)[0].content, 'Guest changed');
            }
        }

        assert.ok([401, 403].includes(fixture.api('GET', '/kft_comments?select=password').status));
        assert.ok([401, 403].includes(fixture.api('PATCH', '/kft_comments?id=eq.1', { body: { content: 'forbidden' } }).status));
        assert.ok([401, 403].includes(fixture.api('DELETE', '/kft_comments?id=eq.1').status));

        const parent = read(fixture, '&id=eq.1');
        const children = read(fixture, '&parent_id=eq.1&order=id');
        for (const password_input of ['wrong', '', null, 'bob-fixture']) {
            rpc(fixture, 'delete_comment', { row_id: 1, password_input }, false);
            rpc(fixture, 'update_comment', { row_id: 1, password_input, new_content: 'forbidden' }, false);
        }
        assert.deepEqual(read(fixture, '&id=eq.1'), parent);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);

        if (phase !== 'release') return;

        // Even a broader INSERT grant must not let the client forge the new marker.
        fixture.sql('GRANT INSERT (deleted_at) ON public.kft_comments TO anon;');
        const forged = fixture.api('POST', '/kft_comments', { body: [{
            nickname: 'Fixture', password: 'fixture-only', content: 'Forged marker',
            face_type: 'unknown', parent_id: null, deleted_at: '2026-01-01T00:00:00Z'
        }] });
        assert.equal(forged.status, 400);
        assert.deepEqual(read(fixture, '&content=eq.Forged%20marker'), []);
        fixture.sql('REVOKE INSERT (deleted_at) ON public.kft_comments FROM anon;');

        const bytesBefore = fixture.sql("SELECT encode(sha256(convert_to(password, 'UTF8')), 'hex') FROM public.kft_comments WHERE id = 1;");
        rpc(fixture, 'delete_comment', { row_id: 1, password_input: 'alice-fixture' }, true);
        const [placeholder] = read(fixture, '&id=eq.1');
        assert.deepEqual([placeholder.nickname, placeholder.content, placeholder.face_type], ['', '', 'unknown']);
        assert.equal(fixture.sql("SELECT encode(sha256(convert_to(password, 'UTF8')), 'hex') FROM public.kft_comments WHERE id = 1;"), bytesBefore);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);
        rpc(fixture, 'update_comment', { row_id: 1, password_input: 'alice-fixture', new_content: 'forbidden' }, false);
        rpc(fixture, 'delete_comment', { row_id: 1, password_input: 'alice-fixture' }, false);
        const rejected = await submitComment(fixture, 'cached', 'Forbidden new child', 1);
        assert.equal(rejected.calls[0].result.status, 409);
        assert.deepEqual(read(fixture, '&content=eq.Forbidden%20new%20child'), []);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);

        rpc(fixture, 'update_comment', { row_id: 2, password_input: 'bob-fixture', new_content: 'My own reply' }, true);
        assert.equal(read(fixture, '&id=eq.2')[0].content, 'My own reply');
        rpc(fixture, 'delete_comment', { row_id: 2, password_input: 'bob-fixture' }, true);
        assert.deepEqual(read(fixture, '&id=eq.2'), []);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), [children[1]]);
        assert.equal(read(fixture, '&id=eq.1')[0].content, '');
    });
}

test('a failed placeholder write rolls back and keeps the parent and all children', { timeout: 60_000 }, async (t) => {
    const fixture = await openFixture({ phase: 'release', beforeRelease(sql) {
        sql("ALTER TABLE public.kft_comments ADD CONSTRAINT fixture_requires_public_name CHECK (nickname <> '');");
    }});
    t.after(fixture.close);
    const before = read(fixture, '&id=in.(1,2,4)&order=id');
    const result = fixture.api('POST', '/rpc/delete_comment', { body: { row_id: 1, password_input: 'alice-fixture' } });
    assert.equal(result.status, 400);
    assert.deepEqual(read(fixture, '&id=in.(1,2,4)&order=id'), before);
});
