import assert from 'node:assert/strict';
import test from 'node:test';
import { candidateId, seedPreviewPagination, submitComment } from './emergency-case.mjs';
import { openFixture, publicFields, sdkTransport, table } from './fixture.mjs';
import { fixtureApp } from './sdk.mjs';
import { commentDomFixture } from './comment-dom-fixture.mjs';

const legacy = { nickname: 'Fixture author', password: 'fixture-only', content: 'Direct original', face_type: 'SM', parent_id: null };

function verifyProjection(rows) {
    for (const row of rows) assert.deepEqual(Object.keys(row).sort(), [...publicFields].sort());
}

function verifySdkInsert(submission, content, parentId, status) {
    const { calls, apiKey, fields } = submission;
    assert.equal(calls.length, 1);
    const [{ url, init, result }] = calls;
    const headers = new Headers(init.headers);
    assert.equal(init.method, 'POST');
    assert.equal(url.pathname, '/rest/v1/kft_comments');
    assert.equal(url.searchParams.get('columns'), '"nickname","password","content","face_type","parent_id"');
    assert.equal(headers.get('content-profile'), 'public');
    assert.equal(headers.get('content-type'), 'application/json');
    assert.equal(headers.get('prefer'), '');
    assert.equal(headers.get('x-client-info'), 'supabase-js-web/2.39.3');
    assert.ok(headers.get('apikey') === apiKey);
    assert.ok(headers.get('authorization') === 'Bearer ' + apiKey);
    assert.deepEqual(JSON.parse(init.body), [{ ...legacy, content, parent_id: parentId }]);
    assert.equal(result.status, status);
    if (status === 201) {
        assert.equal(result.body, '');
        assert.equal(fields['cmt-content'].value, '');
    } else {
        assert.equal(fields['cmt-content'].value, content);
    }
}

function denied(response) {
    assert.ok([401, 403, 404].includes(response.status), 'Expected rejection, received ' + response.status);
}

test('the former RPC-only candidate rejects the real cached SDK insert', { timeout: 60_000 }, async (t) => {
    const fixture = await openFixture({ phase: 'previous' });
    t.after(fixture.close);
    for (const [content, parentId] of [['Previous root', null], ['Previous reply', 3]]) {
        const submission = await submitComment(fixture, 'cached', content, parentId);
        verifySdkInsert(submission, content, parentId, 401);
        assert.equal(submission.calls[0].result.data.code, '42501');
        assert.deepEqual(fixture.api('GET', table + '&content=eq.' + encodeURIComponent(content)).data, []);
    }
});

test('emergency 51 candidate in an isolated PostgreSQL and PostgREST fixture', { timeout: 120_000 }, async (t) => {
    let baseline;
    const fixture = await openFixture({ phase: 'emergency', baselineCheck(sql) {
        baseline = sql([
            'BEGIN; SET LOCAL ROLE anon;',
            "SELECT has_column_privilege(current_user, 'public.kft_comments', 'password', 'SELECT'),",
            "       has_table_privilege(current_user, 'public.kft_comments', 'UPDATE');",
            "SELECT public.delete_comment(1, 'alice-fixture');",
            'SELECT count(*) FROM public.kft_comments WHERE id IN (1, 2, 4);',
            'ROLLBACK;'
        ].join('\n'));
    } });
    t.after(fixture.close);
    const get = (path = table, headers) => fixture.api('GET', path, { headers });
    const write = (method, path, body, headers) => fixture.api(method, path, { body, headers });
    const rpc = (name, payload, expected) => {
        const response = write('POST', '/rpc/' + name, payload);
        assert.equal(response.status, 200);
        assert.equal(response.data, expected);
    };

    await t.test('pre-hardening fixture reproduces broad grants and cascading deletion', () => {
        assert.equal(baseline, 't|t\nt\n0');
    });

    await t.test('cached projection, exact count, pagination, and reply relationships stay compatible', () => {
        const cached = table + '&parent_id=is.null&order=created_at.desc';
        const cachedFirst = get(cached, { Range: '0-1', Prefer: 'count=exact' });
        assert.equal(cachedFirst.status, 206);
        assert.equal(cachedFirst.headers.get('content-range'), '0-1/3');
        assert.deepEqual(cachedFirst.data.map(row => row.id).sort(), [3, 5]);

        const ordered = cached + ',id.desc';
        const first = get(ordered, { Range: '0-1', Prefer: 'count=exact' });
        const second = get(ordered, { Range: '2-3', Prefer: 'count=exact' });
        assert.deepEqual(first.data.map(row => row.id), [5, 3]);
        assert.deepEqual(second.data.map(row => row.id), [1]);
        const replies = get(table + '&parent_id=in.(5,3,1)&order=created_at.asc,id.asc');
        assert.deepEqual(replies.data.map(row => [row.id, row.parent_id]), [[2, 1], [4, 1]]);
        verifyProjection([...cachedFirst.data, ...first.data, ...second.data, ...replies.data]);
    });

    await t.test('cached and candidate JS each insert a root and a reply to a pre-existing root and re-read them', async () => {
        for (const version of ['cached', 'candidate']) {
            for (const [content, parentId] of [[version + ' original', null], [version + ' reply', 3]]) {
                const submission = await submitComment(fixture, version, content, parentId);
                verifySdkInsert(submission, content, parentId, 201);
                const result = get(table + '&content=eq.' + encodeURIComponent(content));
                assert.equal(result.data.length, 1);
                assert.equal(result.data[0].parent_id, parentId);
                verifyProjection(result.data);
                rpc('update_comment', {
                    row_id: result.data[0].id, password_input: legacy.password, new_content: content + ' edited'
                }, true);
                assert.equal(get(table + '&id=eq.' + result.data[0].id).data[0].content, content + ' edited');
            }
        }
    });


    await t.test('candidate arrows page forward and back with accessible names and a single current page', async () => {
        seedPreviewPagination(fixture);
        rpc('delete_comment', { row_id: 1, password_input: 'alice-fixture' }, true);

        const { document, fields, control } = commentDomFixture();
        const prev = control();
        const next = control();
        const numbers = control();
        const currentNumber = control();
        numbers.contains = (element) => element === currentNumber;
        numbers.querySelector = (selector) => selector === '[aria-current="page"]' ? currentNumber : null;
        Object.defineProperty(next, 'disabled', {
            get() { return this.isDisabled; },
            set(disabled) {
                this.isDisabled = disabled;
                if (disabled && document.activeElement === this) control().focus();
            }
        });
        const list = control();
        const count = control();
        fields['comment-list'] = list;
        fields['comment-count'] = count;
        fields['page-numbers'] = numbers;
        fields['pagination-container'] = {
            style: {},
            querySelector: (selector) => selector === '.prev' ? prev : next
        };

        const calls = [];
        const app = fixtureApp('candidate', {
            origin: 'http://127.0.0.1:3017', apiKey: fixture.token(), document, fetch: sdkTransport(fixture, calls)
        });
        const roots = () => calls.filter(call => call.url.searchParams.get('parent_id') === 'is.null');
        const replies = () => calls.filter(call => call.url.searchParams.get('parent_id')?.startsWith('in.'));

        await app.window.fetchComments();
        const firstHtml = list.innerHTML;
        assert.equal(count.innerText, 13);
        assert.equal(prev.attributes.get('aria-label'), 'Previous page');
        assert.equal(next.attributes.get('aria-label'), 'Next page');
        assert.equal(prev.disabled, true);
        assert.equal(next.disabled, false);
        assert.match(numbers.innerHTML, /aria-label="Page 1" aria-current="page"/);
        assert.match(numbers.innerHTML, /aria-label="Page 2"/);
        assert.equal(roots()[0].result.headers.get('content-range'), '0-9/13');
        assert.match(firstHtml, /Fixture first page reply/);

        next.focus();
        await next.onclick();
        assert.equal(document.activeElement, currentNumber);
        assert.match(numbers.innerHTML, /aria-label="Page 2" aria-current="page"/);
        assert.equal((numbers.innerHTML.match(/aria-current/g) || []).length, 1);
        assert.equal(next.disabled, true);
        assert.equal(prev.disabled, false);
        assert.match(list.innerHTML, /This comment was deleted/);
        assert.match(list.innerHTML, /Reply B/);
        assert.match(list.innerHTML, /Reply D/);
        assert.deepEqual(replies()[1].result.data.map(row => [row.id, row.parent_id]).filter(row => row[1] === 1), [[2, 1], [4, 1]]);

        await prev.onclick();
        assert.match(numbers.innerHTML, /aria-label="Page 1" aria-current="page"/);
        assert.equal(list.innerHTML, firstHtml);
        assert.deepEqual(roots().map(call => [call.url.searchParams.get('offset'), call.url.searchParams.get('limit'),
            call.result.headers.get('content-range')]), [['0', '10', '0-9/13'], ['10', '10', '10-12/13'], ['0', '10', '0-9/13']]);
        assert.deepEqual(replies()[2].result.data, replies()[0].result.data);
        verifyProjection(roots().flatMap(call => call.result.data));
        verifyProjection(replies().flatMap(call => call.result.data));
    });

    await t.test('candidate Cancel and Escape return focus to their own invoking buttons', () => {
        const { document, documentEvents, openMenus, fields, control } = commentDomFixture();
        const reply = control();
        const content = control();
        const indicator = control();
        fields['comment-3'] = { querySelector: () => reply };
        fields['cmt-content'] = content;
        fields['reply-indicator'] = indicator;

        const app = fixtureApp('candidate', {
            origin: 'http://127.0.0.1:3017', apiKey: fixture.token(), document, fetch: sdkTransport(fixture)
        });
        reply.focus();
        app.window.startReply(3, 'Casey');
        assert.equal(document.activeElement, content);
        const cancel = indicator.children[1];
        assert.equal(cancel.type, 'button');
        cancel.focus();
        cancel.click();
        assert.equal(document.activeElement, reply);
        assert.equal(indicator.style.display, 'none');

        const menu = control();
        const more = control();
        const menuItem = control();
        menu.id = 'menu-3';
        menu.parentElement = { querySelector: () => more };
        fields['menu-3'] = menu;
        openMenus.push(menu);
        app.window.toggleMenu(3, { currentTarget: more, stopPropagation() {} });
        assert.equal(more.attributes.get('aria-expanded'), 'true');
        assert.equal(menu.classList.contains('show'), true);
        menuItem.focus();
        let prevented = false;
        documentEvents.get('keydown')({ key: 'Escape', preventDefault() { prevented = true; } });
        assert.equal(prevented, true);
        assert.equal(document.activeElement, more);
        assert.equal(menu.classList.contains('show'), false);
        assert.equal(more.attributes.get('aria-expanded'), 'false');
    });

    await t.test('only the deployed INSERT columns are allowed and credentials and arbitrary mutations stay private', () => {
        denied(get('/kft_comments?select=password'));
        denied(get('/kft_comments?select=*'));
        denied(get(table + '&password=is.null'));
        denied(get('/kft_comments?select=deleted_at'));
        denied(write('PATCH', '/kft_comments?id=eq.1', { content: 'Rejected' }));
        denied(write('DELETE', '/kft_comments?id=eq.1'));
        denied(write('POST', '/kft_comments', [{ ...legacy, id: 8900 }]));
        denied(write('POST', '/kft_comments?select=password', [legacy], { Prefer: 'return=representation' }));
        assert.deepEqual(get(table + '&content=eq.Direct%20original').data, []);
        for (const role of ['anon', 'authenticated']) {
            assert.equal(fixture.sql('SET ROLE ' + role + ";\nSELECT has_column_privilege(current_user, 'public.kft_comments', 'password', 'INSERT'), " +
                "has_column_privilege(current_user, 'public.kft_comments', 'password', 'SELECT'), " +
                "has_table_privilege(current_user, 'public.kft_comments', 'UPDATE'), " +
                "has_table_privilege(current_user, 'public.kft_comments', 'DELETE');"), 't|f|f|f');
        }
    });

    await t.test('invalid input changes no rows and a valid retry still uses minimal direct INSERT', () => {
        const before = get(table + '&order=id').data;
        for (const invalid of [{ parent_id: 9999 }, { parent_id: 2 }, { password: '' }]) {
            const result = write('POST', '/kft_comments', [{ ...legacy, ...invalid }]);
            assert.ok([400, 409].includes(result.status));
        }
        assert.deepEqual(get(table + '&order=id').data, before);
        const valid = write('POST', '/kft_comments', [{ ...legacy, parent_id: 3 }]);
        assert.equal(valid.status, 201);
        assert.equal(valid.body, '');
        assert.equal(get(table + '&content=eq.Direct%20original').data[0].parent_id, 3);
    });

    await t.test('legacy management rejects wrong or missing credentials without changing a row', () => {
        const before = get(table + '&id=in.(2,3,4)&order=id').data;
        for (const bad of [null, '', ' ', 'incorrect', 'bob-fixture']) {
            rpc('update_comment', { row_id: 3, password_input: bad, new_content: 'Rejected' }, false);
            rpc('delete_comment', { row_id: 3, password_input: bad }, false);
        }
        rpc('update_comment', { row_id: 2, password_input: 'alice-fixture', new_content: 'Rejected' }, false);
        rpc('update_comment', { row_id: 3, password_input: 'casey-fixture', new_content: ' ' }, false);
        assert.equal(write('POST', '/rpc/delete_comment', { row_id: 3 }).status, 404);
        assert.deepEqual(get(table + '&id=in.(2,3,4)&order=id').data, before);
        rpc('update_comment', { row_id: 3, password_input: 'casey-fixture', new_content: 'Parent edited' }, true);
        assert.equal(get(table + '&id=eq.3').data[0].content, 'Parent edited');
    });

    await t.test('deleting a parent preserves its ID and other replies, which retain independent management', async () => {
        const children = get(table + '&parent_id=eq.1&order=id').data;
        assert.deepEqual(children.map(row => row.id), [2, 4]);
        // The cached client may still show controls, but even the old valid password is refused.
        rpc('delete_comment', { row_id: 1, password_input: 'alice-fixture' }, false);
        const [parent] = get(table + '&id=eq.1').data;
        assert.deepEqual([parent.nickname, parent.content, parent.face_type, parent.parent_id], ['', '', 'unknown', null]);
        assert.deepEqual(get(table + '&parent_id=eq.1&order=id').data, children);
        assert.equal(write('POST', '/kft_comments', [{ ...legacy, parent_id: 1 }]).status, 409);
        rpc('update_comment', { row_id: 1, password_input: 'alice-fixture', new_content: 'Rejected' }, false);
        assert.deepEqual(get(table + '&id=eq.1').data, [parent]);
        assert.deepEqual(get(table + '&parent_id=eq.1&order=id').data, children);
        rpc('delete_comment', { row_id: 2, password_input: 'alice-fixture' }, false);
        rpc('update_comment', { row_id: 2, password_input: 'bob-fixture', new_content: 'Reply edited' }, true);
        assert.equal(get(table + '&id=eq.2').data[0].content, 'Reply edited');
        rpc('delete_comment', { row_id: 2, password_input: 'bob-fixture' }, true);
        assert.deepEqual(get(table + '&id=eq.2').data, []);
        assert.deepEqual(get(table + '&parent_id=eq.1&order=id').data, [children[1]]);
        const options = { origin: 'http://127.0.0.1:3017', apiKey: fixture.token(), fields: {}, fetch: sdkTransport(fixture) };
        const cached = fixtureApp('cached', options).renderSingleComment(parent);
        assert.match(cached, /handleEdit\(1,/);
        assert.match(cached, /handleDelete\(1\)/);
        const html = fixtureApp('candidate', options).renderSingleComment(parent);
        assert.match(html, /id="comment-1"/);
        assert.match(html, /deleted/i);
        assert.doesNotMatch(html, /handleEdit|handleDelete|startReply|Alice/);
    });

    t.diagnostic('Emergency candidate SHA-256 ' + candidateId());
});
