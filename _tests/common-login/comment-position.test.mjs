import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { commentDomFixture } from '../comment-safety/comment-dom-fixture.mjs';
import { actorA, actorB } from './actors.mjs';

const root = process.env.KPOP_SITE || fileURLToPath(new URL('../../', import.meta.url));
const script = name => readFileSync(resolve(root, 'static/js/' + name + '.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const key = 'kpopface_return_48';
const a = '9007199254740993', b = '9007199254740995';
const rows = [
    {id: a, owner: actorA}, {id: '2', deleted: true}, {id: b, parent_id: '2', owner: actorB},
    {id: '4'}, {id: '5'}
];

// Run the actual result and comment scripts. Simulate lost focus on subtree replacement and
// scroll anchoring separately from app scrolls. Geometry uses the masked phase 2/3 case.
function boot(actor, {store = new Map(), form = 203, auto = 0, loginHeight = 0, slow, data = rows, expired = false,
    consume = async () => ({loginCompleted:true}),
    rootHeight = 105, listTop = 2302, lifecycle = false, anchorLayout = true, replyLayout} = {}) {
    const {document, fields, control, documentEvents} = commentDomFixture();
    const events = new Map(), requests = [], scrolls = [], focuses = [];
    let listener, items = [], offset = lifecycle ? 0 : 2229, foreground = true, elapsed = 0;
    const ready = [], stages = [], checks = [];
    const listen = document.addEventListener;
    document.addEventListener = (type, fn) => type === 'DOMContentLoaded' ? ready.push(fn) : listen(type, fn);
    const body = document.body = control();
    body.focus();
    document.hidden = false;
    document.hasFocus = () => foreground;
    document.readyState = lifecycle ? 'loading' : 'complete';
    document.querySelector = selector => fields[selector] || null;
    // The result slot is above the detail disclosure. The real app reserves it
    // on DOMContentLoaded. Model an engine that anchors the visible disclosure.
    const slot = control();
    const reserved = lifecycle ? Number(readFileSync(resolve(root,'static/css/page-split.css'),'utf8')
        .match(/\.result-ad-slot\.adsense-dev-slot\s*\{\s*min-height:\s*(\d+)px/)[1]) : 0;
    let slotHeight = 0;
    slot.getAttribute = () => 'fixture';
    slot.querySelector = () => slot.children[0];
    slot.appendChild = child => {
        slot.children.push(child);
        if (anchorLayout && offset > 0) offset += reserved - slotHeight;
        slotHeight = reserved;
        stages.push('reserve');
    };
    document.querySelectorAll = selector => {
        if (lifecycle && selector.includes('.result-ad-slot')) return [slot];
        return selector.endsWith('.comment-item') ? items : [];
    };
    const focusable = (id, row) => {
        const node = Object.assign(control(), {id, value:'', hidden:false, isConnected:true,
            closest(selector) {
                if (selector === '.comment-item') return row || null;
                return null;
            }});
        const focus = node.focus.bind(node);
        node.focus = options => {
            focuses.push({id, options, foreground});
            // K2 showed bare focus() revealing the clipped parent at the viewport edge.
            const rect = (row || node).getBoundingClientRect?.();
            if (replyLayout && id==='cmt-content' && !options?.preventScroll) {
                // Native textarea focus in K4 brought only the caret into view.
                offset += Math.max(0,rect.top+41.8-window.innerHeight);
            } else if (rect && !options?.preventScroll) {
                if (rect.bottom > window.innerHeight) offset += rect.bottom - window.innerHeight;
                else if (rect.top < 0) offset += rect.top;
            }
            focus();
            documentEvents.get('focusin')?.({target:node});
        };
        return node;
    };
    for (const id of ['comment-list','comment-count','reply-indicator','cmt-content','cmt-nickname',
        'cmt-login','cmt-profile-help','cmt-error','cmt-status','cmt-submit',
        'cmt-retry','cmt-form','free-restart']) fields[id] = focusable(id);
    fields['cmt-login'].hidden = fields['cmt-retry'].hidden = fields['free-restart'].hidden = true;
    fields['cmt-content'].setSelectionRange=(start,end)=>Object.assign(fields['cmt-content'],{selectionStart:start,selectionEnd:end});
    const label = fields['reply-indicator'];
    const labelHeight = replyLayout?.labelHeight ?? 46.1;
    if (replyLayout) {
        // Document coordinates from the masked 34639 K4 geometry. A wrapped
        // label moves both the editor and the following list.
        const box = (top, height) => () => ({top:top-offset,bottom:top+height-offset,height});
        const editorTop = 2289.85 + labelHeight + 12;
        label.getBoundingClientRect = box(2289.85,labelHeight);
        const replace = label.replaceChildren.bind(label);
        label.replaceChildren = (name,cancel) => {
            cancel.getBoundingClientRect=box(editorTop-47,24);
            replace(name,cancel);
        };
        fields['cmt-content'].getBoundingClientRect = box(editorTop,120);
        fields['cmt-form'].getBoundingClientRect = box(2225,editorTop+180-2225);
    }
    for (const id of ['gender','result-title','result-percent','result-explain','loading','result-area','free-detail',
        'free-detail-report','agency-ranking-list','.image-upload-wrap','.file-upload-content','.result-image-wrap']) {
        fields[id] = Object.assign(control(), {querySelector:()=>control(),scrollIntoView(){
            offset=1219 + slotHeight - reserved;
            stages.push('detail');
        }});
    }
    let hidden = false;
    Object.defineProperty(fields['cmt-form'], 'hidden', {
        get: () => hidden,
        set: value => {
            if (items.length && value !== hidden) offset += (value ? -1 : 1) * form * auto;
            if (value && document.activeElement===fields['cmt-content']) body.focus();
            hidden = value;
        }
    });
    // The guest hint may wrap to a second line on a narrow screen.
    let loginHidden = true;
    Object.defineProperty(fields['cmt-login'], 'hidden', {
        get: () => loginHidden,
        set: value => {
            if (items.length && value !== loginHidden) offset += (value ? -1 : 1) * loginHeight * auto;
            loginHidden = value;
        }
    });
    function replace(html) {
        for (const row of items) {
            for (const node of [row, ...Object.values(row.controls)]) {
                node.isConnected = false;
                if (node === document.activeElement) body.focus();
            }
            delete fields[row.id];
        }
        const tags = [...html.matchAll(/<div class="comment-item[^"]*"[^>]*id="(comment-\d+)"/g)];
        let height = 0;
        items = tags.map((tag, index) => {
            const part = html.slice(tag.index, tags[index + 1]?.index);
            const node = fields[tag[1]] = focusable(tag[1]);
            node.controls = {};
            node.closest = selector => selector === '.comment-item' ? node : null;
            for (const name of ['btn-more','btn-reply']) {
                if (!part.includes('class="' + name + '"')) continue;
                node.controls['.' + name] = focusable(name, node);
            }
            node.querySelector = selector => node.controls[selector] || null;
            const y = height;
            const size = node.id === 'comment-2' ? 74 : node.id === 'comment-' + b ? 79 : rootHeight;
            height += size;
            node.getBoundingClientRect = () => {
                const top = listTop + slotHeight - reserved + (hidden ? 0 : form)
                    + (replyLayout && label.style.display==='flex' ? labelHeight+11.4 : 0)
                    + (loginHidden ? 0 : loginHeight) + y - offset;
                return {top, bottom:top + size, height:size};
            };
            return node;
        });
    }
    Object.defineProperties(fields['comment-list'], {
        innerHTML:{set:replace}, textContent:{set:() => replace('')}
    });
    const api = {
        subscribe(fn) { listener=fn; return () => {}; },
        consumeLoginReturn:consume && (async (...args) => {
            checks.push(args.length);
            return consume(...args);
        }),
        async session() {
            const state = actor ? {user:{id:actor.sub},nickname:'fixture'} : {user:null};
            if (lifecycle) {
                await Promise.resolve();
                stages.push('notify');
                listener(state);
            }
            return state;
        },
        async login(options) {
            assert.deepEqual({...options},{app:'kpopface',lang:'en',intent:'comment'});
            const detail={...options,returnId:'00000000-0000-4000-8000-000000000078',expires:Date.now()+590000};
            let blocked=false;
            events.get('moony:before-login')({detail,preventDefault(){blocked=true;}});
            if (blocked) throw Error('storage unavailable');
        },
        async comment(app, op, args) {
            stages.push(op);
            requests.push({app, op, args});
            if (op==='create') return {id:'91'};
            const result = {page:1, total:data.length, comments:data.map(row =>
                ({id:row.id, deleted:row.deleted, parent_id:row.parent_id, nickname:'fixture',
                    content:'sample', created_at:'2026-12-26', mine:!!actor && row.owner===actor}))};
            if (slow) await slow.promise;
            return result;
        }
    };
    const window = {
        document, MoonyAuth:api, innerHeight:1161, get scrollY(){return offset;},
        Date:class extends Date {static now(){return Date.now() + elapsed;}},
        visualViewport:replyLayout?.view,
        getComputedStyle:()=>({outlineWidth:'3px',outlineOffset:'3px'}),
        scrollBy(options) {
            scrolls.push(options);
            offset = Math.min(replyLayout?.limit ?? Infinity,Math.max(0,offset+options.top));
        },
        addEventListener:(name,fn) => events.set(name,fn),
        location:new URL('http://127.0.0.1/kpopface/en/'), URLSearchParams
    };
    window.sessionStorage = {getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k)};
    window.window = window;
    const context = vm.createContext(window);
    for (const file of ['result-security','visual-reports','app']) vm.runInContext(script(file),context);
    if (!store.has(key)) {
        window.currentPredictions=[{agency:'sm',percent:65},{agency:'yg',percent:35}];
        window.currentAgency='sm';
        window.KpopfaceFreeResult.save('female');
        fields['free-detail'].open=true;
    }
    if (expired) window.KpopfaceFreeResult.clear();
    if (lifecycle) document.readyState = 'interactive';
    for (const file of ['login-return','comment']) vm.runInContext(script(file),context);
    if (lifecycle) {
        stages.push('DOMContentLoaded');
        ready.forEach(fn => fn());
        document.readyState = 'complete';
        events.get('pageshow')({persisted:false});
    }
    const item = id => fields['comment-' + id];
    return {window, document, fields, focuses, requests, scrolls, store, item, events, stages, slot, checks,
        advance(ms) {elapsed += ms;},
        y:id => item(id).getBoundingClientRect().top,
        change(next) {actor=next; listener(actor ? {user:{id:actor.sub},nickname:'fixture'} : {user:null});},
        foreground(next) {foreground=next;},
        visibility(next) {foreground=next; document.hidden=!next; documentEvents.get('visibilitychange')();},
        move(y) {offset=y; documentEvents.get('scroll')?.();},
        waitFor(value) {slow=value;},
        setRows(value) {data=value;},
        manage:id => item(id)?.querySelector('.btn-more'),
        reply:id => item(id)?.querySelector('.btn-reply'),
        readOnly() {assert.ok(requests.every(request=>request.op==='list'));},
        // Simulate a header or an in-flight pre-78 login. No draft or comment approval.
        async login(parent=null) {
            if (parent) window.KpopfaceReturn.position(1,parent,true,window.KpopfaceReturn.visible(item(parent)));
            events.get('moony:before-login')();
            await flush();
            return JSON.parse(store.get(key));
        }
    };
}

test('logout keeps the current row through different form heights and native scroll anchoring', async t => {
    for (const [form,auto,rootHeight] of [[203,0,109],[317,0.5,137],[95,1,105]]) {
        const app=boot(actorA,{form,auto,rootHeight,loginHeight:27});
        await flush();
        const y=app.y(a), replyBefore=app.y(b);
        assert.equal(y,73+form);
        app.change(null);
        t.diagnostic(JSON.stringify({form,auto,before:y,after:app.y(a),replyBefore,replyAfter:app.y(b),scrolls:app.scrolls.length}));
        assert.equal(app.manage(a),null);
        assert.equal(app.y(a),y,'same comment moved on logout');
        await flush();
        assert.equal(app.y(a),y);
        assert.equal(app.y(b),replyBefore);
        assert.equal(app.scrolls.length,auto===1?0:1);
        assert.ok(app.scrolls.every(op=>op.behavior==='instant'));
        app.readOnly();
    }
});

test('removed owner controls follow their own row across a hidden tab and fresh list only', async () => {
    for (const [actor,id] of [[actorA,a],[actorB,b]]) {
        const app=boot(actor);
        await flush();
        app.manage(id).focus();
        const y=app.y(id);
        app.visibility(false);
        app.change(null);
        assert.equal(app.manage(id),null);
        assert.equal(app.document.activeElement,app.document.body);
        assert.equal(app.focuses.length,1);
        app.visibility(true);
        await flush();
        assert.equal(app.document.activeElement=== (app.reply(id)||app.item(id)),true,'removed menu lost same-row focus');
        assert.equal(app.y(id),y);
        assert.ok(app.focuses.slice(1).every(call=>call.foreground && call.options?.preventScroll));
        app.change(actorB);
        await flush();
        assert.ok(app.manage(b));
        assert.equal(app.manage(a),null);
        app.readOnly();
    }
});

test('a background logout waits for activation and yields to a new focus or a missing row', async () => {
    for (const mode of ['return','moved','gone','deleted']) {
        const app=boot(actorA);
        await flush();
        app.manage(a).focus();
        app.foreground(false);
        if (mode==='gone') app.setRows(rows.slice(1));
        if (mode==='deleted') app.setRows([{id:a,deleted:true},...rows.slice(1)]);
        app.change(null);
        await flush();
        assert.equal(app.focuses.length,1);
        if (mode==='moved') app.fields['cmt-submit'].focus();
        app.foreground(true);
        await app.events.get('focus')();
        const target = {return:app.reply(a), moved:app.fields['cmt-submit'], gone:app.document.body, deleted:app.item(a)}[mode];
        assert.equal(app.document.activeElement===target,true,'activation focused the wrong target: '+mode);
        app.readOnly();
    }
});

test('late lists follow fresh geometry, leave user input alone and ignore stale ownership', async () => {
    const app=boot(actorA);
    await flush();
    const stale=Promise.withResolvers(), live=Promise.withResolvers();
    app.waitFor(stale);
    app.window.fetchComments(1);
    app.waitFor(live);
    app.setRows([{id:'10'},...rows]);
    app.change(actorB);
    app.move(2625);
    app.fields['cmt-content'].focus();
    app.fields['cmt-content'].value='draft';
    const current=app.y(b);
    live.resolve();
    await flush();
    stale.resolve();
    await flush();
    assert.equal(app.y(b),current);
    assert.equal(app.document.activeElement===app.fields['cmt-content'],true);
    assert.equal(app.fields['cmt-content'].value,'draft');
    assert.equal(app.manage(a),null);
    assert.ok(app.manage(b));
    app.readOnly();
});

test('header login keeps the reading position after success or cancel', async t => {
    for (const actor of [actorB,null]) {
        const guest=boot(null);
        await flush();
        assert.equal(guest.fields['cmt-login'].hidden,false);
        const reading = [guest.y(a),guest.y(b)];
        const hint=await guest.login();
        const app=boot(actor,{store:guest.store});
        await flush();
        t.diagnostic(JSON.stringify({member:!!actor,prompt:guest.y(a),after:app.y(a),reply:app.y(b),
            focus:app.document.activeElement===app.item(a)?'same row':'other',requests:app.requests.map(r=>r.op)}));
        assert.equal(hint.reply,false,'general writing became a reply');
        assert.equal(hint.anchor,a);
        assert.equal(hint.offset,reading[0]);
        assert.deepEqual(Object.keys(hint).sort(),['anchor','expires','lang','offset','page','reply','screen']);
        assert.deepEqual([app.y(a),app.y(b)],reading,'general login lost the reading offset');
        assert.equal(app.document.activeElement===app.item(a),true);
        assert.equal(app.focuses.at(-1).options.preventScroll,true);
        assert.equal(app.fields['cmt-form'].hidden,false);
        assert.equal(app.store.has(key),false);
        assert.equal(app.fields['result-percent'].textContent,'65%');
        assert.equal(app.fields['free-detail'].open,true);
        assert.deepEqual(JSON.parse(JSON.stringify(app.requests[0].args)),{page:1,anchor:a});
        app.readOnly();
    }
});

test('only a valid submit starts a comment login, header login does not inherit a reply',async()=>{
    const guest=boot(null);
    await flush();
    guest.window.startReply(a);
    assert.equal(guest.document.activeElement,guest.fields['cmt-content']);
    guest.reply('4').focus();
    const hint=await guest.login();
    assert.equal(hint.reply,false);
    assert.equal(guest.store.has('kpopface_comment_draft_78'),false);
    guest.readOnly();
});

test('explicit reply targets only a live parent and never posts automatically', async () => {
    for (const state of ['live','cancel','deleted','gone']) {
        const guest=boot(null);
        await flush();
        guest.window.startReply(a);
        const hint=await guest.login(a);
        assert.equal(hint.reply,true);
        assert.equal(hint.anchor,a);
        const data=state==='gone'?rows.slice(1):state==='deleted'?[{id:a,deleted:true},...rows.slice(1)]:rows;
        const app=boot(state==='cancel'?null:actorA,{store:guest.store,data});
        await flush();
        const target=state==='live'?app.fields['cmt-content']:app.item(a)||app.document.body;
        assert.equal(app.document.activeElement===target,true,'reply fallback was unrelated: '+state);
        app.readOnly();
    }
});

test('header login reads the current position and a delayed return cannot take focus', async () => {
    const guest=boot(null);
    await flush();
    guest.move(2614);
    const hint=await guest.login();
    assert.equal(hint.anchor,b,'old prompt ignored a newer reading position');
    assert.equal(hint.offset,70);
    const slow=Promise.withResolvers();
    const app=boot(actorA,{store:guest.store,slow});
    await flush();
    app.move(1500);
    app.fields['cmt-content'].focus();
    slow.resolve();
    await flush();
    assert.equal(app.window.scrollY,1500);
    assert.equal(app.document.activeElement===app.fields['cmt-content'],true);
    app.readOnly();
});

test('expired results, missing targets and invalid hints do not misdirect return focus', async () => {
    for (const mode of ['expired','gone','invalid','timeout']) {
        const guest=boot(null);
        await flush();
        const hint=await guest.login();
        if (mode==='invalid') hint.offset=1e10;
        if (mode==='timeout') hint.expires=1;
        guest.store.set(key,JSON.stringify(hint));
        const app=boot(actorA,{store:guest.store,expired:mode==='expired',data:mode==='gone'?rows.slice(1):rows});
        await flush();
        const target = mode==='expired'?app.fields['free-restart']:app.document.body;
        assert.equal(app.document.activeElement===target,true,'return stole focus: '+mode);
        assert.equal(app.store.has(key),false);
        app.readOnly();
    }
});

test('no scroll is forced off-list or beyond the start of the document', async () => {
    const app=boot(actorA);
    await flush();
    app.move(0);
    app.change(null);
    await flush();
    assert.equal(app.scrolls.length,0);
    assert.equal(app.window.scrollY,0);
    const bottom=boot(actorB);
    await flush();
    bottom.move(4000);
    bottom.change(null);
    await flush();
    assert.equal(bottom.scrolls.length,0);
});

test('a user-selected control survives a late list with the same owner', async () => {
    const app=boot(actorA);
    await flush();
    const live=Promise.withResolvers();
    app.waitFor(live);
    app.window.fetchComments(1);
    app.manage(a).focus();
    live.resolve();
    await flush();
    assert.equal(app.document.activeElement === app.manage(a),true,'fresh owner control changed unnecessarily');
    assert.equal(app.focuses.at(-1).options.preventScroll,true);
    app.readOnly();
});

test('pending return yields to scrolling alone, and an unchanged reply survives a delayed success', async () => {
    for (const move of [true,false]) {
        const guest=boot(null);
        await flush();
        guest.window.startReply(a);
        await guest.login(a);
        const slow=Promise.withResolvers();
        const app=boot(actorB,{store:guest.store,slow});
        await flush();
        if (move) app.move(2220);
        slow.resolve();
        await flush();
        assert.equal(app.document.activeElement === (move?app.document.body:app.fields['cmt-content']),true);
        if (move) assert.equal(app.window.scrollY,2220);
        app.readOnly();
    }
});

test('the same reading position is restored from the common header',async()=>{
    const guest=boot(null);
    await flush();
    const reading = [guest.y(a),guest.y(b)];
    guest.events.get('moony:before-login')();
    const app=boot(actorB,{store:guest.store});
    await flush();
    assert.deepEqual([app.y(a),app.y(b)],reading,'header return misplaced the first comment');
    app.readOnly();
});

test('a later focus choice wins during background-tab restoration, even if it is then blurred',async()=>{
    const app=boot(actorA);
    await flush();
    app.manage(a).focus();
    app.foreground(false);
    app.change(null);
    await flush();
    app.reply('4').focus();
    app.document.body.focus();
    app.foreground(true);
    await app.events.get('focus')();
    assert.equal(app.document.activeElement===app.document.body,true);
    app.readOnly();
});

async function beginReturn(reply = false) {
    const before = boot(actorA, {lifecycle:true, rootHeight:112});
    await flush();
    before.move(2229);
    before.manage(a).focus();
    before.change(null);
    await flush();
    assert.equal(before.document.activeElement === before.reply(a), true);
    assert.deepEqual([before.y(a), before.y(b)], [276,462]);
    if (reply) before.window.startReply(a);
    assert.deepEqual([before.y(a), before.y(b)], [276,462]);
    const hint = await before.login(reply?a:null);
    assert.equal(hint.reply,reply);
    assert.equal(hint.anchor,a);
    if (!reply) assert.equal(hint.offset,276);
    before.readOnly();
    return before.store;
}

for (const outcome of ['success','cancel','reply']) {
    test('deferred page scripts, layout reservation and late public list: ' + outcome, async t => {
        const store = await beginReturn(outcome==='reply');
        const slow = Promise.withResolvers();
        const app = boot(outcome==='cancel' ? null : actorB, {lifecycle:true,rootHeight:112,store,slow});
        await flush();
        assert.equal(app.slot.children.length,1);
        assert.equal(app.requests.length,1);
        assert.equal(app.requests[0].args.anchor,a);
        assert.equal(app.item(a),undefined);
        slow.resolve();
        await flush();
        t.diagnostic(JSON.stringify({stages:app.stages,scroll:app.window.scrollY,first:app.y(a),reply:app.y(b),
            idle:app.document.activeElement===app.document.body}));
        if (outcome==='reply') {
            assert.equal(app.document.activeElement===app.fields['cmt-content'],true,'reply flow lost its selected parent');
            assert.equal(app.fields['reply-indicator'].style.display,'flex');
        } else {
            assert.deepEqual([app.y(a),app.y(b)],[276,462],'layout change suppressed reading restoration');
            assert.equal(app.document.activeElement===app.item(a),true);
            assert.notEqual(app.fields['reply-indicator'].style.display,'flex');
        }
        assert.equal(app.fields['cmt-content'].value,'');
        assert.equal(app.fields['free-detail'].open,true);
        assert.equal(app.manage(a),null);
        assert.equal(!!app.manage(b),outcome!=='cancel');
        app.readOnly();
    });
}

test('after a real page load sequence, expiry and manual actions outrank the pending return',async()=>{
    for (const mode of ['expiry','restart','scroll','draft','no-native-anchor']) {
        const store = await beginReturn();
        const slow = Promise.withResolvers();
        const app = boot(actorB,{lifecycle:true,rootHeight:112,store,slow,
            expired:mode==='restart',anchorLayout:mode!=='no-native-anchor'});
        await flush();
        if (mode==='expiry') app.advance(16*60*1000);
        if (mode==='scroll') app.move(1350);
        if (mode==='draft') {
            app.fields['cmt-content'].focus();
            app.fields['cmt-content'].value='draft';
        }
        const y=app.window.scrollY;
        slow.resolve();
        await flush();
        if (mode==='no-native-anchor') {
            assert.deepEqual([app.y(a),app.y(b)],[276,462]);
        } else {
            const target=mode==='restart'?app.fields['free-restart']
                :mode==='draft'?app.fields['cmt-content']:app.document.body;
            assert.equal(app.document.activeElement===target,true,mode);
            assert.equal(app.window.scrollY,y,mode);
            if (mode==='draft') assert.equal(app.fields['cmt-content'].value,'draft');
        }
        assert.equal(app.slot.children.length,1);
        assert.equal(app.requests.length,1);
        app.readOnly();
    }
});

// Cancellation and denial both return a public list without a member.
for (const [scenario, id, moved] of [
    ['K2 cancel',a,false], ['denial on another visible parent','4',false], ['scroll during prompt','4',true]
]) {
    test('legacy reply without a draft returns to the selected parent after ' + scenario, async t => {
        const before=boot(null,{lifecycle:true,rootHeight:112,listTop:2301});
        await flush();
        before.move(2026);
        before.reply(id).focus();
        const initial=before.y(id);
        before.window.startReply(id);
        const prompt=before.y(id);
        assert.equal(before.window.scrollY,2026);
        assert.equal(prompt,initial,'focusing header login changed the list layout');
        if (moved) before.move(2118);
        const expected=moved?before.y(id):initial;
        before.fields['cmt-submit'].focus();
        const hint=await before.login(id);
        assert.equal(hint.reply,true);
        assert.equal(hint.anchor,id);
        const app=boot(null,{lifecycle:true,rootHeight:112,store:before.store});
        await flush();
        t.diagnostic(JSON.stringify({initial,prompt,expected,returned:app.y(id),scroll:app.window.scrollY,
            parentFocused:app.document.activeElement===app.item(id)}));
        assert.equal(app.document.activeElement===app.item(id),true);
        assert.equal(app.y(id),expected,'cancelled reply lost the parent viewport position');
        assert.equal(hint.offset,expected);
        assert.equal(app.focuses.at(-1).options?.preventScroll,true);
        assert.equal(app.fields['cmt-form'].hidden,false);
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex');
        assert.equal(app.fields['free-detail'].open,true);
        assert.equal(app.store.has(key),false);
        assert.deepEqual(JSON.parse(JSON.stringify(app.requests[0].args)),{page:1,anchor:id});
        // Exercise the next control in the same row. Real Tab order is checked in browser QA.
        app.reply(id).focus();
        assert.equal(app.y(id),expected);
        assert.equal(app.document.activeElement===app.reply(id),true);
        before.readOnly();
        app.readOnly();
    });
}

test('a delayed cancelled reply respects user focus, scrolling, expiry and a missing parent',async()=>{
    for (const mode of ['focus','scroll','expired','missing']) {
        const store=await beginReturn(true);
        const slow=Promise.withResolvers();
        const app=boot(null,{lifecycle:true,store,slow,data:mode==='missing'?rows.slice(1):rows});
        await flush();
        if (mode==='focus') app.fields['cmt-submit'].focus();
        if (mode==='scroll') app.move(1500);
        if (mode==='expired') app.advance(16*60*1000);
        const y=app.window.scrollY;
        slow.resolve();
        await flush();
        assert.equal(app.window.scrollY,y,mode);
        assert.equal(app.document.activeElement===(mode==='focus'?app.fields['cmt-submit']:app.document.body),true,mode);
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex');
        assert.equal(app.fields['free-detail'].open,true);
        app.readOnly();
    }
});

for (const [name,replyLayout,rootHeight] of [
    ['K4',{},112],
    ['visual viewport with a long parent',{view:{height:340,offsetTop:40},labelHeight:86},900],
    ['document end',{limit:1800},112]
]) {
    test('successful reply shows editor, cancel and target within '+name,async t=>{
        const store=await beginReturn(true);
        const app=boot(actorB,{lifecycle:true,rootHeight,store,replyLayout});
        await flush();
        const editor=app.fields['cmt-content'], label=app.fields['reply-indicator'];
        const {height,offsetTop:top}=replyLayout.view || {height:app.window.innerHeight,offsetTop:0};
        const bottom=top+height;
        const box=node=>node.getBoundingClientRect();
        const fits=node=>box(node).top>=top && box(node).bottom<=bottom;
        const parent=app.item(a);
        t.diagnostic(JSON.stringify({scroll:app.window.scrollY,top,bottom,label:box(label).top,
            input:[box(editor).top,box(editor).bottom],parent:[box(parent).top,box(parent).bottom]}));
        assert.equal(app.document.activeElement===editor,true);
        assert.equal(label.style.display,'flex');
        assert.ok(fits(editor),'focused reply editor is clipped');
        assert.ok(fits(label) && fits(label.children[1]),'reply target or cancel is clipped');
        if (box(parent).bottom-box(label).top<=height) assert.ok(fits(parent),'reply parent left the viewport');
        assert.equal(app.focuses.at(-1).options?.preventScroll,true);
        assert.ok(app.scrolls.length<=1);
        if (replyLayout.limit) assert.equal(app.window.scrollY,replyLayout.limit);
        app.readOnly();

        // The only create is the explicit synthetic submit below.
        editor.value='reply';
        await app.window.postComment();
        const writes=app.requests.filter(request=>request.op!=='list');
        assert.equal(writes.length,1);
        assert.equal(writes[0].op,'create');
        assert.equal(writes[0].args.parent_id,a);
        assert.ok(writes[0].args.nickname==='fixture');
    });
}

for (const [name,first,changes] of [
    ['guest then member',null,[actorB]],
    ['account switch',actorA,[actorB]],
    ['logout and same member',actorA,[null,actorA]]
]) {
    test('pending reply becomes read-only on observed '+name, async()=>{
        const store=await beginReturn(true);
        const slow=Promise.withResolvers();
        const app=boot(first,{lifecycle:true,rootHeight:112,store,slow});
        await flush();
        assert.equal(app.item(a),undefined);
        app.waitFor(null);
        for (const next of changes) app.change(next);
        await flush();
        slow.resolve();
        await flush();
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex','changed member inherited pending reply');
        assert.equal(app.document.activeElement===app.item(a),true);
        assert.equal(app.y(a),276);
        assert.equal(!!app.manage(a),changes.at(-1)===actorA);
        assert.equal(!!app.manage(b),changes.at(-1)===actorB);
        app.readOnly();
    });
}

for (const [mode,consume] of [
    ['other tab only',async()=>({loginCompleted:false})],
    ['unsupported',null],
    ['failed',async()=>{throw Error('unavailable');}],
    ['unknown',async()=>undefined],
    ['wrong type',async()=>({loginCompleted:'true'})]
]) {
    test('only an explicit completed login may restore a reply: '+mode,async()=>{
        const store=await beginReturn(true);
        const app=boot(actorB,{store,consume});
        await flush();
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex','unverified login restored a reply');
        assert.equal(app.document.activeElement===app.item(a),true);
        assert.equal(app.y(a),276);
        assert.deepEqual(app.checks,consume?[0]:[]);
        assert.ok(app.manage(b));
        app.readOnly();
        app.window.startReply('4');
        assert.equal(app.document.activeElement===app.fields['cmt-content'],true);
        assert.deepEqual(app.checks,consume?[0]:[]);
        app.readOnly();
    });
}

for (const mode of ['list again','focus','scroll','switch','expiry','deleted','direct reply']) {
    test('one login confirmation pending during '+mode,async()=>{
        const store=await beginReturn(true);
        const done=Promise.withResolvers();
        const app=boot(actorA,{store,consume:()=>done.promise,rootHeight:112});
        await flush();
        assert.deepEqual(app.checks,[0],'reply confirmation must be called once without arguments');
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex');
        const editor=app.fields['cmt-content'];
        if (mode==='focus') editor.focus();
        if (mode==='scroll') app.move(1560);
        if (mode==='switch') app.change(actorB);
        if (mode==='expiry') app.advance(16*60*1000);
        if (mode==='direct reply') app.window.startReply('4');
        if (mode==='deleted') app.setRows([{id:a,deleted:true},...rows.slice(1)]);
        if (mode==='deleted' || mode==='list again') app.window.fetchComments(1);
        await flush();
        done.resolve({loginCompleted:true});
        await flush();
        assert.deepEqual(app.checks,[0]);
        app.readOnly();
        if (mode==='list again' || mode==='direct reply') {
            assert.equal(app.document.activeElement===editor,true);
            assert.equal(app.fields['reply-indicator'].style.display,'flex');
            editor.value='explicit';
            await app.window.postComment();
            const writes=app.requests.filter(request=>request.op==='create');
            assert.equal(writes.length,1);
            assert.equal(writes[0].args.parent_id,mode==='direct reply'?'4':a);
        } else {
            assert.notEqual(app.fields['reply-indicator'].style.display,'flex');
            if (mode==='focus') assert.equal(app.document.activeElement===editor,true);
            else if (mode==='scroll') assert.equal(app.window.scrollY,1560);
            else assert.equal(app.document.activeElement===app.item(a),true);
        }
    });
}

test('header, generic login, guest, missing target and direct member actions never consume a reply return',async()=>{
    for (const source of ['header','general','guest','missing','prior member reply','direct']) {
        const initial=boot(source==='prior member reply'?actorA:null);
        await flush();
        if (['guest','missing','prior member reply'].includes(source)) initial.window.startReply(a);
        if (source==='general') await initial.login();
        else if (source!=='direct') initial.events.get('moony:before-login')();
        const app=boot(source==='guest'?null:actorB,{store:initial.store,data:source==='missing'?rows.slice(1):rows});
        await flush();
        if (source==='direct') {
            app.window.startReply('4');
            assert.equal(app.document.activeElement===app.fields['cmt-content'],true);
        } else assert.notEqual(app.fields['reply-indicator'].style.display,'flex',source);
        assert.deepEqual(initial.checks,[]);
        assert.deepEqual(app.checks,[]);
        app.readOnly();
    }
});

test('wrong app path or changed document language cannot activate a restored reply',async()=>{
    for (const stage of ['before','during']) {
        const store=await beginReturn(true);
        const pause=Promise.withResolvers();
        const app=boot(actorA,{store,consume:()=>pause.promise});
        if (stage==='before') app.window.location.pathname='/different/';
        await flush();
        if (stage==='during') app.document.documentElement.lang='ja';
        pause.resolve({loginCompleted:true});
        await flush();
        assert.deepEqual(app.checks,stage==='before'?[]:[0],'unexpected login check for another app');
        assert.notEqual(app.fields['reply-indicator'].style.display,'flex','language changed while confirming the return');
        app.readOnly();
    }
});

test('a same-member focus recheck does not hide or move the active reply editor', async()=>{
    const app=boot(actorA);
    await flush();
    const editor=app.fields['cmt-content'];
    app.window.startReply(a);
    editor.value='draft';
    const before={y:app.window.scrollY,count:app.focuses.length,scrolls:app.scrolls.length};
    const wait=Promise.withResolvers();
    app.window.MoonyAuth.session=()=>wait.promise;
    const refresh=app.events.get('focus')();
    assert.ok(!app.manage(a) && app.fields['cmt-submit'].disabled);
    assert.ok(app.document.activeElement===editor && editor.readOnly,'validation removed editor focus');
    wait.resolve({user:{id:actorA.sub},nickname:'updated'});
    await refresh;
    assert.ok(app.document.activeElement===editor && !editor.readOnly && editor.value==='draft');
    assert.ok(app.fields['cmt-nickname'].value==='updated');
    assert.deepEqual({y:app.window.scrollY,count:app.focuses.length,scrolls:app.scrolls.length},before);
    assert.equal(app.fields['reply-indicator'].style.display,'flex');
    app.readOnly();
});

const draftKey='kpopface_comment_draft_78';
const text='  synthetic draft\n for review  ';
async function fromComposer(reply=true) {
    const initial=boot(null,{lifecycle:true});
    await flush();
    const editor=initial.fields['cmt-content'];
    if (reply) {
        editor.value='separate root';
        initial.window.startReply(a);
    }
    editor.value=text;
    editor.setSelectionRange(2,7);
    editor.getBoundingClientRect=()=>({top:104});
    await Promise.all([initial.window.postComment(),initial.window.postComment()]);
    assert.ok(initial.store.has(draftKey));
    assert.equal(initial.store.get(key).includes('synthetic'),false);
    initial.events.get('pagehide')();
    assert.equal(editor.value,'');
    initial.readOnly();
    return initial;
}

for (const reply of [false,true]) for (const success of [false,true]) {
    test('78 '+(reply?'reply':'comment')+' returns after '+(success?'sign-in':'cancel')+' without submitting',async()=>{
        const {store}=await fromComposer(reply);
        let count=0;
        const app=boot(success?actorB:null,{store,lifecycle:true,replyLayout:{},consume:async options=>{
            if (options?.returnId!=='00000000-0000-4000-8000-000000000078') throw Error();
            count++;
            return {loginCompleted:success,loginCancelled:!success};
        }});
        await flush();
        const editor=app.fields['cmt-content'];
        assert.equal(count,1);
        assert.deepEqual(app.checks,[1]);
        assert.equal(store.has(draftKey),false);
        assert.equal(app.fields['free-detail'].open,true);
        assert.equal(app.document.activeElement,editor);
        assert.equal(editor.value,text);
        assert.deepEqual([editor.selectionStart,editor.selectionEnd],[2,7]);
        assert.equal(app.fields['reply-indicator'].style.display==='flex',reply);
        assert.equal(editor.getBoundingClientRect().top,104);
        assert.equal(app.fields['cmt-status'].textContent,success?'':'Sign-in canceled. Your draft is still here.');
        app.readOnly();
        if (success) {
            await Promise.all([app.window.postComment(),app.window.postComment()]);
            const writes=app.requests.filter(r=>r.op==='create');
            assert.equal(writes.length,1);
            assert.equal(writes[0].args.parent_id,reply?a:null);
            assert.equal(writes[0].args.content,text.trim());
            assert.equal(editor.value,reply?'separate root':'');
        }
        const reload=boot(success?actorB:null,{store});
        await flush();
        assert.equal(reload.fields['cmt-content'].value,'');
        assert.deepEqual(reload.checks,[]);
        reload.readOnly();
    });
}

test('78 unconfirmed, stale, cross-approval and wrong-context returns never expose a draft',async()=>{
    for (const mode of ['unconfirmed','expired','lang','path','member cancel','guest success','both','logout','switch','same id','edited']) {
        const {store}=await fromComposer();
        if (mode==='expired'||mode==='lang') {
            const draft=JSON.parse(store.get(draftKey));
            if (mode==='expired') draft.expires=1;
            else draft.lang='ja';
            store.set(draftKey,JSON.stringify(draft));
        }
        const gate=Promise.withResolvers();
        const app=boot(mode==='guest success'?null:actorA,{store,consume:()=>gate.promise});
        if (mode==='path') app.window.location.pathname='/elsewhere/';
        await flush();
        const editor=app.fields['cmt-content'];
        assert.equal(editor.value,'');
        if (mode==='switch') app.change(actorB);
        if (mode==='logout'||mode==='same id') app.change(null);
        if (mode==='same id') app.change(actorA);
        if (mode==='edited') {editor.focus(); editor.value='later';}
        gate.resolve({loginCompleted:!['unconfirmed','member cancel'].includes(mode),loginCancelled:['member cancel','both'].includes(mode)});
        await flush();
        assert.equal(editor.value,mode==='edited'?'later':'',mode);
        assert.equal(app.fields['reply-indicator'].style.display==='flex',false,mode);
        assert.equal(store.has(draftKey),false);
        assert.ok(app.checks.length<=1);
        app.readOnly();
    }
});

test('78 a missing parent never converts a restored reply into a root comment',async()=>{
    const {store}=await fromComposer();
    const app=boot(actorA,{store,data:rows.slice(1),consume:async()=>({loginCompleted:true,loginCancelled:false})});
    await flush();
    assert.equal(app.fields['cmt-content'].value,text);
    await app.window.postComment();
    assert.match(app.fields['cmt-error'].textContent,/reply/i);
    app.readOnly();
});

test('78 blocked session storage cancels navigation without discarding guest input',async()=>{
    const app=boot(null);
    await flush();
    const editor=app.fields['cmt-content'];
    editor.value=text;
    app.window.sessionStorage.setItem=()=>{throw Error('unavailable');};
    await app.window.postComment();
    assert.equal(editor.value,text);
    assert.equal(app.fields['cmt-submit'].disabled,false);
    assert.equal(app.store.has(draftKey),false);
    assert.ok(app.fields['cmt-status'].textContent);
    app.readOnly();
});

test('78 replies remain separate when another parent is selected and clear at the account boundary',async()=>{
    const app=boot(null);
    await flush();
    const editor=app.fields['cmt-content'];
    editor.value='root';
    app.window.startReply(a);
    editor.value='first';
    app.window.startReply('4');
    assert.equal(editor.value,'');
    editor.value='second';
    app.window.startReply(a);
    assert.equal(editor.value,'first');
    app.fields['reply-indicator'].children[1].click();
    assert.equal(editor.value,'root');
    app.window.startReply('4');
    assert.equal(editor.value,'second');
    app.visibility(false);
    app.change(actorB);
    assert.equal(editor.value,'');
    app.change(null);
    app.visibility(true);
    await flush();
    app.window.startReply(a);
    assert.equal(editor.value,'');
    app.fields['reply-indicator'].children[1].click();
    assert.equal(editor.value,'');
    app.readOnly();
});

test('78 pagehide clears a pending return and prevents a late confirmation from restoring or posting',async()=>{
    const {store}=await fromComposer();
    const gate=Promise.withResolvers();
    const app=boot(actorA,{store,consume:()=>gate.promise});
    await flush();
    app.events.get('pagehide')();
    gate.resolve({loginCompleted:true,loginCancelled:false});
    app.events.get('pageshow')({persisted:true});
    await flush();
    assert.equal(app.fields['cmt-content'].value,'');
    assert.deepEqual(app.checks,[1]);
    app.readOnly();
});

test('78 a wrong return ID and a second tab cannot inherit a confirmed sign-in',async()=>{
    const {store}=await fromComposer();
    const separate=boot(actorA);
    const copied=boot(actorA,{store:new Map(store),consume:async()=>({loginCompleted:false,loginCancelled:false})});
    const ops=JSON.parse(store.get(draftKey));
    ops.returnId='00000000-0000-4000-8000-000000000099';
    store.set(draftKey,JSON.stringify(ops));
    const other=boot(actorA,{store,consume:async({returnId})=>({
        loginCompleted:returnId==='00000000-0000-4000-8000-000000000078',loginCancelled:false
    })});
    await flush();
    assert.deepEqual(separate.checks,[]);
    assert.deepEqual(copied.checks,[1]);
    assert.deepEqual(other.checks,[1]);
    for(const app of [separate,copied,other]) {
        assert.equal(app.fields['cmt-content'].value,'');
        assert.equal(app.store.has(draftKey),false);
        app.readOnly();
    }
});
