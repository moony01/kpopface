import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { commentDomFixture } from '../comment-safety/comment-dom-fixture.mjs';
import { actorA, actorB } from './actors.mjs';

const site = process.env.KPOP_SITE;
const source = name => readFileSync(site && !name.startsWith('_') ? resolve(site,name) : new URL('../../' + name, import.meta.url),'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const member = {user:{id:actorA.sub},nickname:'Fixture A'};
const renamed = {...member,nickname:'Updated A'};
const other = {user:{id:actorB.sub},nickname:'Fixture B'};
const guest = {user:null};
const row = {id:'9007199254740993', nickname:'<guest>', content:'<b>Hello</b>', created_at:'2026-01-01', mine:true, parent_id:null};
const page = {comments:[row],total:1,page:1};

function ui(session = guest, {hint=null, subscribe=true, lang='en'} = {}) {
    const dom = commentDomFixture();
    const { document, fields, control } = dom;
    const events = new Map();
    const calls = [];
    let listener;
    const api = {
        subscribe(fn) { if (!subscribe) throw Error('unavailable'); listener = fn; return () => { listener=null; }; },
        async session() { return session; },
        async consumeLoginReturn() { return {loginCompleted:true}; },
        async login(args) { calls.push(['login',args]); },
        async comment(app,operation,args) {
            assert.equal(app,'kpopface');
            calls.push([operation,args]);
            if (operation==='list') return {...page,comments:[{...row,mine:session?.user?.id===member.user.id}]};
            return {id:row.id};
        }
    };
    for (const id of ['comment-list','comment-count','reply-indicator','cmt-content','cmt-nickname',
        'cmt-login','cmt-profile-help','cmt-error','cmt-status','cmt-submit','cmt-retry','cmt-form']) {
        fields[id] = Object.assign(control(),{ value:'', innerHTML:'', hidden:false, textContent:'' });
    }
    const editor=fields['cmt-content'];
    const listen=editor.addEventListener;
    editor.addEventListener=(event,fn)=>{ if (event==='input') editor.input=fn; else listen(event,fn); };
    editor.setSelectionRange=(start,end)=>Object.assign(editor,{selectionStart:start,selectionEnd:end});
    fields['cmt-retry'].hidden=true;
    const replyButton = control();
    fields['comment-' + row.id]=Object.assign(control(), {
        querySelector: selector => selector === '.btn-reply' ? replyButton : null
    });
    document.readyState='complete';
    document.documentElement.lang=lang;
    document.querySelector=()=>null;
    const window = {
        MoonyAuth:api, document, location:{pathname:'/kpopface/en/'}, addEventListener:(name,fn)=>events.set(name,fn),
        KpopfaceReturn:{login:(service)=>service.login({app:'kpopface',lang,intent:'comment'}),take(){const data=hint; hint=null; return data;}, position:()=>{}}, confirm:()=>true, prompt:()=> 'changed'
    };
    vm.runInNewContext(source('static/js/comment.js'), {window,document,confirm:window.confirm,prompt:window.prompt,
        setTimeout,clearTimeout,console:{warn(){},error(){},log(){}}});
    return {...dom,window,api,events,calls,
        change(next){session=next;listener(next);},
        serverSession(next){session=next;},
        visibility(hidden){document.hidden=hidden;dom.documentEvents.get('visibilitychange')();},
        async submit(){fields['cmt-content'].value='sample'; await window.postComment();await flush();},
        manages:()=>fields['comment-list'].innerHTML.includes('btn-more')};
}

test('all localizations drop result/password inputs and use same-origin login', () => {
    const header = source('_includes/studio-header-head.html');
    assert.ok(header.includes('/static/js/moony-auth.js'),'shared login missing');
    assert.ok(!source('_layouts/default.html').includes('supabase-js'));
    for (const lang of 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ')) {
        const form = source('_includes/comment_section_' + lang + '.html');
        assert.doesNotMatch(form,/cmt-(password|facetype)/);
        assert.ok(form.includes('comment-login.html'));
    }
});

test('guest and member compose immediately, with a localized error below the focused editor', async () => {
    for (const session of [guest,member]) {
        const app=ui(session,{lang:'ko'});
        await flush();
        const f=app.fields, editor=f['cmt-content'];
        assert.equal(f['cmt-form'].hidden,false);
        assert.equal(editor.readOnly,false);
        assert.equal(f['cmt-login'].hidden,!!session.user);
        assert.equal(f['cmt-nickname'].hidden,!session.user);
        if (!session.user) assert.equal(f['cmt-login'].textContent,'등록하려면 로그인해 주세요.');
        for (const reply of [false,true]) {
            if (reply) app.window.startReply(row.id);
            for (const value of ['', '  \t\n ']) {
                editor.value=value;
                f['cmt-submit'].focus();
                await app.window.postComment();
                assert.equal(app.document.activeElement,editor);
                assert.equal(editor.attributes.get('aria-invalid'),'true');
                assert.match(editor.attributes.get('aria-describedby'),/cmt-error/);
                assert.equal(f['cmt-error'].textContent,reply?'답글 내용을 입력해 주세요.':'댓글 내용을 입력해 주세요.');
            }
            editor.value='valid';
            editor.input();
            assert.equal(f['cmt-error'].textContent,'');
            assert.notEqual(editor.attributes.get('aria-invalid'),'true');
        }
        assert.deepEqual(app.calls.map(([op])=>op),['list']);
    }
});

test('selecting and cancelling a reply leaves an independent original draft and restores focus',async()=>{
    const app=ui(guest);
    await flush();
    const f=app.fields, editor=f['cmt-content'];
    editor.value='  original  ';
    app.window.startReply(row.id);
    assert.equal(app.document.activeElement,editor);
    assert.equal(editor.value,'');
    editor.value='reply';
    f['reply-indicator'].children[1].click();
    assert.equal(editor.value,'  original  ');
    assert.equal(app.document.activeElement,f['comment-'+row.id].querySelector('.btn-reply'));
    assert.deepEqual(app.calls.map(([op])=>op),['list']);
});

test('Kakao missing/unverified/link only/conflict/denial: public reads, no management, login never posts', async () => {
    for (const state of ['missing','unverified','link','conflict','denied','expired']) {
        const app=ui({...guest,state});
        await flush();
        assert.ok(app.calls.some(([op])=>op==='list'),'public list not requested');
        assert.equal(app.manages(),false);
        assert.equal(app.fields['cmt-login'].hidden,false,'guest needs a direct login entry');
        assert.equal(app.fields['cmt-form'].hidden,false);
        await app.submit();
        await flush();
        assert.deepEqual(JSON.parse(JSON.stringify(app.calls.at(-1))),['login',{app:'kpopface',lang:'en',intent:'comment'}]);
        app.change(member);
        await flush();
        assert.ok(app.calls.every(([op])=>['list','login'].includes(op)));
    }
});

test('explicit reply and owner actions, account change and stale list discarded, restored pages fail closed', async () => {
    const app = ui(member);
    await flush();
    assert.equal(app.manages(),true);
    assert.ok(!app.fields['comment-list'].innerHTML.includes('<guest>'));
    app.window.startReply(row.id);
    await app.submit();
    await app.window.handleEdit(row.id);
    await app.window.handleDelete(row.id);
    assert.deepEqual(app.calls.map(([op])=>op).filter(op=>op!=='list'),['create','update','delete']);
    const create = app.calls.find(([op])=>op==='create')[1];
    assert.equal(create.parent_id,row.id);
    assert.deepEqual(Object.keys(create).sort(),['content','nickname','parent_id']);
    const slow = Promise.withResolvers();
    const original = app.api.comment;
    app.api.comment = ()=>slow.promise;
    app.window.fetchComments(1);
    await flush();
    app.api.comment = original;
    app.change(other);
    assert.equal(app.manages(),false);
    await flush();
    slow.resolve(page);
    await flush();
    assert.equal(app.manages(),false);
    app.change(member);
    await flush();
    app.events.get('pagehide')();
    assert.equal(app.manages(),false);
    app.api.session = async ()=>{throw Error('offline');};
    app.events.get('pageshow')({persisted:true});
    await flush();
    assert.equal(app.manages(),false);
    await app.submit();
    assert.equal(app.calls.filter(([op])=>op==='create').length,1);
});

test('revalidation and write races cannot publish an old draft as a new account, public list recovers', async () => {
    const app=ui(member);
    await flush();
    const wait=Promise.withResolvers();
    app.api.session = ()=>wait.promise;
    const pending=app.submit();
    app.change(other);
    wait.resolve(member);
    await pending;
    assert.equal(app.calls.filter(([op])=>op==='create').length,0);
    assert.equal(app.fields['cmt-content'].value,'');
    const original=app.api.comment;
    app.api.comment=async ()=>{ throw Error('offline'); };
    await app.window.fetchComments(1);
    assert.equal(app.fields['cmt-retry'].hidden,false);
    app.api.comment=original;
    app.fields['cmt-retry'].click();
    await flush();
    assert.equal(app.fields['cmt-retry'].hidden,true);
    assert.ok(app.fields['comment-list'].innerHTML.includes('Hello'));
});

test('tab return hint is one shot, bounded, language-scoped, and never copies result data', () => {
    const store = new Map([['kpopface_pending_result',JSON.stringify({image:'private-placeholder',results:[{agency:'yg'}]})]]);
    function boot(lang='ja') {
        const events = new Map();
        const window = {addEventListener:(type,fn)=>events.set(type,fn),KpopfaceFreeResult:{screen:()=> 'detail'}};
        const document = {documentElement:{lang},querySelector:()=>null};
        const sessionStorage = {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
        vm.runInNewContext(source('static/js/login-return.js'),{window,document,sessionStorage});
        return { save(){window.KpopfaceReturn.position(2,row.id,true);events.get('moony:before-login')();},
            read:()=>window.KpopfaceReturn.take()};
    }
    boot().save();
    const key = [...store.keys()].find(name=> name!=='kpopface_pending_result');
    const data = JSON.parse(store.get(key));
    assert.deepEqual(Object.keys(data).sort(),['anchor','expires','lang','page','reply','screen']);
    assert.equal(data.anchor,row.id);
    assert.equal(data.screen,'detail');
    assert.ok(data.expires>Date.now() && data.expires<=Date.now()+15*60*1000);
    assert.equal(boot().read().page,2);
    assert.equal(boot().read(),null);
    boot().save();
    assert.equal(boot('ko').read(),null);
    for (const override of [{expires:1},{expires:Date.now()+86400000},{anchor:'//bad'},{page:-1},{screen:'url'}]) {
        store.set(key,JSON.stringify({...data,...override}));
        assert.equal(boot().read(),null);
    }
});

test('cancel and success return to the selected conversation without a replay', async () => {
    const hint={screen:'basic',page:2,reply:true,anchor:row.id,lang:'en',expires:Date.now()+60000};
    for(const session of [guest,member]) {
        const app=ui(session,{hint});
        await flush();
        const [[op,args]]=app.calls;
        assert.equal(op,'list');
        assert.equal(args.page,2);
        assert.equal(args.anchor,row.id);
        assert.equal(app.calls.length,1);
        if (session.user) {
            assert.equal(app.document.activeElement,app.fields['cmt-content']);
            await app.submit();
            assert.equal(app.calls.find(([action])=>action==='create')[1].parent_id,row.id);
        } else {
            assert.equal(app.document.activeElement,app.fields['comment-'+row.id]);
        }
    }
});

test('missing session subscription, blocked refresh and stale write responses fail closed', async ()=>{
    const offline=ui(member,{subscribe:false});
    await flush();
    assert.equal(offline.manages(),false);
    await offline.submit();
    assert.ok(offline.calls.every(([op])=>op==='list'));
    const app=ui(member);
    await flush();
    const delayed=Promise.withResolvers();
    const original=app.api.comment;
    app.api.comment=(name,op,input)=>op==='create'?delayed.promise:original(name,op,input);
    const pending=app.submit();
    await flush();
    app.change(other);
    await flush();
    delayed.resolve({id:'3'});
    await pending;
    assert.equal(app.manages(),false);
    assert.equal(app.fields['cmt-status'].textContent,'');
    app.change(member);
    await flush();
    app.document.hidden=true;
    app.documentEvents.get('visibilitychange')();
    assert.equal(app.manages(),false);
    app.change(other);
    app.document.hidden=false;
    app.documentEvents.get('visibilitychange')();
    await flush();
    assert.equal(app.manages(),false);
});

test('two concurrent explicit clicks yield one request, session expiry never resubmits', async ()=>{
    const app=ui(member);
    await flush();
    await Promise.all([app.submit(),app.submit()]);
    app.api.session=async()=>guest;
    await app.submit();
    assert.equal(app.manages(),false);
    assert.equal(app.calls.filter(([op])=>op==='create').length,1);
    assert.equal(app.fields['cmt-content'].value,'');
});

test('logout racing a focus check invalidates the pending member session',async()=>{
    const app=ui(member);
    await flush();
    const pending=Promise.withResolvers();
    app.api.session=()=>pending.promise;
    const refresh=app.events.get('focus')();
    assert.equal(app.manages(),false);
    app.change(guest);
    pending.resolve(member);
    await refresh;
    await flush();
    assert.equal(app.fields['cmt-form'].hidden,false);
    assert.equal(app.manages(),false);
});

const creates = app => app.calls.filter(([op])=>op==='create').map(([,args])=>args);
const locales = 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ');
const hasName = (app,session) => app.fields['cmt-nickname'].value === (session?.nickname ?? '');

test('the nickname has an accessible name and members can compose inline in all locales', async () => {
    const checkNickname = (html, lang) => {
        const inputs = [...html.matchAll(/<input\b[^>]*id="cmt-nickname"[^>]*>/g)];
        assert.equal(inputs.length,1,lang);
        assert.match(inputs[0][0], /\sreadonly\b/);
        assert.match(inputs[0][0], /tabindex="-1"/);
        assert.match(inputs[0][0], /aria-label="[^"\s][^"]*"/);
        assert.doesNotMatch(html, /<label\b[^>]*for="cmt-nickname"/);
        assert.doesNotMatch(html, /id="cmt-write"/);
    };
    checkNickname(source('_includes/comment-login.html'), 'shared');
    assert.match(source('_includes/comment_section.html'),/nickname="Nickname"/);
    assert.doesNotMatch(source('_includes/comment-login.html'), /id="cmt-write"/);
    for (const lang of locales) {
        const html=source(site ? (lang==='ko'?'':lang+'/')+'index.html' : '_includes/comment_section_'+lang+'.html');
        if (site) checkNickname(html,lang);
        else assert.match(html,/nickname="[^"]+"/);
        const app=ui(member,{lang});
        await flush();
        const f=app.fields;
        assert.ok(hasName(app,member),'session nickname absent');
        assert.ok(f['cmt-login'].hidden && !f['cmt-form'].hidden);
        assert.ok(!f['cmt-content'].readOnly && !f['cmt-submit'].disabled);
        assert.ok(!app.document.activeElement,'initial session moved focus');
        assert.equal(creates(app).length,0);
        app.change({...member,nickname:null});
        assert.ok(!f['cmt-profile-help'].hidden && f['cmt-profile-help'].textContent.trim().length>0,lang);
    }
});

test('only the session supplies the name, and edit and profile changes never rename published rows',async()=>{
    const app=ui(member);
    await flush();
    let saved;
    const operations=[];
    app.api.comment=async (name,op,args)=>{
        operations.push(op);
        if (op==='list') return {...page,comments:[{...saved}]};
        if (op==='create') saved={...row,...args};
        if (op==='update') {
            assert.deepEqual(Object.keys(args).sort(),['content','id']);
            saved={...saved,...args};
        }
        return {id:row.id};
    };
    app.fields['cmt-nickname'].value='overridden';
    await app.submit();
    assert.ok(saved?.nickname===member.nickname && saved.parent_id===null,'untrusted field used for create');
    assert.ok(hasName(app,member),'successful post cleared profile');
    app.change(renamed);
    await flush();
    await app.window.handleEdit(row.id);
    assert.ok(saved.nickname===member.nickname && saved.content==='changed','old author snapshot changed');
    assert.ok(app.fields['comment-list'].innerHTML.includes(member.nickname));
    assert.ok(hasName(app,renamed),'no updated name after edit');
    assert.deepEqual(operations,['create','list','update','list']);
});

test('unset, legacy and invalid profiles cannot supply arbitrary names or revive a reply',async()=>{
    const hint={screen:'basic',page:1,reply:true,anchor:row.id,lang:'en',expires:Date.now()+60000};
    for (const nickname of [null,undefined,'','   ',42,'x'.repeat(21),'line\nbreak']) {
        const app=ui({user:{...member.user,nickname:'nested'},nickname},{hint});
        await flush();
        const f=app.fields;
        assert.ok(f['cmt-submit'].disabled && !f['cmt-form'].hidden,'missing profile must block posting only');
        assert.ok(!f['cmt-profile-help'].hidden && /profile|account/i.test(f['cmt-profile-help'].textContent));
        assert.ok(hasName(app,null));
        assert.ok(app.manages(),'profile must not decide ownership');
        assert.ok(app.document.activeElement===f['comment-'+row.id]);
        app.window.startReply(row.id);
        assert.ok(app.document.activeElement===f['cmt-profile-help']);
        f['cmt-nickname'].value='override';
        await app.submit();
        assert.equal(creates(app).length,0);
        app.change(member);
        assert.notEqual(f['reply-indicator'].style.display,'flex');
        assert.ok(hasName(app,member) && f['cmt-profile-help'].hidden);
    }
    const limit={...member,nickname:'⭐'.repeat(18)+'😀😀'};
    const app=ui(limit);
    await flush();
    await app.submit();
    assert.ok(creates(app)[0]?.nickname===limit.nickname,'name length counted as UTF-16 units');
});

test('same-member profile and link changes preserve a reply and focus through revalidation', async()=>{
    for (const transition of ['visible','focus','hidden','without name']) {
        const app=ui(member);
        await flush();
        const f=app.fields;
        app.window.startReply(row.id);
        assert.ok(app.document.activeElement===f['cmt-content']);
        f['cmt-content'].value='draft';
        const shareButton = app.control();
        shareButton.focus();
        if (transition==='hidden') app.visibility(true);
        if (transition==='without name') app.change({...member,nickname:null});
        app.change({...member,linked:true});
        app.change(renamed);
        if (transition==='focus') await app.events.get('focus')();
        if (transition==='hidden') app.visibility(false);
        await flush();
        assert.ok(hasName(app,renamed),'same member did not refresh nickname');
        assert.ok(f['cmt-content'].value==='draft' && f['reply-indicator'].style.display==='flex',transition);
        assert.ok(app.document.activeElement===shareButton,'stole focus');
        assert.equal(creates(app).length,0);
        await app.window.postComment();
        const [post]=creates(app);
        assert.ok(post?.parent_id===row.id && post.nickname===renamed.nickname && post.content==='draft',transition);
    }
});

test('guest transition, replaced session, hidden switch and stale validation clear private draft state',async()=>{
    for(const transition of ['logout','same ID again','other','hidden switch','stale validation','expired']) {
        const app=ui(member);
        await flush();
        const f=app.fields;
        app.window.startReply(row.id);
        f['cmt-content'].value='draft';
        const wait=Promise.withResolvers();
        if (transition==='stale validation') {
            app.api.session=()=>wait.promise;
            app.events.get('focus')();
        }
        if (transition==='hidden switch') {
            app.visibility(true);
            assert.ok(hasName(app,null) && !f['cmt-content'].value);
        }
        if (transition==='expired') {
            app.api.session=async()=>guest;
            await app.window.postComment();
        } else {
            app.change(transition==='other'||transition==='hidden switch'?other:guest);
        }
        if (transition==='same ID again') app.change(member);
        if (transition==='hidden switch') {
            app.change(member);
            app.visibility(false);
        }
        wait.resolve(member);
        await flush();
        const expected=['hidden switch','same ID again'].includes(transition)?member:transition==='other'?other:null;
        assert.ok(hasName(app,expected),'stale profile after '+transition);
        assert.ok(!f['cmt-content'].value && f['reply-indicator'].style.display!=='flex',transition);
        assert.equal(app.manages(),expected===member);
        assert.equal(creates(app).length,0);
    }
});

test('a changed profile invalidates pending checks and stale create responses without replay',async()=>{
    for (const mode of ['validation','success','rejection','silent rename']) {
        const app=ui(member);
        await flush();
        const f=app.fields;
        app.window.startReply(row.id);
        const deferred=Promise.withResolvers();
        let sent=0;
        if (mode==='validation') app.api.session=()=>deferred.promise;
        if (mode==='silent rename') app.api.session=async()=>renamed;
        const original=app.api.comment;
        app.api.comment=(name,op,args)=>{
            if (op!=='create') return original(name,op,args);
            sent++;
            return deferred.promise;
        };
        const pending=app.submit();
        await flush();
        if (mode!=='silent rename') app.change(renamed);
        f['cmt-content'].value='later';
        if (mode==='rejection') deferred.reject(Error('profile mismatch'));
        else deferred.resolve(mode==='validation'?member:{id:row.id});
        await pending;
        assert.ok(hasName(app,renamed),'stale profile after '+mode);
        assert.ok(f['cmt-content'].value==='later' && f['reply-indicator'].style.display==='flex',mode);
        assert.ok(!f['cmt-submit'].disabled && app.manages());
        assert.equal(sent,['success','rejection'].includes(mode)?1:0);
    }
});

test('server name mismatch revalidates identity, preserves only same-owner drafts and never retries',async()=>{
    for (const next of [renamed,guest,other]) {
        const app=ui(member);
        await flush();
        app.window.startReply(row.id);
        const original=app.api.comment;
        let sent=0;
        app.api.comment=async (name,op,args)=>{
            if (op!=='create') return original(name,op,args);
            sent++;
            app.serverSession(next);
            throw Error('profile mismatch');
        };
        await app.submit();
        assert.equal(sent,1);
        assert.ok(hasName(app,next),'rejected create did not refresh profile');
        assert.equal(app.manages(),next===renamed);
        const f=app.fields;
        assert.equal(!!f['cmt-content'].value,next===renamed);
        assert.equal(f['reply-indicator'].style.display==='flex',next===renamed);
        assert.ok(f['cmt-status'].textContent.length>0);
    }
});

test('profile loss while a reply confirmation is pending cannot revive the editor',async()=>{
    const hint={screen:'basic',page:1,reply:true,anchor:row.id,lang:'en',expires:Date.now()+60000};
    const app=ui(member,{hint});
    const wait=Promise.withResolvers();
    app.api.consumeLoginReturn=()=>wait.promise;
    await flush();
    app.change({...member,nickname:null});
    app.change(renamed);
    wait.resolve({loginCompleted:true});
    await flush();
    assert.ok(app.document.activeElement===app.fields['comment-'+row.id],'profile loss revived the editor');
    assert.equal(creates(app).length,0);
    app.window.startReply(row.id);
    assert.ok(app.document.activeElement===app.fields['cmt-content']);
    app.fields['reply-indicator'].children[1].click();
    assert.equal(app.document.activeElement,app.fields['comment-'+row.id].querySelector('.btn-reply'));
    await app.submit();
    assert.ok(creates(app)[0]?.parent_id===null,'explicit comment inherited a reply target');
});

// Isolated RPC double. Only create changes rows, list must find a new reply by
// its own ID even when the parent is on a different page.
async function composer(reply, {gate, reject=false, failList=false}={}) {
    const app=ui(member);
    await flush();
    const f=app.fields, writes=[], reads=[], saved=[];
    if (reply) app.window.startReply(row.id);
    assert.ok(!f['cmt-form'].hidden && !f['cmt-content'].readOnly && !f['cmt-submit'].disabled);
    app.api.comment=async (name,op,args)=>{
        if (op==='create') {
            writes.push(args);
            if (gate) await gate.promise;
            if (reject) throw Error('denied');
            const item={...row,...args,id:String(50+saved.length)};
            saved.push(item);
            return {id:item.id};
        }
        assert.ok(name==='kpopface' && op==='list');
        reads.push(args.anchor);
        if (failList) {
            failList=false;
            throw Error('list unavailable');
        }
        const visible=saved.filter(item=>item.id===args.anchor);
        return {...page,comments:[row,...visible]};
    };
    return {app,f,writes,reads,saved,async retry(){
        assert.ok(!f['cmt-retry'].hidden);
        f['cmt-retry'].click();
        await flush();
        assert.ok(f['cmt-retry'].hidden);
    }};
}

for (const reply of [false,true]) {
    const kind=reply?'reply':'comment';
    test(kind+' creates once, then reads and displays the saved row',async()=>{
        const {app,f,writes,reads,saved}=await composer(reply);
        await Promise.all([app.submit(),app.submit()]);
        assert.equal(writes.length,1);
        assert.deepEqual(Object.keys(writes[0]).sort(),['content','nickname','parent_id']);
        assert.ok(saved.length===1 && saved[0].parent_id===(reply?row.id:null) && saved[0].nickname===member.nickname);
        assert.deepEqual(reads,[saved[0].id]);
        assert.ok(f['comment-list'].innerHTML.includes('comment-'+saved[0].id));
        assert.ok(!f['cmt-content'].value && !f['cmt-submit'].disabled);
    });

    test(kind+' remains single while focus or tab activation rechecks the same member',async()=>{
        for (const mode of ['focus','paused','checking','later draft']) {
            const gate=Promise.withResolvers(), check=Promise.withResolvers();
            const {app,f,writes,reads,saved}=await composer(reply,{gate});
            const pending=app.submit();
            await flush();
            if (mode==='paused') app.visibility(true);
            else if (mode==='checking') {
                app.api.session=()=>check.promise;
                app.events.get('focus')();
            } else {
                await app.events.get('focus')();
                assert.ok(f['cmt-submit'].disabled,'focus unlocked an in-flight create');
                if (mode==='later draft') f['cmt-content'].value='next';
            }
            const second=app.window.postComment();
            await flush();
            gate.resolve();
            await Promise.all([pending,second]);
            if (mode==='paused') app.visibility(false);
            check.resolve(member);
            await flush();
            assert.equal(writes.length,1);
            assert.equal(saved.length,1);
            assert.equal(reads.at(-1),saved[0].id,'lost the acknowledged row during revalidation');
            assert.ok(f['comment-list'].innerHTML.includes('comment-'+saved[0].id));
            assert.ok(f['cmt-content'].value===(mode==='later draft'?'next':''),'wrong draft after revalidation');
            assert.equal(f['reply-indicator'].style.display==='flex',reply && mode==='later draft');
            assert.ok(!f['cmt-submit'].disabled && !f['cmt-content'].readOnly);
        }
    });

    test(kind+' rejection and failed list preserve a draft only for the same member',async()=>{
        for (const next of [member,other,guest]) {
            const {app,f,writes,reads,saved,retry}=await composer(reply,{reject:true,failList:true});
            await app.submit();
            assert.ok(!app.manages() && f['cmt-submit'].disabled && !f['cmt-content'].value);
            if (next!==member) app.serverSession(next);
            await retry();
            assert.equal(saved.length,0);
            assert.equal(writes.length,1);
            assert.equal(reads.length,2);
            assert.ok(f['cmt-content'].value===(next===member?'sample':''),'lost or leaked draft after failed list');
            assert.equal(f['reply-indicator'].style.display==='flex',reply && next===member);
            assert.equal(f['cmt-submit'].disabled,false);
        }
    });

    test(kind+' acknowledgment survives a failed list and retry reads by saved ID only',async()=>{
        const {app,f,writes,reads,saved,retry}=await composer(reply,{failList:true});
        await app.submit();
        assert.equal(saved.length,1);
        assert.ok(!app.manages() && !f['cmt-content'].value);
        const acknowledged=f['cmt-status'].textContent.includes(reply?'Reply posted.':'Comment posted.')
            && /comment list/i.test(f['cmt-status'].textContent);
        await retry();
        assert.deepEqual(reads,[saved[0].id,saved[0].id],'retry lost the saved anchor');
        assert.ok(acknowledged,'a read failure was reported as a failed post');
        assert.equal(writes.length,1);
        assert.ok(f['comment-list'].innerHTML.includes('comment-'+saved[0].id));
        assert.ok(!f['cmt-content'].value && !f['cmt-submit'].disabled);
    });
}

test('a guest boundary discards parked drafts and cannot finish an old write for the new session',async()=>{
    const rejected=await composer(true,{reject:true,failList:true});
    await rejected.app.submit();
    rejected.app.change(guest);
    rejected.app.change(member);
    await flush();
    assert.ok(!rejected.f['cmt-content'].value && rejected.f['reply-indicator'].style.display!=='flex');
    const gate=Promise.withResolvers(), next=Promise.withResolvers();
    const {app,f,reads}=await composer(true,{gate});
    const pending=app.submit();
    await flush();
    await app.events.get('focus')();
    app.change(guest);
    app.change(member);
    await flush();
    const n=reads.length;
    const original=app.api.comment;
    app.api.comment=(name,op,args)=>op==='create'?next.promise:original(name,op,args);
    const later=app.submit();
    await flush();
    gate.resolve();
    await pending;
    assert.ok(f['cmt-submit'].disabled && !!f['cmt-content'].value);
    assert.equal(reads.length,n);
    next.resolve({id:'91'});
    await later;
    assert.ok(!f['cmt-submit'].disabled && !f['cmt-content'].value);
    assert.equal(reads.at(-1),'91');
});

test('a completed recheck can supersede a stuck read after an acknowledged create',async()=>{
    const {app,f,writes,reads,saved}=await composer(true);
    const original=app.api.comment, wait=Promise.withResolvers();
    let stalled=true;
    app.api.comment=async(name,op,args)=>{
        const data=await original(name,op,args);
        if (op==='list' && stalled) {
            stalled=false;
            await wait.promise;
        }
        return data;
    };
    const pending=app.submit();
    await flush();
    assert.equal(saved.length,1);
    await app.events.get('focus')();
    const enabled=!f['cmt-submit'].disabled;
    f['cmt-content'].value='next';
    wait.resolve();
    await pending;
    assert.ok(enabled,'completed refresh left the editor locked');
    assert.deepEqual(reads,[saved[0].id,saved[0].id]);
    assert.equal(writes.length,1);
    assert.ok(f['cmt-content'].value==='next');
});

test('a failed follow-up read keeps later input private and only retries for its owner',async()=>{
    for (const next of [member,other]) {
        const gate=Promise.withResolvers();
        const {app,f,writes,reads,saved,retry}=await composer(true,{gate,failList:true});
        const pending=app.submit();
        await flush();
        f['cmt-content'].value='next';
        gate.resolve();
        await pending;
        assert.ok(!f['cmt-content'].value && f['cmt-submit'].disabled);
        app.serverSession(next);
        await retry();
        assert.ok(f['cmt-content'].value===(next===member?'next':''));
        assert.equal(f['reply-indicator'].style.display==='flex',next===member);
        assert.deepEqual(reads,[saved[0].id,next===member?saved[0].id:undefined]);
        assert.equal(writes.length,1);
    }
});
