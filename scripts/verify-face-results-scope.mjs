// Build both trees with the same Jekyll time, then run:
// node scripts/verify-face-results-scope.mjs /path/to/gh-pages-build
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const base = process.argv[2];
assert.ok(base, 'Pass the matching production build');
const read = (dir, path) => readFileSync(dir + '/' + path, 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const hash = (dir, path) => digest(readFileSync(dir + '/' + path));
const files = dir => readdirSync(dir, { recursive: true })
  .filter(path => statSync(dir + '/' + path).isFile()).sort();
const app = 'static/js/app.js';
const client = 'static/js/face-results.js';
const pages = 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ')
  .map(lang => (lang === 'ko' ? '' : lang + '/') + 'index.html');
const existing = files(base);
assert.deepEqual(files('_site'), [...existing, client].sort());
const modified = existing.filter(path => hash(base, path) !== hash('_site', path));
assert.deepEqual(modified, [...pages, app, 'static/css/main.css'].sort());
for (const path of pages) {
  const old = read(base, path);
  const html = read('_site', path);
  const stripped = html
    .replace('src="/static/js/moony-auth.js?v=124a12afe6d8"', 'src="/static/js/moony-auth.js"')
    .replace(/^    <script defer src="\/static\/js\/moony-face-results\.js\?v=\d{14}"><\/script>\n/m, '')
    .replace(/^    <script defer src="\/kpopface\/static\/js\/face-results\.js\?v=\d{14}"><\/script>\n/m, '')
    .replace(/<div class="result-save">\n[^<]*<p id="result-save-status"[^>]*><\/p>\n[^<]*<button id="result-save-action"[^>]*><\/button>\n<\/div>\n\n/, '');
  assert.equal(digest(stripped), digest(old), 'Unexpected markup changes in ' + path);
}
for (const path of [client, app, ...pages]) {
  assert.doesNotMatch(read('_site', path), /\?fixture\b|tmImage\s*=|KpopfaceComments|moony:before-login/);
}
const part = (dir, start, end) => {
  const js = read(dir, app);
  const pos = js.indexOf(start);
  const stop = js.indexOf(end, pos);
  assert.ok(pos >= 0 && stop > pos);
  return js.slice(pos, stop).replace('  console.log(prediction[0].className);\n', '');
};
for (const [start, end] of [
  ['let tmURL;', 'var deferredPrompt;'],
  ['function fnChangeLang(', 'var MIN_LOADING_DURATION'],
  ['async function init()', 'function renderRepresentativeArtists('],
  ['  prediction = prediction.filter', '  var selectedGender =']
]) {
  assert.equal(digest(part('_site', start, end)), digest(part(base, start, end)), start);
}
console.log('PASS', pages.length, 'pages differ only by the auth version, two scripts and result controls, including identical comment markup.');
console.log('PASS production model configuration, loading, ranking, localized predictions, language selector and cache behavior.');
console.log('PASS', existing.length - modified.length, 'other files identical. No test assets or fixture entry point added.');
for (const path of ['static/js/comment.js', 'static/css/comment-v3.css', 'pwabuilder-sw.js']) {
  console.log('base = candidate', path, hash('_site', path));
}
