import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sdkTransport } from './fixture.mjs';
import { appSource, commentFields, fixtureApp, sdkBytes } from './sdk.mjs';

export function candidateId() {
    const hash = createHash('sha256');
    for (const name of ['baseline.sql', 'emergency.sql']) {
        hash.update(name + '\0').update(readFileSync(new URL(name, import.meta.url))).update('\0');
    }
    return hash.update('comment.js\0').update(appSource('candidate')).update('\0').update(sdkBytes()).digest('hex');
}

export function previewAppSource(version) {
    const source = appSource(version);
    if (!/^const SUPABASE_URL = .*;$/m.test(source) || !/^const SUPABASE_KEY = .*;$/m.test(source)) {
        throw new Error('The app credentials could not be replaced in the synthetic preview');
    }
    return source
        .replace(/^const SUPABASE_URL = .*;$/m, 'const SUPABASE_URL = window.location.origin;')
        .replace(/^const SUPABASE_KEY = .*;$/m, 'const SUPABASE_KEY = "synthetic-preview";');
}

export async function submitComment(fixture, version, content, parentId = null) {
    const fields = commentFields('Fixture author', 'fixture-only', content);
    const alerts = [];
    const calls = [];
    const apiKey = fixture.token();
    const app = fixtureApp(version, {
        origin: 'http://127.0.0.1:3017', apiKey, fields, alerts, fetch: sdkTransport(fixture, calls)
    });
    if (parentId !== null) app.window.startReply(parentId, 'Casey');
    await app.window.postComment();
    return { app, calls, alerts, apiKey, fields };
}

export function seedPreviewPagination(fixture) {
    fixture.sql(`
        BEGIN;
        INSERT INTO public.kft_comments (created_at, nickname, password, content, face_type, parent_id)
        SELECT '2026-02-01 UTC'::timestamptz + n * interval '1 day',
               'Pagination fixture', 'pagination-fixture', 'Fixture page original ' || n, 'SM', NULL
        FROM generate_series(1, 8) AS n
        ORDER BY n;
        INSERT INTO public.kft_comments (created_at, nickname, password, content, face_type, parent_id)
        SELECT '2026-02-10 UTC'::timestamptz, 'Pagination reply author', 'reply-fixture',
               'Fixture first page reply', 'YG', id
        FROM public.kft_comments
        WHERE content = 'Fixture page original 8';
        COMMIT;
    `);
}
