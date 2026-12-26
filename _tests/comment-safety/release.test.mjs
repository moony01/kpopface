import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { submitComment } from './emergency-case.mjs';
import { openFixture, publicFields, table } from './fixture.mjs';

const migration = readFileSync(new URL('../../_ops/comment-safety/57-preserve-deleted-parent.sql', import.meta.url), 'utf8');

// Compare table, existing column and RPC ACLs, ownership, RLS flags and policies.
function permissions(sql) {
    return sql(`
        SELECT relowner, relacl, relrowsecurity, relforcerowsecurity
        FROM pg_class WHERE oid = 'public.kft_comments'::regclass;
        SELECT attname, attacl FROM pg_attribute WHERE attrelid = 'public.kft_comments'::regclass
            AND attnum > 0 AND attname <> 'deleted_at' ORDER BY attnum;
        SELECT * FROM pg_policy WHERE polrelid = 'public.kft_comments'::regclass ORDER BY oid;
        SELECT oid, proowner, proacl FROM pg_proc WHERE pronamespace = 'public'::regnamespace
            AND proname IN ('update_comment', 'delete_comment') ORDER BY oid;
    `);
}

function storedRows(sql) {
    return sql("SELECT encode(sha256(convert_to(json_agg(c ORDER BY id)::text, 'UTF8')), 'hex') FROM public.kft_comments c;");
}

function checkDirectAccess(fixture, role, phase, t) {
    const key = fixture.token({ role });
    const before = storedRows(fixture.sql);
    assert.equal(fixture.sql(`
        SET ROLE ${role};
        SELECT row_security_active('public.kft_comments'),
            has_table_privilege('public.kft_comments', 'INSERT'),
            has_table_privilege('public.kft_comments', 'UPDATE'),
            has_table_privilege('public.kft_comments', 'DELETE');
    `), 't|t|t|t');
    const columns = [...publicFields, 'updated_at'];
    const visible = fixture.api('GET', table + ',updated_at&order=id', { key });
    assert.equal(visible.status, 200);
    assert.equal(visible.data.length, 5);
    assert.deepEqual(Object.keys(visible.data[0]).sort(), columns.sort());
    for (const name of phase === 'release' ? ['password', 'deleted_at'] : ['password']) {
        assert.ok([401, 403].includes(fixture.api('GET', '/kft_comments?select=' + name, { key }).status));
    }
    for (const method of ['PATCH', 'DELETE']) {
        const response = fixture.api(method, '/kft_comments?id=eq.1&select=id', {
            key, headers: { Prefer: 'return=representation' },
            body: method === 'PATCH' ? { content: 'forbidden' } : undefined
        });
        assert.equal(response.status, 200);
        assert.deepEqual(response.data, []);
        assert.equal(storedRows(fixture.sql), before);
        assert.deepEqual(fixture.api('GET', table + ',updated_at&order=id', { key }).data, visible.data);
    }
    t.diagnostic(role + ' RLS active, INSERT/UPDATE/DELETE granted, PATCH/DELETE each returned 0 rows, all rows unchanged');
}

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
        let before;
        const fixture = await openFixture({ phase, idType, beforeRelease(sql) {
            before = permissions(sql);
        } });
        t.after(fixture.close);
        assert.equal(permissions(fixture.sql), before);
        for (const role of ['anon', 'authenticated']) checkDirectAccess(fixture, role, phase, t);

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
                const timestamp = () => fixture.sql('SELECT extract(epoch FROM updated_at) FROM public.kft_comments WHERE id = ' + stored.id);
                const originalTime = Number(timestamp());
                rpc(fixture, 'update_comment', { row_id: stored.id, password_input: 'fixture-only', new_content: 'Guest changed' }, true);
                assert.deepEqual(read(fixture, '&id=eq.' + stored.id), [{ ...stored, content: 'Guest changed' }]);
                assert.ok(Number(timestamp()) > originalTime, 'stored updated_at must advance');
            }
        }
        t.diagnostic('cached and candidate root/reply inserts 201, RPC edits persisted with later updated_at and unchanged relationships');

        const parent = read(fixture, '&id=eq.1');
        const children = read(fixture, '&parent_id=eq.1&order=id');
        const unchanged = storedRows(fixture.sql);
        for (const password_input of ['wrong', '', null, 'bob-fixture']) {
            rpc(fixture, 'delete_comment', { row_id: 1, password_input }, false);
            rpc(fixture, 'update_comment', { row_id: 1, password_input, new_content: 'forbidden' }, false);
        }
        assert.equal(storedRows(fixture.sql), unchanged);
        assert.deepEqual(read(fixture, '&id=eq.1'), parent);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);

        if (phase !== 'release') return;

        for (const new_content of ['', '   ', null]) {
            rpc(fixture, 'update_comment', { row_id: 2, password_input: 'bob-fixture', new_content }, false);
            assert.equal(storedRows(fixture.sql), unchanged);
        }

        await t.test('nested replies to a live reply return 409 / 23503 with public and stored rows unchanged', async () => {
            const rows = read(fixture, '&order=id');
            assert.equal(children[0].id, 2);
            assert.equal(children[0].parent_id, 1);
            assert.ok(children[0].content && parent[0].content);
            for (const version of ['cached', 'candidate']) {
                const { calls } = await submitComment(fixture, version, 'Nested reply', 2);
                assert.equal(calls.length, 1);
                assert.equal(calls[0].result.status, 409);
                assert.equal(calls[0].result.data.code, '23503');
                assert.deepEqual(read(fixture, '&order=id'), rows);
                assert.equal(storedRows(fixture.sql), unchanged);
            }
        });

        // Table-level INSERT must not let the client forge the new marker.
        const forged = fixture.api('POST', '/kft_comments', { body: [{
            nickname: 'Fixture', password: 'fixture-only', content: 'Forged marker',
            face_type: 'unknown', parent_id: null, deleted_at: '2026-01-01T00:00:00Z'
        }] });
        assert.equal(forged.status, 400);
        assert.deepEqual(read(fixture, '&content=eq.Forged%20marker'), []);
        assert.equal(storedRows(fixture.sql), unchanged);

        const childTimes = () => fixture.sql('SELECT id, updated_at FROM public.kft_comments WHERE parent_id = 1 ORDER BY id;');
        const timesBefore = childTimes();
        const bytesBefore = fixture.sql("SELECT encode(sha256(convert_to(password, 'UTF8')), 'hex') FROM public.kft_comments WHERE id = 1;");
        rpc(fixture, 'delete_comment', { row_id: 1, password_input: 'alice-fixture' }, true);
        const [placeholder] = read(fixture, '&id=eq.1');
        assert.deepEqual([placeholder.nickname, placeholder.content, placeholder.face_type], ['', '', 'unknown']);
        assert.equal(placeholder.created_at, parent[0].created_at);
        assert.equal(fixture.sql("SELECT encode(sha256(convert_to(password, 'UTF8')), 'hex') FROM public.kft_comments WHERE id = 1;"), bytesBefore);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);
        assert.equal(childTimes(), timesBefore);
        const marked = storedRows(fixture.sql);
        rpc(fixture, 'update_comment', { row_id: 1, password_input: 'alice-fixture', new_content: 'forbidden' }, false);
        rpc(fixture, 'delete_comment', { row_id: 1, password_input: 'alice-fixture' }, false);
        const rejected = await submitComment(fixture, 'cached', 'Forbidden new child', 1);
        assert.equal(rejected.calls[0].result.status, 409);
        assert.deepEqual(read(fixture, '&content=eq.Forbidden%20new%20child'), []);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), children);
        assert.equal(storedRows(fixture.sql), marked);

        rpc(fixture, 'update_comment', { row_id: 2, password_input: 'bob-fixture', new_content: 'My own reply' }, true);
        assert.equal(read(fixture, '&id=eq.2')[0].content, 'My own reply');
        rpc(fixture, 'delete_comment', { row_id: 2, password_input: 'bob-fixture' }, true);
        assert.deepEqual(read(fixture, '&id=eq.2'), []);
        assert.deepEqual(read(fixture, '&parent_id=eq.1&order=id'), [children[1]]);
        assert.equal(read(fixture, '&id=eq.1')[0].content, '');
        t.diagnostic('rejected edits preserved content, updated_at and relations. Parent marker preserved both replies and independent child management');
    });
}

test('a failed placeholder write rolls back and keeps the parent and all children', { timeout: 60_000 }, async (t) => {
    const fixture = await openFixture({ phase: 'release', beforeRelease(sql) {
        sql("ALTER TABLE public.kft_comments ADD CONSTRAINT fixture_requires_public_name CHECK (nickname <> '');");
    }});
    t.after(fixture.close);
    const before = read(fixture, '&id=in.(1,2,4)&order=id');
    const stored = storedRows(fixture.sql);
    const result = fixture.api('POST', '/rpc/delete_comment', { body: { row_id: 1, password_input: 'alice-fixture' } });
    assert.equal(result.status, 400);
    assert.deepEqual(read(fixture, '&id=in.(1,2,4)&order=id'), before);
    assert.equal(storedRows(fixture.sql), stored);
});

test('unsafe catalog states abort, including late DDL failure, then the same SQL can be retried', { timeout: 60_000 }, async (t) => {
    const fixture = await openFixture({ phase: 'pre57' });
    t.after(fixture.close);
    const { sql } = fixture;
    const state = () => [
        permissions(sql), storedRows(sql),
        sql(`SELECT to_regnamespace('kft_comment_57') IS NULL,
                EXISTS (SELECT FROM pg_attribute WHERE attrelid = 'public.kft_comments'::regclass AND attname = 'deleted_at');
            SELECT pg_get_functiondef(oid) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
                AND proname IN ('update_comment', 'delete_comment') ORDER BY oid;`)
    ];
    const accessError = /57: direct comment changes/;
    const dropPolicy = 'DROP POLICY unsafe ON public.kft_comments;';
    const cases = [
        ['RLS disabled', 'ALTER TABLE public.kft_comments DISABLE ROW LEVEL SECURITY;',
            /57: expected existing RLS/, 'ALTER TABLE public.kft_comments ENABLE ROW LEVEL SECURITY;', 'anon', 'UPDATE'],
        ['anon UPDATE', 'CREATE POLICY unsafe ON public.kft_comments FOR UPDATE TO anon USING (true);',
            accessError, dropPolicy, 'anon', 'UPDATE'],
        ['authenticated DELETE', 'CREATE POLICY unsafe ON public.kft_comments FOR DELETE TO authenticated USING (true);',
            accessError, dropPolicy, 'authenticated', 'DELETE'],
        ['PUBLIC ALL', 'CREATE POLICY unsafe ON public.kft_comments FOR ALL TO PUBLIC USING (true);',
            accessError, dropPolicy, 'anon', 'DELETE'],
        ['inherited UPDATE', `CREATE ROLE fixture_editors; GRANT fixture_editors TO authenticated;
            CREATE POLICY unsafe ON public.kft_comments FOR UPDATE TO fixture_editors USING (true);`,
            accessError, dropPolicy + ' DROP ROLE fixture_editors;', 'authenticated', 'UPDATE'],
        ['BYPASSRLS', 'ALTER ROLE anon BYPASSRLS;', accessError, 'ALTER ROLE anon NOBYPASSRLS;', 'anon', 'UPDATE'],
        ['password exposed', 'GRANT SELECT (password) ON public.kft_comments TO anon;',
            /57: existing column permissions/, 'REVOKE SELECT (password) ON public.kft_comments FROM anon;'],
        ['missing timestamp default', 'ALTER TABLE public.kft_comments ALTER COLUMN updated_at DROP DEFAULT;',
            /57: expected updated_at/, 'ALTER TABLE public.kft_comments ALTER COLUMN updated_at SET DEFAULT now();'],
        ['schema collision after RPC changes', 'CREATE SCHEMA kft_comment_57;',
            /schema "kft_comment_57" already exists/, 'DROP SCHEMA kft_comment_57;']
    ];
    const initial = read(fixture, '&order=id');
    for (const [name, setup, error, reset, role, action] of cases) {
        await t.test(name + ' leaves the schema, permissions, RPCs and rows unchanged', () => {
            sql(setup);
            const before = state();
            try {
                if (role) {
                    const write = action === 'DELETE' ? 'DELETE FROM public.kft_comments'
                        : "UPDATE public.kft_comments SET content = 'unsafe'";
                    assert.equal(sql(`BEGIN; SET LOCAL ROLE ${role};
                        WITH changed AS (${write} WHERE id = 5 RETURNING id) SELECT count(*) FROM changed;
                        ROLLBACK;`), '1', 'unsafe fixture must actually permit direct changes');
                }
                assert.throws(() => sql(migration), error);
                assert.deepEqual(state(), before);
            } finally {
                sql(reset);
            }
        });
    }
    sql(migration);
    assert.equal(sql("SELECT to_regnamespace('kft_comment_57') IS NOT NULL;"), 't');
    assert.deepEqual(read(fixture, '&order=id'), initial);
});
