import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {commentDomFixture} from '../comment-safety/comment-dom-fixture.mjs';

const source = name => readFileSync(process.env.KPOP_SITE
    ? resolve(process.env.KPOP_SITE,'static/js/'+name+'.js')
    : new URL('../../static/js/' + name + '.js',import.meta.url),'utf8');
const key = 'kpopface_pending_result';

function boot(lang,store=new Map()) {
    const {document,fields,control}=commentDomFixture();
    const events=new Map();
    const summary=control();
    for (const name of ['gender','result-title','result-percent','result-explain','loading','result-area','free-detail',
        'free-restart','free-detail-report','agency-ranking-list','.image-upload-wrap','.file-upload-content','.result-image-wrap']) {
        fields[name]=Object.assign(control(),{hidden:true,scrollIntoView(){},querySelector:()=>summary});
    }
    document.querySelector=name=>fields[name] || null;
    document.querySelectorAll=()=>[];
    document.documentElement.lang=lang;
    const context={
        document, location:new URL('http://127.0.0.1/kpopface/'+(lang==='ko'?'':lang+'/')),
        sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
        addEventListener:(name,fn)=>events.set(name,fn), URLSearchParams
    };
    context.window=context;
    vm.createContext(context);
    for (const name of ['result-security','visual-reports','app','login-return']) vm.runInContext(source(name),context);
    return {fields,events,context,store,summary,result:context.KpopfaceFreeResult};
}

test('15 free basic and detailed views restored without a photo or network requests', () => {
    for (const lang of 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ')) {
        for (const screen of ['basic','detail']) {
            const {context,result,store,fields,events}=boot(lang);
            context.currentPredictions=[{agency:'sm',percent:70},{agency:'yg',percent:30}];
            context.currentAgency='sm';
            context.currentResultTitle='Fixture';
            result.save('female');
            assert.ok(!('image' in JSON.parse(store.get(key))));
            const local = {...JSON.parse(store.get(key)),image:'legacy-local-only'};
            store.set(key,JSON.stringify(local));
            fields['free-detail'].open = screen==='detail';
            events.get('moony:before-login')();
            const restored=boot(lang,store);
            const hint=restored.context.KpopfaceReturn.take();
            assert.equal(hint.screen,screen);
            restored.result.restore(hint.screen);
            assert.equal(restored.result.screen(),screen);
            assert.equal(restored.fields['free-restart'].hidden,true);
            assert.equal(restored.fields['result-title'].textContent,'Fixture');
            assert.equal(restored.fields['result-percent'].textContent,'70%');
            assert.match(restored.fields['free-detail-report'].innerHTML,/visual-report/);
            assert.equal(restored.fields['.result-image-wrap'].style.display,'none');
            assert.equal(store.size,1);
            assert.equal(restored.context.location.search,'');
        }
    }
});

test('test screen stays free, restart only for unavailable or expired results, blocked storage is safe', () => {
    const {result,fields,context,store,events}=boot('ja');
    result.restore('test');
    assert.equal(fields['free-restart'].hidden,true);
    for(const payload of [null,'bad',JSON.stringify({lang:'ja',timestamp:Date.now()-3600000,results:[{agency:'sm',percent:20}]})]) {
        store.set(key,payload);
        result.restore('detail');
        assert.equal(fields['free-restart'].hidden,false);
        assert.match(fields['free-restart'].textContent,/無料/);
        result.clear();
    }
    context.sessionStorage = new Proxy({}, {get(){throw Error('blocked');}});
    assert.doesNotThrow(()=>events.get('moony:before-login')());
    assert.equal(context.KpopfaceReturn.take(),null);
    assert.doesNotThrow(()=>result.save('male'));
    assert.doesNotThrow(()=>result.restore('basic'));
});

test('local synthetic model completes the existing free prediction path without login or image persistence',async()=>{
    for(const lang of 'ko de en es fr id ja nl pl pt ru tr uk vi zh'.split(' ')) {
        const {context,fields,result,store}=boot(lang);
        fields['face-image']={src:'blob:fixture-image'};
        fields['label-container']={children:[],appendChild(item){this.children.push(item);}};
        context.tmImage={load:async()=>({
            getTotalClasses:()=>3,
            predict:async image=>{
                assert.equal(image,fields['face-image']);
                return [{className:'yg',probability:0.07},{className:'sm',probability:0.72},{className:'jyp',probability:0.21}];
            }
        })};
        await context.init();
        await context.predict();
        assert.equal(result.screen(),'basic');
        assert.equal(fields['result-percent'].textContent,'72%');
        assert.equal(store.size,1);
        assert.ok(!store.get(key).includes('fixture-image'));
        assert.equal(Object.hasOwn(JSON.parse(store.get(key)),'image'),false);
        assert.ok((fields['free-detail-report'].innerHTML||'').includes('visual-report'));
    }
});
