// Synthetic model and a small DOM for the real result scripts. No network or file upload.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const layout = read('_layouts/default.html');
const scripts = ['app.js', 'face-results.js']
  .filter(name => layout.includes('/static/js/' + name))
  .map(name => new vm.Script(read('static/js/' + name), { filename: name }));

export const tick = () => new Promise(resolve => setImmediate(resolve));

export async function page({ lang = 'ko', api, globals = {} } = {}) {
  const events = new Map();
  const nodes = new Map();
  const redirects = [], writes = [], timers = new Map();
  let predictions = 0, timer = 0;
  const listen = (type, listener) => {
    if (!events.has(type)) events.set(type, new Set());
    events.get(type).add(listener);
  };
  const fire = (type, event = {}) => events.get(type)?.forEach(fn => fn(event));
  function element() {
    return {
      style: {}, children: [], classList: { add() {} }, dataset: {},
      textContent: '', hidden: false, checked: false,
      addEventListener(type, fn) { this['on' + type] = fn; },
      click() { if (!this.disabled && !this.hidden) this.onclick?.(); },
      appendChild(child) { this.children.push(child); },
      replaceChildren(...children) { this.children = children; },
      closest: select, insertAdjacentElement() {}, scrollIntoView() {},
      before(other) { other.beforeTarget = this; },
      after(other) { other.beforeTarget = null; },
      remove() {},
      focus() { document.activeElement = this; },
      setAttribute(key, value) { this[key] = value; },
      removeAttribute(key) { delete this[key]; }
    };
  }
  function select(selector) {
    if (selector.startsWith('meta') || selector.includes('ad-slot')) return null;
    if (!nodes.has(selector)) nodes.set(selector, element());
    return nodes.get(selector);
  }
  const document = {
    readyState: 'loading', documentElement: { lang }, body: element(),
    addEventListener: listen, querySelector: select, querySelectorAll: () => [],
    getElementById: id => select('#' + id), createElement: element
  };
  const location = {
    origin: 'https://example.test', hostname: 'example.test',
    pathname: '/kpopface/' + (lang === 'ko' ? '' : lang + '/'),
    replace: url => redirects.push(url), reload: () => redirects.push('reload')
  };
  const context = vm.createContext({
    document, location, addEventListener: listen, console: { log() {}, warn() {}, error() {} },
    sessionStorage: { setItem: (...args) => writes.push(args), removeItem() {}, getItem: () => null },
    setTimeout(fn) { timers.set(++timer, fn); return timer; }, clearTimeout: id => timers.delete(id),
    $: selector => ({
      hide() { select(selector).style.display = 'none'; },
      show() { select(selector).style.display = 'block'; },
      css(key, value) { select(selector).style[key] = value; },
      text(value) { select(selector).textContent = value; }
    }),
    MoonyFaceResults: api, ...globals
  });
  context.window = context;
  context.top = context;
  select('#result-area').style.display = 'none';
  select('#face-image').src = 'data:image/png;base64,fixture';
  select('#result-save-action').hidden = true;
  for (const script of scripts) script.runInContext(context);
  document.readyState = 'interactive';
  fire('DOMContentLoaded');
  fire('pageshow', { persisted: false });
  await tick();

  async function predict(type = 'sm', male = false, output) {
    select('#gender').checked = male;
    context.tmImage = { load: async () => ({
      getTotalClasses: () => 3,
      predict() {
        predictions++;
        return output ?? [
          { className: 'unknown', probability: 1 },
          { className: type === 'yg' ? 'sm' : 'yg', probability: 0.09 },
          { className: type, probability: 0.91 }
        ];
      }
    }) };
    await context.init();
    await context.predict(context.activeAnalysisRunId);
  }
  async function reveal() {
    context.fnCompleteLoading(context.activeAnalysisRunId);
    for (const [key, fn] of [...timers]) { timers.delete(key); fn(); }
    await tick();
  }
  return {
    select, context, redirects, writes, fire, predict, reveal,
    action: select('#result-save-action'), status: select('#result-save-status'),
    title: select('#result-title'), predictions: () => predictions
  };
}
