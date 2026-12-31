// Run from the repository root with node --test scripts/face-results.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { page, tick } from './face-results-fixture.mjs';

const langs = 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ');
const result = {
  testId: 'kpopface', resultType: 'sm', displayName: 'SM얼굴상',
  completionId: 'a0010101-0000-7000-8000-000000000001'
};
const saved = { status: 'saved', savedAt: '2026-12-01T01:00:00Z' };
const failed = { status: 'failed' };
const profile = '/auth/profile#test-results';

function client({ resume = () => null, save = () => saved, login = () => undefined } = {}) {
  const calls = { save: [], login: [], resume: [], discard: [], ids: 0 };
  const api = {
    createCompletionId() { calls.ids++; return result.completionId; },
    save(data) { calls.save.push(structuredClone(data)); return save(data); },
    login(data) { calls.login.push(structuredClone(data)); return login(data); },
    resume(id) { calls.resume.push(id); return resume(); },
    discard(...args) { calls.discard.push(args); },
    onClear(fn) { calls.clear = fn; return () => { delete calls.clear; }; }
  };
  return { calls, api };
}

test('all language pages share the real controls and load the same-origin API first', () => {
  const layout = readFileSync('_layouts/default.html', 'utf8');
  const shared = layout.indexOf('src="/static/js/moony-face-results.js?');
  assert.ok(shared >= 0 && shared < layout.indexOf('/static/js/face-results.js'));
  const html = readFileSync('_includes/kpopface-report-cta.html', 'utf8');
  assert.match(html, /id="result-save-action"/);
  assert.match(html, /id="result-save-status"[^>]+role="status"/);
  for (const lang of langs) {
    const source = readFileSync((lang === 'ko' ? '' : lang + '/') + 'index.html', 'utf8');
    assert.match(source, /include kpopface-report-cta.html/);
    assert.match(source, /onclick="removeUpload\(\)"/);
  }
});

test('only a revealed run saves, once, without storing the photo, predictions or score', async () => {
  const { calls, api } = client();
  const p = await page({ api });
  await p.predict();
  assert.equal(p.title.textContent, result.displayName);
  assert.equal(p.select('#result-percent').textContent, '91%');
  assert.deepEqual(p.writes, []);
  assert.deepEqual(calls.save, []);
  await p.reveal();
  await p.reveal();
  assert.deepEqual(calls.save, [result]);
  assert.equal(calls.ids, 1);
  assert.deepEqual(p.redirects, []);
  assert.deepEqual(p.writes, []);
  assert.match(p.status.textContent, /저장/);
  assert.equal(p.action.hidden, true);
});

test('guest sees the actual winner and localized login option in all languages and both model variants', async () => {
  for (const lang of langs) for (const type of ['sm', 'jyp', 'yg']) for (const male of [true, false]) {
    const { calls, api } = client({ save: () => ({ status: 'guest' }) });
    const p = await page({ api, lang });
    await p.predict(type, male);
    await p.reveal();
    assert.equal(p.select('#result-area').style.display, 'block');
    assert.ok(p.title.textContent.includes(type.toUpperCase()));
    assert.deepEqual(calls.save, [{ ...result, resultType: type, displayName: p.title.textContent }]);
    assert.equal(p.action.hidden, false);
    assert.ok(p.action.textContent);
    if (lang === 'ko') assert.equal(p.action.textContent, '로그인하고 결과 저장');
    if (lang === 'en') assert.match(p.action.textContent, /sign in/i);
    assert.deepEqual(calls.login, []);
    p.action.click();
    p.action.click();
    await tick();
    assert.deepEqual(calls.login, calls.save);
    assert.deepEqual(p.writes, []);
  }
});

test('invalid or superseded predictions cannot create or overwrite a completion', async () => {
  const { calls, api } = client();
  const p = await page({ api });
  await assert.rejects(p.predict('sm', false, []));
  for (const probability of [undefined, NaN, Infinity]) {
    await assert.rejects(p.predict('sm', false, [{ className: 'sm', probability }]), /No supported agency/);
  }
  assert.equal(calls.ids, 0);
  assert.equal(p.title.textContent, '');
  const delayed = Promise.withResolvers();
  const pending = p.predict('sm', false, delayed.promise);
  await tick();
  p.context.activeAnalysisRunId++;
  await p.predict('yg');
  delayed.resolve([{ className: 'sm', probability: 1 }]);
  await pending;
  await p.reveal();
  assert.equal(calls.ids, 1);
  assert.equal(calls.save[0].resultType, 'yg');
});

test('a lost save response retries with the same ID and does not reanalyze or open profile', async () => {
  const ledger = new Set();
  const { calls, api } = client({ save(data) {
    if (ledger.has(data.completionId)) return saved;
    ledger.add(data.completionId);
    throw Error('response lost');
  } });
  const p = await page({ api });
  await p.predict();
  await p.reveal();
  assert.equal(p.title.textContent, result.displayName);
  assert.equal(p.action.hidden, false);
  p.action.click();
  p.action.click();
  await tick();
  assert.deepEqual(calls.save, [result, result]);
  assert.equal(ledger.size, 1);
  assert.equal(p.predictions(), 1);
  assert.deepEqual(p.redirects, []);
  assert.deepEqual(calls.discard, []);
});

test('login launch failure retries login only, without assuming that a login succeeded', async () => {
  const { calls, api } = client({ save: () => ({ status: 'guest' }), login: () => failed });
  const p = await page({ api });
  await p.predict();
  await p.reveal();
  p.action.click();
  await tick();
  p.action.click();
  await tick();
  assert.deepEqual(calls.save, [result]);
  assert.deepEqual(calls.login, [result, result]);
  assert.deepEqual(p.redirects, []);
});

for (const origin of ['auto', 'login']) {
  test(origin + ' resume consumes a saved result once without saving again', async () => {
    const { calls, api } = client({ resume: () => ({ ...saved, result, origin }) });
    const p = await page({ api });
    assert.deepEqual(calls.resume, ['kpopface']);
    assert.deepEqual(calls.save, []);
    assert.equal(calls.ids, 0);
    if (origin === 'auto') assert.equal(p.title.textContent, result.displayName);
    assert.deepEqual(p.redirects, origin === 'login' ? [profile] : []);
  });

  test(origin + ' failure after refresh keeps the title, retries once and respects origin', async () => {
    const { calls, api } = client({ resume: () => ({ ...failed, result, origin }) });
    const p = await page({ api });
    assert.equal(p.title.textContent, result.displayName);
    assert.equal(p.select('#result-area').style.display, 'block');
    assert.deepEqual(calls.save, []);
    p.action.click();
    p.action.click();
    await tick();
    assert.deepEqual(calls.save, [result]);
    assert.equal(p.predictions(), 0);
    assert.deepEqual(p.redirects, origin === 'login' ? [profile] : []);
  });
}

test('cancel returns to the result with keyboard focus and only an explicit new login can proceed', async () => {
  const { calls, api } = client({ resume: () => ({ result, origin: 'login', status: 'cancelled' }) });
  const p = await page({ api });
  assert.equal(p.title.textContent, result.displayName);
  assert.equal(p.context.document.activeElement, p.action);
  assert.deepEqual(p.redirects, []);
  assert.deepEqual(calls.save, []);
  assert.deepEqual(calls.login, []);
  assert.deepEqual(calls.discard, []);
  p.action.click();
  await tick();
  assert.deepEqual(calls.login, [result]);
});

test('unverified resume retries the session without displaying another member’s result or assuming guest', async () => {
  const { calls, api } = client({ resume: () => calls.resume.length === 1
    ? { origin: 'auto', ...failed } : { result, origin: 'auto', ...saved } });
  const p = await page({ api });
  assert.equal(p.title.textContent, '');
  assert.equal(p.select('#result-area').style.display, 'none');
  assert.equal(p.select('.result-save').beforeTarget, p.select('.image-upload-wrap'));
  assert.equal(p.context.document.activeElement, p.action);
  p.action.click();
  p.action.click();
  await tick();
  assert.deepEqual(calls.resume, ['kpopface', 'kpopface']);
  assert.equal(p.title.textContent, result.displayName);
  assert.deepEqual(calls.save, []);
  assert.deepEqual(calls.login, []);
  assert.deepEqual(p.redirects, []);
});

test('BFCache return deduplicates overlapping events and never repeats the redirect', async () => {
  const pending = Promise.withResolvers();
  const { calls, api } = client({ resume: () => calls.resume.length === 1 ? null : pending.promise });
  const p = await page({ api });
  p.fire('pagehide', { persisted: true });
  p.fire('pageshow', { persisted: true });
  p.fire('pageshow', { persisted: true });
  pending.resolve({ result, origin: 'login', ...saved });
  await tick();
  assert.deepEqual(calls.resume, ['kpopface', 'kpopface']);
  assert.deepEqual(calls.save, []);
  assert.deepEqual(p.redirects, [profile]);
});

for (const cancel of ['logout', 'new photo']) {
  test(cancel + ' clears pending state and blocks a late save response and redirect', async () => {
    const pending = Promise.withResolvers();
    const { calls, api } = client({
      resume: () => ({ result, origin: 'login', ...failed }), save: () => pending.promise
    });
    const p = await page({ api });
    p.action.click();
    await tick();
    assert.deepEqual(calls.save, [result]);
    if (cancel === 'logout') calls.clear();
    else p.context.removeUpload();
    pending.resolve(saved);
    await tick();
    p.action.click();
    assert.equal(calls.save.length, 1);
    assert.equal(p.title.textContent, '');
    assert.deepEqual(calls.discard, cancel === 'logout' ? [] : [['kpopface', result.completionId]]);
    assert.deepEqual(p.redirects, cancel === 'logout' ? [] : ['reload']);
  });
}

test('changed removes visible result and image, stale and invalid cannot overwrite a newer result', async () => {
  for (const status of ['changed', 'invalid', 'stale']) {
    const { calls, api } = client({ save: () => ({ status }) });
    const p = await page({ api });
    await p.predict();
    await p.reveal();
    if (status === 'changed') {
      assert.equal(p.title.textContent, '');
      assert.equal(p.select('#result-area').style.display, 'none');
      assert.ok(!p.select('#face-image').src);
    } else assert.ok(p.status.textContent);
    assert.equal(p.action.hidden, true);
    assert.deepEqual(p.redirects, []);
    assert.equal(calls.save.length, 1);
  }
});
