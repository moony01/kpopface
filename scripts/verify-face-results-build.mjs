// After building _site, use Node 22 with jsdom@26.1.0, jquery@3.7.1, dom-accessibility-api@0.6.3,
// @testing-library/dom@10.4.1 and @testing-library/user-event@14.6.1 on NODE_PATH:
// node scripts/verify-face-results-build.mjs /path/to/home-checkout
// To isolate the open-tab regression, set KPOPFACE_HOME to the built home directory:
// node --test --test-name-pattern='^foreground account switch:' scripts/verify-face-results-build.mjs
// The actual app, auth and shared result client run against an in-memory transport.
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterEach, test } from 'node:test';

const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');
const { computeAccessibleName, getRole, isInaccessible } = require('dom-accessibility-api');
const { userEvent } = require('@testing-library/user-event');
const home = process.argv[2] || process.env.KPOPFACE_HOME;
assert.ok(home, 'Pass the home checkout containing static/js/moony-face-results.js');
const read = name => readFileSync(name, 'utf8');
const jquery = read(require.resolve('jquery/dist/jquery.min.js'));
const shared = read(home + '/static/js/moony-face-results.js');
const auth = read(home + '/static/js/moony-auth.js');
const authUrl = '/static/js/moony-auth.js?v=' + createHash('sha256').update(auth).digest('hex').slice(0, 12);
const loginHtml = read(home + '/login/index.html');
const login = loginHtml
  .replace(/{% include home-header.html .*?%}/, '<a class="home-header__brand"></a>')
  .replace(/{% include .*?%}/g, '');
const languages = 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ');
const pathFor = lang => '/kpopface/' + (lang === 'ko' ? '' : lang + '/');
const fields = ['completionId', 'displayName', 'resultType', 'testId'];
for (const [key, source] of Object.entries({shared, auth, loginHtml})) {
  console.log(key, createHash('sha256').update(source).digest('hex'));
}
const windows = [], violations = [];
function checkTransport(data) {
  if (/data:image|blob:|fixture\.png|synthetic|c3ludGhldGlj|probability|percent|predictions/i.test(data))
    violations.push('unexpected photo, filename or score');
}
afterEach(() => {
  for (const w of windows.splice(0)) {
    checkTransport(JSON.stringify(w.destinations));
    w.close();
  }
  assert.deepEqual(violations.splice(0), []);
});

async function until(predicate, label) {
  for (let i = 0; i < 200; i++) {
    if (predicate()) return;
    await sleep(10);
  }
  assert.fail(label);
}

function tab() {
  const storage = new Map(), rows = new Map(), requests = [], logins = [];
  const receipts = new Set();
  const state = { member: null, offline: false, loseReply: false, rows, requests, logins, reads: 0, sessions: 0,
    writes: 0, posts: 0, facePending: () => storage.has('moony.face.v1.kpopface') };
  const fetch = async (url, options) => {
    checkTransport(JSON.stringify([url, options]));
    if (!['/auth/session', '/auth/login', '/auth/face-results'].includes(url))
      violations.push('unexpected route');
    if (url === '/auth/face-results' && options.method === 'POST') state.posts++;
    const user = state.member ? { id: state.member } : null;
    const headers = user ? { 'X-Moony-Session': 'fixture-' + user.id } : {};
    if (url === '/auth/session') {
      state.sessions++;
      // The account header specifies GET explicitly. The result client uses
      // the default GET, so its response can be delayed independently.
      if (state.probe) {
        const override = await state.probe(options.method === 'GET', user?.id);
        if (override) return override;
      }
      await state.sessionGate;
      if (state.offline) return Response.error();
      return Response.json({ user, nickname: user?.id }, { headers });
    }
    if (url === '/auth/face-results' && !options.body) {
      state.reads++;
      if (!user || options.headers['X-Moony-Session'] !== headers['X-Moony-Session']) return Response.error();
      const results = [...rows.values()].filter(row => row.owner === user.id)
        .map(row => ({ ...row.result, savedAt: '2026-12-01T00:00:00Z' }));
      return Response.json({ results }, { headers });
    }
    const body = JSON.parse(options.body);
    if (url === '/auth/login') {
      if (Object.keys(body).sort().join() !== 'app,lang,provider') violations.push('login fields');
      logins.push(body);
      return Response.json({ attempt: 'a'.repeat(43), url: '/auth/oauth/start' });
    }
    if (url !== '/auth/face-results' || !user ||
        options.headers['X-Moony-Session'] !== headers['X-Moony-Session']) return Response.error();
    if (Object.keys(body).sort().join() !== fields.join() || options.cache !== 'no-store' ||
        options.credentials !== 'same-origin' || options.method !== 'POST') violations.push('save contract');
    requests.push(body);
    // The home integration suite owns the real DB. This transport models its
    // one latest row per account and test, including retired completion IDs.
    const key = user.id + '/' + body.testId;
    const receipt = key + '/' + body.completionId;
    if (!receipts.has(receipt)) {
      receipts.add(receipt);
      rows.set(key, { owner: user.id, result: body });
      state.writes++;
    } else if (rows.get(key)?.result.completionId !== body.completionId) {
      return Response.json({ status: 'stale' }, { headers });
    }
    await state.writeGate;
    if (state.loseReply) throw Error('Simulated lost response');
    return Response.json({ status: 'saved', savedAt: '2026-12-01T00:00:00Z' }, { headers });
  };
  state.open = async (path = '/kpopface/') => {
    const picker = path.startsWith('/login/');
    if (picker) assert.ok(/^\/login\/\?v=face161#[a-f0-9-]{36}$/.test(path), 'stale login document URL');
    const html = picker ? login : read('_site/' + path.slice('/kpopface/'.length) + 'index.html');
    const { window: w } = new JSDOM(html, {
      url: 'https://example.test' + path, runScripts: 'outside-only', pretendToBeVisual: true
    });
    windows.push(w);
    Object.defineProperty(w, 'crypto', { value: webcrypto });
    Object.defineProperty(w, 'sessionStorage', { value: {
      getItem: key => storage.get(key) ?? null, removeItem: key => storage.delete(key),
      setItem(key, value) { checkTransport(value); storage.set(key, value); }
    } });
    Object.assign(w, { fetch, TextEncoder, TextDecoder, destinations: [] });
    w.AbortSignal.timeout = AbortSignal.timeout;
    w.HTMLElement.prototype.scrollIntoView = () => {};
    const run = script => w.eval(script
      .replace(/location\.(?:replace|assign)\(/g, 'destinations.push(')
      .replace('location.reload()', 'destinations.push("reload")'));
    const el = selector => w.document.querySelector(selector);
    assert.deepEqual([...w.document.querySelectorAll('script[src^="/static/js/moony-auth.js"]')]
      .map(script => script.getAttribute('src')), [authUrl], 'stale or duplicate auth script');
    if (!picker) {
      w.eval(jquery);
      run(read('_site/static/js/app.js'));
      w.initializeAnalysisResultAd = () => {};
    }
    run(auth);
    if (picker) {
      assert.equal(w.location.search, '?v=face161');
      assert.equal(w.location.hash, '');
    }
    if (!picker) {
      run(read('_site/static/js/moony-studio-header.js'));
      run(shared);
      run(read('_site/static/js/face-results.js'));
    }
    await sleep(20);
    const action = el('#result-save-action');
    const analyze = async (predictions = [
      { className: 'sm', probability: 0.91 }, { className: 'yg', probability: 0.09 }
    ]) => {
      w.MIN_LOADING_DURATION = 0;
      w.tmImage = { load: async () => ({
        getTotalClasses: () => predictions.length,
        predict: async () => predictions
      }) };
      w.readURL({ files: [new w.File(['synthetic'], 'fixture.png', { type: 'image/png' })] });
      await until(() => el('#face-image').onload, 'FileReader did not finish');
      el('#face-image').onload();
      await until(() => el('#result-area').style.display !== 'none', 'result not revealed');
      assert.ok(el('#result-artists-list').childElementCount);
      assert.ok(!storage.has('kpopface_pending_result'));
    };
    return { w, el, action, analyze };
  };
  return state;
}

function builtStyles(p) {
  const style = p.w.document.createElement('style');
  style.textContent = ['common', 'main', 'page-split'].map(name => read('_site/static/css/' + name + '.css')).join('\n');
  p.w.document.head.appendChild(style);
}

function savedLink(p, name = '내 정보에서 보기') {
  const status = p.el('p#result-save-status');
  const panel = p.el('.result-save');
  assert.equal(getRole(status), 'status');
  assert.equal(status.childElementCount, 0);
  assert.equal(panel.previousElementSibling, p.el('.result-agency-ranking'));
  assert.equal(panel.nextElementSibling, p.el('.try-again-btn').closest('.image-title-wrap'));
  assert.equal(p.w.document.querySelectorAll('.result-save a').length, 1);
  const link = p.el('.result-save > a');
  assert.equal(link, status.nextElementSibling);
  assert.equal(getRole(link), 'link');
  assert.equal(computeAccessibleName(link), name);
  assert.equal(isInaccessible(link), false);
  assert.equal(link.getAttribute('href'), '/auth/profile#test-results');
  assert.ok(!link.target || link.target === '_self');
  assert.equal(link.tabIndex, 0);
  return link;
}

test('the standalone saved profile link precedes photo retry, supports Tab and Enter and only appears once', async () => {
  const t = tab();
  t.member = 'member-a';
  const p = await t.open();
  builtStyles(p);
  const status = p.el('#result-save-status');
  assert.equal(p.el('.result-save a'), null);
  const gate = Promise.withResolvers();
  t.writeGate = gate.promise;
  await p.analyze();
  await until(() => t.requests.length === 1, 'missing save request');
  assert.equal(p.el('.result-save a'), null);
  gate.resolve();
  await until(() => status.textContent.includes('저장했어요'), 'auto save missing');
  const link = savedLink(p);
  assert.equal(status.firstChild.textContent.trim(), '내 정보에 결과를 저장했어요.');
  const user = userEvent.setup({ document: p.w.document });
  status.focus();
  await user.tab();
  assert.equal(p.w.document.activeElement, link);
  await user.tab();
  assert.equal(p.w.document.activeElement, p.el('.try-again-btn'));
  await user.tab({ shift: true });
  assert.equal(p.w.document.activeElement, link);
  let activated;
  link.addEventListener('click', event => {
    assert.equal(event.defaultPrevented, false);
    activated = event.currentTarget.href;
    event.preventDefault();
  });
  await user.keyboard('{Enter}');
  assert.equal(activated, 'https://example.test/auth/profile#test-results');
  transition(p, 'pagehide');
  concealed(p);
  transition(p, 'pageshow');
  await until(() => status.textContent.includes('저장했어요'), 'saved status not restored');
  savedLink(p);
  assert.equal(t.requests.length, 1);
  assert.deepEqual(p.w.destinations, []);
  p.w.dispatchEvent(new p.w.Event('moony:logout'));
  assert.equal(p.el('.result-save a'), null);
});

test('all supported locales expose a localized profile link on automatic save', async () => {
  const names = new Set();
  for (const lang of languages) {
    const t = tab();
    t.member = 'member-a';
    const p = await t.open(pathFor(lang));
    await p.analyze();
    await until(() => p.el('.result-save > a'), lang + ' missing profile link');
    const name = p.el('.result-save > a').textContent.trim();
    assert.ok(name);
    names.add(name);
    savedLink(p, name);
    assert.deepEqual(p.w.destinations, []);
  }
  assert.equal(names.size, 15);
});

test('every release page keeps the pinned SDKs, cache versions and guest comment form', () => {
  for (const lang of languages) {
    const html = read('_site/' + (lang === 'ko' ? '' : lang + '/') + 'index.html');
    const dom = new JSDOM(html);
    const doc = dom.window.document;
    const urls = [...doc.scripts].map(item => item.getAttribute('src')).filter(Boolean);
    const version = urls.find(src => src.includes('/static/js/app.js?')).split('?')[1];
    assert.match(version, /^v=\d{14}$/);
    const order = [
      authUrl, '/kpopface/static/js/moony-studio-header.js?' + version,
      '/static/js/moony-face-results.js?' + version, '/kpopface/static/js/face-results.js?' + version
    ].map(src => urls.indexOf(src));
    assert.ok(order.every((index, i) => index >= 0 && (!i || order[i - 1] < index)));
    assert.ok(urls.includes('/kpopface/static/js/comment.js?' + version));
    assert.ok(urls.includes('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js'));
    assert.ok(urls.includes('https://cdn.jsdelivr.net/npm/@teachablemachine/image@0.8.5/dist/teachablemachine-image.min.js'));
    assert.equal(doc.documentElement.lang, lang);
    assert.ok(doc.querySelector('moony-studio-header[data-moony-auth=kpopface]'));
    const form = doc.querySelector('.comment-form-container');
    assert.equal(form.querySelector('#cmt-nickname').readOnly, false);
    assert.equal(form.querySelector('#cmt-password').type, 'password');
    assert.ok(form.querySelector('#cmt-content') && form.querySelector('#cmt-facetype'));
    assert.equal(form.querySelector('.cmt-btn').getAttribute('onclick'), 'postComment()');
    dom.window.close();
  }
  console.log('Guest comment controls, pinned SDKs and versioned assets verified on', languages.length, 'pages');
});

for (const success of [false, true]) {
  test('ordinary header login ' + (success ? 'success' : 'cancel') + ' never submits a guest result', async () => {
    let posts = 0;
    for (const lang of languages) {
      const t = tab();
      const path = pathFor(lang);
      const p = await t.open(path);
      if (lang === 'ja') {
        await p.analyze();
        await until(() => !p.action.hidden, 'guest CTA missing');
      }
      const header = p.el('moony-studio-header').shadowRoot;
      const account = header.querySelector('moony-account').shadowRoot.getElementById('account');
      assert.equal(account.hidden, false);
      account.click();
      await until(() => p.w.destinations.length, 'ordinary login picker missing');
      assert.equal(t.facePending(), false);
      const picker = await t.open(p.w.destinations[0]);
      if (success) {
        picker.el('#google').click();
        await until(() => picker.w.destinations[0] === '/auth/oauth/start', 'no synthetic issuer');
        assert.equal(t.logins.length, 1);
        assert.equal(t.logins[0].lang, lang);
        assert.equal(t.logins[0].app, 'kpopface');
        t.member = 'member-a';
      } else {
        picker.el('#cancel').click();
        assert.deepEqual(picker.w.destinations, [path]);
        assert.equal(t.logins.length, 0);
      }
      assert.equal(t.facePending(), false);
      // The issuer callback itself is tested by the home Worker suite.
      const back = await t.open(path);
      await back.w.MoonyAuth.session();
      assert.equal(back.w.document.documentElement.lang, lang);
      assert.deepEqual(back.w.destinations, []);
      assert.equal(back.el('.result-save a'), null);
      assert.equal(t.rows.size, 0);
      posts += t.posts;
    }
    assert.equal(posts, 0);
    console.log('Header', success ? 'login' : 'cancel', 'locales', languages.length, 'result POST', posts);
  });
}

test('latest result supersedes the prior one and BFCache rechecks it without another write', async () => {
  const t = tab();
  t.member = 'member-a';
  const original = await t.open();
  await original.analyze();
  await until(() => original.el('.result-save > a'), 'first result not saved');
  transition(original, 'pagehide');
  const next = await t.open();
  await next.analyze([{ className: 'yg', probability: 1 }]);
  await until(() => next.el('.result-save > a'), 'second result not saved');
  assert.notEqual(t.requests[0].completionId, t.requests[1].completionId);
  assert.equal(t.writes, 2);
  assert.equal(t.rows.size, 1);
  assert.equal(t.rows.get('member-a/kpopface').result.resultType, 'yg');
  assert.ok(t.requests.every(row => row.testId === 'kpopface'));
  transition(original, 'pageshow');
  await until(() => t.reads === 1, 'first result was not rechecked');
  await sleep(30);
  concealed(original);
  transition(next, 'pagehide');
  transition(next, 'pageshow');
  await until(() => next.el('.result-save > a'), 'latest result was not restored');
  assert.equal(next.el('#result-title').textContent, 'YG얼굴상');
  assert.equal(t.reads, 2);
  assert.equal(t.posts, 2);
  console.log('Member latest SM → YG, POST', t.posts, 'GET', t.reads, 'current rows', t.rows.size);
});

for (const retired of ['deleted', 'replaced']) {
  test(retired + ' result cannot be recreated by a retry after response loss', async () => {
    const t = tab();
    t.member = 'member-a';
    t.loseReply = true;
    const p = await t.open();
    await p.analyze();
    await until(() => !p.action.hidden, 'retry missing');
    assert.equal(t.rows.size, 1);
    t.loseReply = false;
    if (retired === 'deleted') t.rows.clear();
    else {
      const newer = await t.open('/kpopface/en/');
      await newer.analyze([{ className: 'jyp', probability: 1 }]);
      await until(() => newer.el('.result-save > a'), 'newer result not saved');
    }
    const before = t.writes;
    p.action.click();
    p.action.click();
    await until(() => p.action.hidden, 'stale must end retry');
    assert.match(p.el('#result-save-status').textContent, /삭제.*더 최근 결과/);
    assert.equal(t.requests.at(-1).completionId, t.requests[0].completionId);
    assert.equal(t.writes, before);
    assert.equal(t.posts, before + 1);
    assert.equal(t.rows.size, retired === 'deleted' ? 0 : 1);
    if (retired === 'replaced') assert.equal(t.rows.get('member-a/kpopface').result.resultType, 'jyp');
    assert.equal(t.facePending(), false);
    assert.equal(p.el('.result-save a'), null);
    assert.deepEqual(p.w.destinations, []);
    console.log(retired, 'stale replay, additional writes', t.writes - before, 'current rows', t.rows.size);
  });
}

test('built app → real login picker → cancel → login → lost response → retry → profile', async () => {
  const t = tab();
  const p = await t.open('/kpopface/en/');
  await p.analyze();
  await until(() => !p.action.hidden, 'guest CTA missing');
  assert.equal(p.el('.result-save a'), null);
  assert.equal(p.el('#result-title').textContent, 'SM Face Type');
  assert.equal(t.requests.length, 0);
  p.action.click();
  p.action.click();
  await until(() => p.w.destinations.length, 'no login navigation');
  assert.equal(p.w.destinations.length, 1);
  const picker = await t.open(p.w.destinations[0]);
  picker.el('#cancel').click();
  assert.equal(picker.w.destinations[0], '/kpopface/en/');
  const back = await t.open('/kpopface/en/');
  await until(() => !back.action.hidden, 'cancelled result was not restored');
  assert.equal(back.el('.result-save a'), null);
  assert.equal(back.w.document.activeElement, back.action);
  assert.equal(back.el('#result-title').textContent, 'SM Face Type');
  assert.equal(back.el('.result-image-wrap').style.display, 'none');
  assert.equal(back.el('.result-agency-ranking').style.display, 'none');
  assert.ok(back.el('#result-area .try-again-btn'));
  assert.equal(t.requests.length, 0);
  assert.equal(t.posts, 0);
  assert.equal(t.facePending(), false);
  console.log('Guest before consent and after cancel, result POST', t.posts);
  back.action.click();
  await until(() => back.w.destinations.length, 'no second login navigation');
  const retry = await t.open(back.w.destinations[0]);
  retry.el('#google').click();
  await until(() => retry.w.destinations[0] === '/auth/oauth/start', 'no synthetic issuer launch');
  assert.deepEqual(t.logins, [{ app: 'face-kpopface', lang: 'en', provider: 'google' }]);
  t.member = 'member-a';
  t.loseReply = true;
  const returning = await t.open('/kpopface/en/');
  await until(() => !returning.action.hidden, 'missing retry after lost response');
  assert.equal(returning.el('.result-save a'), null);
  assert.equal(t.requests.length, 1);
  assert.equal(returning.w.destinations.length, 0);
  t.loseReply = false;
  returning.action.click();
  returning.action.click();
  await until(() => returning.w.destinations.length, 'no profile redirect');
  assert.deepEqual(returning.w.destinations, ['/auth/profile#test-results']);
  savedLink(returning, 'View in my profile');
  assert.equal(t.rows.size, 1);
  assert.equal(t.requests.length, 2);
  assert.deepEqual(t.requests[0], t.requests[1]);
  assert.deepEqual(Object.keys(t.requests[0]).sort(), fields);
  assert.equal(t.writes, 1);
  console.log('Explicit login, lost reply, retry, POST', t.posts, 'same ID, writes', t.writes, 'fields', fields.join(','));
  assert.equal(t.requests[0].displayName, 'SM Face Type');
  const refreshed = await t.open('/kpopface/en/');
  assert.equal(refreshed.w.destinations.length, 0);
  assert.equal(t.requests.length, 2);
});

test('built member result resumes after offline refresh, then clears on logout', async () => {
  const t = tab();
  t.member = 'member-a';
  t.loseReply = true;
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'retry missing');
  assert.equal(t.requests.length, 1);
  t.offline = true;
  const offline = await t.open();
  await until(() => !offline.action.hidden, 'recovery unavailable after offline refresh');
  assert.equal(offline.el('#result-title').textContent, '');
  assert.equal(offline.w.document.activeElement, offline.action);
  assert.ok(!offline.el('#result-area').contains(offline.action));
  t.offline = t.loseReply = false;
  offline.action.click();
  await until(() => offline.el('#result-save-status').textContent.includes('저장했어요'), 'resume did not save');
  savedLink(offline);
  assert.equal(offline.el('#result-title').textContent, 'SM얼굴상');
  assert.deepEqual(t.requests[0], t.requests[1]);
  assert.equal(t.rows.size, 1);
  assert.deepEqual(offline.w.destinations, []);
  t.member = null;
  offline.w.dispatchEvent(new offline.w.Event('moony:logout'));
  assert.equal(offline.el('#result-title').textContent, '');
  assert.equal(offline.el('#result-area').style.display, 'none');
  assert.equal(offline.action.hidden, true);
});

test('refresh into a different synthetic account never replays or shows the old result', async () => {
  const t = tab();
  t.member = 'member-a';
  t.loseReply = true;
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'retry missing');
  t.member = 'member-b';
  t.loseReply = false;
  const other = await t.open();
  assert.equal(other.el('#result-title').textContent, '');
  assert.equal(other.action.hidden, true);
  assert.equal(t.requests.length, 1);
  assert.equal([...t.rows.values()][0].owner, 'member-a');
  assert.deepEqual(other.w.destinations, []);
  assert.equal(t.posts, 1);
  console.log('Account switch after lost reply, new account POST', t.posts - 1, 'rows', t.rows.size);
});

for (const mode of ['header change', 'pagehide', 'silent session change']) {
  test('no previous photo or result when analysis overlaps ' + mode, async () => {
    for (const prior of [null, 'member-a']) {
      const t = tab();
      t.member = prior;
      const p = await t.open();
      await p.w.MoonyAuth.session();
      const gate = Promise.withResolvers();
      let started = false;
      p.w.MIN_LOADING_DURATION = 0;
      p.w.tmImage = { load: async () => ({
        getTotalClasses: () => 1,
        predict() { started = true; return gate.promise; }
      }) };
      p.w.readURL({ files: [new p.w.File(['synthetic'], 'fixture.png', { type: 'image/png' })] });
      await until(() => p.el('#face-image').onload, 'FileReader did not finish');
      p.el('#face-image').onload();
      await until(() => started, 'model did not start');
      t.member = 'member-b';
      if (mode === 'header change') await p.w.MoonyAuth.session();
      if (mode === 'pagehide') transition(p, 'pagehide');
      gate.resolve([{ className: 'jyp', probability: 1 }]);
      await until(() => !p.el('#face-image').hasAttribute('src') || t.posts > 0, 'session change ignored');
      await sleep(30);
      assert.equal(t.posts, 0);
      concealed(p);
      assert.equal(t.rows.size, 0);
    }
    console.log(mode, 'during analysis guest → member / member → other, POST 0');
  });
}

test('choosing a new photo discards only the pending retry and a new analysis gets a fresh ID', async () => {
  const t = tab();
  t.member = 'member-a';
  t.loseReply = true;
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'retry missing');
  const retry = p.el('.try-again-btn');
  assert.equal(retry.getAttribute('onclick'), 'removeUpload()');
  p.w.removeUpload();
  assert.deepEqual(p.w.destinations, ['reload']);
  t.loseReply = false;
  const fresh = await t.open();
  assert.equal(fresh.el('#result-title').textContent, '');
  assert.equal(fresh.action.hidden, true);
  assert.equal(t.requests.length, 1);
  await fresh.analyze();
  await until(() => fresh.el('#result-save-status').textContent.includes('저장했어요'), 'auto save missing');
  assert.equal(t.requests.length, 2);
  assert.notEqual(t.requests[0].completionId, t.requests[1].completionId);
  assert.deepEqual(fresh.w.destinations, []);
});

test('BFCache login return and repeated pageshow consume a single approval', async () => {
  const t = tab();
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'guest CTA missing');
  p.action.click();
  await until(() => p.w.destinations.length, 'picker navigation missing');
  p.w.dispatchEvent(new p.w.PageTransitionEvent('pagehide', { persisted: true }));
  const picker = await t.open(p.w.destinations[0]);
  picker.el('#kakao').click();
  await until(() => picker.w.destinations[0] === '/auth/oauth/start', 'no synthetic issuer launch');
  t.member = 'member-a';
  for (let i = 0; i < 2; ++i) {
    p.w.dispatchEvent(new p.w.PageTransitionEvent('pageshow', { persisted: true }));
  }
  await until(() => p.w.destinations.includes('/auth/profile#test-results'), 'no BFCache redirect');
  assert.equal(p.w.destinations.length, 2);
  assert.equal(t.requests.length, 1);
  assert.equal(t.rows.size, 1);
  assert.equal(t.posts, 1);
  console.log('Explicit login success, repeated pageshow, POST', t.posts, 'current rows', t.rows.size);
});

test('unverified initial session cannot transfer a result to a newly signed-in account', async () => {
  const t = tab();
  t.offline = true;
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'retry missing');
  assert.equal(p.action.textContent, '다시 시도');
  t.offline = false;
  t.member = 'member-b';
  p.action.click();
  await until(() => !p.el('#result-title').textContent, 'result not cleared');
  assert.equal(t.requests.length, 0);
  assert.equal(t.rows.size, 0);
});

function transition(p, type) {
  p.w.dispatchEvent(new p.w.PageTransitionEvent(type, { persisted: true }));
}

function concealed(p, recovery = false) {
  assert.equal(p.el('.result-save a'), null);
  assert.equal(p.el('.file-upload-content').style.display, 'none');
  assert.equal(p.el('#result-area').style.display, 'none');
  for (const selector of ['#result-title', '#result-percent', '#result-explain',
    '#result-artists-list', '#agency-ranking-list', '#label-container']) {
    assert.equal(p.el(selector).textContent, '', selector);
  }
  for (const selector of ['#face-image', '#analyzing-image', '#modal-scan-image']) {
    assert.ok(!p.el(selector).hasAttribute('src'), selector);
  }
  assert.equal(p.w.currentAgency, '');
  assert.equal(p.w.currentResultTitle, '');
  assert.equal(p.w.currentPredictions.length, 0);
  if (recovery) {
    assert.equal(p.action.textContent, '다시 시도');
    assert.ok(!p.el('#result-area').contains(p.action));
  } else {
    assert.equal(p.action.hidden, true);
    assert.equal(p.action.disabled, true);
    assert.equal(p.action.onclick, null);
    assert.equal(p.el('#result-save-status').textContent, '');
  }
}

// Keep the document alive. The only stimulus is a return to the foreground.
// A session response belongs to its request time, not to the later release of
// the gate. Attach the observer last to sample the actual header synchronously.
for (const [scenario, event] of [
  ['delayed result session', 'focus'],
  ['failed result session with retry visible', 'visibilitychange'],
  ['late A session after POST', 'focus'],
  ['late A save response', 'visibilitychange'],
  ['late A first session before POST', 'focus']
]) {
  test('foreground account switch: ' + scenario, async () => {
    const t = tab();
    t.member = 'member-a';
    const p = await t.open();
    builtStyles(p);
    const { w, el, action } = p;
    const account = el('moony-studio-header').shadowRoot.querySelector('moony-account').shadowRoot;
    const headerReady = () => account.querySelector('#account').hidden && !account.querySelector('.actions').hidden;
    const lateSession = scenario === 'late A session after POST';
    const lateSave = scenario === 'late A save response';
    const lateFirst = scenario === 'late A first session before POST';
    const waitingForA = lateSession || lateSave || lateFirst;
    const initialPosts = lateFirst ? 0 : 1;
    const failCheck = scenario !== 'delayed result session';
    const lostReply = scenario.startsWith('failed');
    const old = Promise.withResolvers(), check = Promise.withResolvers();
    const trace = [];
    const breaches = new Set();
    let delayedA = 0, deliveredA = 0, headerB = 0, resultB = 0, settledB = 0;
    let hiddenEvents = 0, switched = false;
    const visible = node => !!node && !isInaccessible(node);
    function sample(phase) {
      const title = el('#result-title');
      const photo = el('#face-image');
      const link = el('.result-save a');
      // Never include the title, image, account identifier, request headers
      // or response body in evidence, even on the failing build.
      const frame = {
        phase, headerMember: headerReady(), area: visible(el('#result-area')),
        title: Boolean(title.textContent) && visible(title),
        photo: photo.hasAttribute('src') && visible(photo),
        profile: visible(link), retry: visible(action) && !action.disabled,
        status: !!el('#result-save-status').textContent,
        oldData: !!(title.textContent || photo.hasAttribute('src') || w.currentAgency || w.currentPredictions.length),
        additionalPosts: t.posts - initialPosts, otherRows: Number(t.rows.has('member-b/kpopface'))
      };
      if (phase !== 'mutation') trace.push(frame);
      if (switched) {
        if (!frame.headerMember || frame.area || frame.title || frame.photo || frame.profile || frame.retry ||
            frame.status || frame.oldData || frame.additionalPosts || frame.otherRows) breaches.add(phase);
        try { concealed(p); } catch { breaches.add(phase + ': residual DOM or handler'); }
      }
      return frame;
    }

    const initial = await w.MoonyAuth.session();
    assert.ok(initial.user?.id === t.member && headerReady());
    assert.equal(typeof w.BroadcastChannel, 'undefined');
    w.addEventListener('pagehide', () => hiddenEvents++);
    w.addEventListener('moony:logout', () => hiddenEvents++);
    t.loseReply = lostReply;
    if (lateSave) t.writeGate = old.promise.then(() => { deliveredA++; });
    t.probe = async (isHeader, member) => {
      if (member === 'member-a' && (lateSession || lateFirst) && !isHeader && t.posts === initialPosts) {
        delayedA++;
        await old.promise;
        deliveredA++;
      }
      if (member !== 'member-b') return;
      if (isHeader) { headerB++; return; }
      resultB++;
      await check.promise;
      settledB++;
      if (failCheck) return Response.error();
    };
    await p.analyze();
    await until(() => {
      if (t.posts !== initialPosts) return false;
      if (lateSave) return true;
      if (waitingForA) return delayedA === 1;
      return lostReply ? !action.hidden && !action.disabled : el('.result-save a');
    }, 'missing initial A state');
    const before = sample('A-visible');
    assert.ok(before.area && before.title && before.photo && before.status && before.headerMember);
    assert.ok(el('#face-image').src.startsWith('data:image/'));
    assert.equal(before.retry, lostReply);
    assert.equal(before.profile, !lostReply && !waitingForA);
    assert.equal(t.rows.size, initialPosts);
    const first = t.rows.get('member-a/kpopface');
    assert.equal(Boolean(first), !lateFirst);
    const monitor = new w.MutationObserver(() => { if (switched) sample('mutation'); });
    monitor.observe(el('.file-upload'), { subtree: true, attributes: true, childList: true, characterData: true });
    const unsubscribe = w.MoonyAuth.subscribe(({ user }) => {
      if (user?.id !== 'member-b') return;
      switched = true;
      sample('header-B-sync');
    });

    t.member = 'member-b';
    if (event === 'focus') w.dispatchEvent(new w.Event(event));
    else {
      assert.equal(w.document.hidden, false);
      w.document.dispatchEvent(new w.Event(event));
    }
    await until(() => switched && headerB === 1 && resultB >= 1, 'header did not lead the independent result check');
    assert.equal(settledB, 0);
    sample('B-session-held');
    old.resolve();
    if (waitingForA) await until(() => deliveredA === 1, 'old response not released');
    await sleep(30);
    if (waitingForA) sample('late-A-delivered');
    check.resolve();
    await until(() => settledB === resultB, 'result check not released');
    await sleep(30);
    sample(failCheck ? 'B-session-failed' : 'B-session-delivered');
    // A disabled, detached or otherwise hidden retry must not retain its handler.
    if (action.hidden || action.disabled) action.click();
    await sleep(20);
    sample('settled');
    monitor.disconnect();
    unsubscribe();
    console.log('EVIDENCE', JSON.stringify({ scenario, event, trace, headerB, resultB, settledB, deliveredA,
      hiddenEvents, posts: t.posts, writes: t.writes, sameA: t.rows.get('member-a/kpopface') === first,
      otherRows: Number(t.rows.has('member-b/kpopface')), violations: [...breaches] }));
    assert.equal(hiddenEvents, 0);
    assert.equal(deliveredA, Number(waitingForA));
    assert.equal(settledB, resultB);
    assert.equal(headerB, 1);
    assert.equal(trace.filter(row => row.phase === 'header-B-sync').length, 1);
    assert.equal(t.posts, initialPosts);
    assert.equal(t.writes, initialPosts);
    assert.equal(t.rows.size, initialPosts);
    assert.ok(t.rows.get('member-a/kpopface') === first);
    assert.equal(t.rows.has('member-b/kpopface'), false);
    assert.equal(w.destinations.length, 0);
    assert.deepEqual([...breaches], []);
  });
}

for (const mode of ['same member', 'different member', 'signed out', 'session unavailable', 'replaced completion']) {
  test('BFCache after auto-save hides private content throughout delayed verification: ' + mode, async () => {
    const t = tab();
    t.member = 'member-a';
    const p = await t.open();
    await p.analyze();
    await until(() => p.el('#result-save-status').textContent.includes('저장했어요'), 'auto save missing');
    assert.equal(p.el('#result-title').textContent, 'SM얼굴상');
    assert.ok(p.el('#face-image').src.startsWith('data:image/'));
    assert.equal(t.requests.length, 1);
    transition(p, 'pagehide');
    concealed(p);
    if (mode === 'different member') t.member = 'member-b';
    if (mode === 'signed out') t.member = null;
    if (mode === 'session unavailable') t.offline = true;
    if (mode === 'replaced completion') {
      const completionId = p.w.MoonyFaceResults.createCompletionId();
      t.rows.clear();
      t.rows.set(completionId, { owner: t.member, result: { ...t.requests[0], completionId } });
    }
    const gate = Promise.withResolvers();
    t.sessionGate = gate.promise;
    const before = t.sessions;
    transition(p, 'pageshow');
    concealed(p);
    await until(() => t.sessions > before, 'session was not rechecked');
    await sleep(100);
    concealed(p);
    p.action.click();
    assert.equal(t.reads, 0);
    assert.equal(t.requests.length, 1);
    assert.deepEqual(p.w.destinations, []);
    gate.resolve();
    if (mode === 'session unavailable') {
      await until(() => !p.action.hidden, 'session recovery missing');
      concealed(p, true);
      assert.equal(t.reads, 0);
      t.offline = false;
      p.action.click();
    }
    if (mode === 'same member' || mode === 'session unavailable') {
      await until(() => p.el('#result-title').textContent === 'SM얼굴상', 'verified result missing');
      assert.equal(p.el('#result-area').style.display, 'block');
      assert.ok(!p.el('#face-image').hasAttribute('src'));
      assert.equal(p.action.hidden, true);
      assert.equal(t.reads, 1);
    } else {
      await sleep(80);
      concealed(p);
      assert.equal(t.reads, mode === 'replaced completion' ? 1 : 0);
    }
    assert.equal(t.requests.length, 1);
    assert.deepEqual(p.w.destinations, []);
  });
}

test('late auto-save response cannot redraw a suspended member result', async () => {
  const t = tab();
  t.member = 'member-a';
  const gate = Promise.withResolvers();
  t.writeGate = gate.promise;
  const p = await t.open();
  await p.analyze();
  await until(() => t.requests.length === 1, 'missing write');
  transition(p, 'pagehide');
  concealed(p);
  gate.resolve();
  await sleep(50);
  concealed(p);
  assert.deepEqual(p.w.destinations, []);
});

test('a visible save retry cannot be activated while a different member is being checked', async () => {
  const t = tab();
  t.member = 'member-a';
  t.loseReply = true;
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'save retry missing');
  assert.equal(p.action.disabled, false);
  assert.equal(p.action.textContent, '다시 시도');
  transition(p, 'pagehide');
  concealed(p);
  t.member = 'member-b';
  t.loseReply = false;
  const gate = Promise.withResolvers();
  t.sessionGate = gate.promise;
  transition(p, 'pageshow');
  concealed(p);
  await sleep(100);
  concealed(p);
  p.action.click();
  gate.resolve();
  await sleep(80);
  concealed(p);
  assert.equal(t.requests.length, 1);
  assert.equal(t.logins.length, 0);
  assert.deepEqual(p.w.destinations, []);
});

test('BFCache during the very first auto-save session check cannot expose the previous result', async () => {
  const t = tab();
  t.member = 'member-a';
  const p = await t.open();
  const gate = Promise.withResolvers();
  t.sessionGate = gate.promise;
  const before = t.sessions;
  await p.analyze();
  await until(() => t.sessions > before, 'first session check missing');
  assert.equal(p.el('#result-title').textContent, 'SM얼굴상');
  transition(p, 'pagehide');
  t.member = 'member-b';
  transition(p, 'pageshow');
  try {
    concealed(p);
    await sleep(100);
    concealed(p);
  } finally {
    gate.resolve();
  }
  await sleep(80);
  concealed(p);
  assert.equal(t.requests.length, 0);
  assert.deepEqual(p.w.destinations, []);
});

test('a confirmed guest keeps the ordinary result and a cancelled login still offers explicit sign-in', async () => {
  const t = tab();
  const p = await t.open();
  await p.analyze();
  await until(() => !p.action.hidden, 'guest CTA missing');
  transition(p, 'pagehide');
  transition(p, 'pageshow');
  await until(() => !p.action.disabled, 'guest CTA disabled');
  assert.equal(p.el('#result-title').textContent, 'SM얼굴상');
  assert.equal(p.el('#result-percent').textContent, '91%');
  assert.ok(p.el('#face-image').src.startsWith('data:image/'));
  p.action.click();
  await until(() => p.w.destinations.length, 'picker navigation missing');
  transition(p, 'pagehide');
  const picker = await t.open(p.w.destinations[0]);
  picker.el('#cancel').click();
  assert.deepEqual(picker.w.destinations, ['/kpopface/']);
  transition(p, 'pageshow');
  await until(() => !p.action.disabled, 'cancel did not restore CTA');
  assert.equal(p.w.document.activeElement, p.action);
  assert.equal(p.el('#result-title').textContent, 'SM얼굴상');
  assert.equal(p.action.textContent, '로그인하고 결과 저장');
  assert.equal(t.requests.length, 0);
  assert.equal(p.w.destinations.length, 1);
});
