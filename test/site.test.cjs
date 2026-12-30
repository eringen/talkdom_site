const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM, VirtualConsole} = require('jsdom');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
async function waitFor(check) { for(let i=0;i<40;i++) { if(check()) return; await flush(); } assert.ok(check(), 'condition completed'); }
function setup(t, page='browser.html') {
 const errors=[];
 const dom = new JSDOM(read(page), {url:'https://site.test/'+page, runScripts:'outside-only', virtualConsole:new VirtualConsole().on('jsdomError', e=>errors.push(e))});
 const w=dom.window, calls=[], delays=new Map(), failures=new Set();
 w.fetch = async (url, options={}) => {
  const pathname=new URL(url,w.location.href).pathname;
  calls.push(pathname);
  const fullPath = path.join(root, pathname.slice(1));
  const exists = fs.existsSync(fullPath);
  const text = exists ? read(pathname.slice(1)) : 'Not Found';
  const hold=delays.get(pathname); if(hold) await hold.promise;
  const ok = exists && !failures.has(pathname);
  const status = !exists ? 404 : (failures.has(pathname) ? 500 : 200);
  // Deliberately ignore AbortSignal to exercise stale-response guards too.
  return {ok,status,headers:{get:()=>null},text:()=>Promise.resolve(text)};
 };
 w.eval(read('talkdom.js')); w.eval(read('site.js'));
 t.after(async()=>{w.document.replaceChildren();await flush();w.close();assert.deepEqual(errors,[]);});
 const button=(selector,text)=>[...w.document.querySelectorAll(selector)].find(el=>el.textContent.trim()===text);
 const title=()=>w.document.querySelector('[data-api-detail] h2')?.textContent;
 const active=selector=>[...w.document.querySelectorAll(selector+'[aria-pressed="true"]')].map(el=>el.textContent.trim());
 const hold=pathname=>{let release;const promise=new Promise(resolve=>release=resolve);delays.set(pathname,{promise});return ()=>{delays.delete(pathname);release();};};
 return {w,calls,button,title,active,hold,failures};
}

test('landing WebGL canvas survives content navigation',async t=>{
 const e=setup(t,'index.html');
 const canvas=e.w.document.querySelector('#glCanvas');
 assert.ok(canvas);
 assert.equal(canvas.style.position,'fixed');
 assert.equal(canvas.style.zIndex,'-1');
 assert.equal(canvas.closest('main#content'),null);
 assert.match(read('index.html'),/<script src="\/animation\.js\?v=[0-9a-f]{12}" defer><\/script>/);
 assert.match(read('css/input.css'),/body\s*\{\s*isolation:\s*isolate;/);
 assert.match(read('css/input.css'),/#glCanvas\s*\{[^}]*z-index:\s*-1/s);
 e.w.document.querySelector('a[href="/docs.html"]').click();
 await waitFor(()=>e.w.document.querySelector('#content')?.textContent.includes('Documentation'));
 assert.equal(e.w.document.querySelector('#glCanvas'),canvas);
 e.w.document.querySelector('a[href="/examples.html"]').click();
 await waitFor(()=>e.w.document.querySelector('#content')?.textContent.includes('Examples'));
 assert.equal(e.w.document.querySelector('#glCanvas'),canvas);
});

test('standalone initializes once and highlights exactly the displayed entry',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 assert.deepEqual(e.active('[data-category]'),['HTTP Methods']);assert.deepEqual(e.active('[data-item]'),['get:']);
 e.button('[data-item]','put:').click();await waitFor(()=>e.title()==='put:');
 assert.deepEqual(e.active('[data-item]'),['put:']);
 assert.equal(e.calls.filter(url=>url.includes('categories/http-methods')).length,1);
});

test('fragment entry initializes without executing scripts in the fragment',async t=>{
 const e=setup(t,'docs.html');
 const nav=e.w.document.querySelector('a[href="/browser.html"]');nav.click();
 await waitFor(()=>e.title()==='get:');
 assert.equal(e.w.document.querySelectorAll('[data-api-browser]').length,1);
 assert.deepEqual(e.active('[data-item]'),['get:']);
});

test('rapid category changes ignore the older category response',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 const release=e.hold('/partials/browser/categories/combined-methods.html');
 e.button('[data-category]','Combined').click();e.button('[data-category]','API').click();
 await waitFor(()=>e.title()==='talkDOM.send()');release();await flush();await flush();
 assert.equal(e.title(),'talkDOM.send()');assert.deepEqual(e.active('[data-category]'),['API']);assert.deepEqual(e.active('[data-item]'),['talkDOM.send()']);
});

test('rapid item clicks ignore older detail responses',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 const release=e.hold('/partials/browser/details/post.html');
 e.button('[data-item]','post:').click();e.button('[data-item]','delete:').click();
 await waitFor(()=>e.title()==='delete:');release();await flush();await flush();
 assert.equal(e.title(),'delete:');assert.deepEqual(e.active('[data-item]'),['delete:']);
});

test('changing category cancels its old pending default detail',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 const release=e.hold('/partials/browser/details/get-apply.html');
 e.button('[data-category]','Combined').click();await waitFor(()=>e.w.document.querySelector('[data-item]')?.textContent==='get:apply:');
 e.button('[data-category]','DOM').click();await waitFor(()=>e.title()==='apply:');
 release();await flush();await flush();assert.equal(e.title(),'apply:');assert.deepEqual(e.active('[data-item]'),['apply:']);
});

test('failure clears old detail and clicking again retries successfully',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 const url='/partials/browser/details/post.html';e.failures.add(url);
 e.button('[data-item]','post:').click();await waitFor(()=>e.w.document.querySelector('[data-api-detail] [role="alert"]'));
 assert.equal(e.title(),undefined);assert.deepEqual(e.active('[data-item]'),['post:']);
 e.failures.delete(url);e.button('[data-item]','post:').click();await waitFor(()=>e.title()==='post:');
});

test('Back restores the category and selected item without duplicate initialization',async t=>{
 const e=setup(t,'docs.html');e.w.document.querySelector('a[href="/browser.html"]').click();await waitFor(()=>e.title()==='get:');
 e.button('[data-category]','API').click();await waitFor(()=>e.title()==='talkDOM.send()');
 e.button('[data-item]','talkDOM.config').click();await waitFor(()=>e.title()==='talkDOM.config');
 e.w.document.querySelector('a[href="/docs.html"]').click();await waitFor(()=>!e.w.document.querySelector('[data-api-browser]'));
 await new Promise(resolve=>{e.w.addEventListener('popstate',resolve,{once:true});e.w.history.back();});
 await waitFor(()=>e.title()==='talkDOM.config');assert.deepEqual(e.active('[data-category]'),['API']);assert.deepEqual(e.active('[data-item]'),['talkDOM.config']);
 const before=e.calls.length;e.button('[data-item]','talkDOM.deliver()').click();await waitFor(()=>e.title()==='talkDOM.deliver()');assert.equal(e.calls.length-before,1);
});

test('every category and item resolves to a matching reference with one highlight',async t=>{
 const e=setup(t);await waitFor(()=>e.title()==='get:');
 for(const category of [...e.w.document.querySelectorAll('[data-category]')]) {
  category.click();await waitFor(()=>e.w.document.querySelector('[data-api-items]').getAttribute('aria-busy')==='false' && e.w.document.querySelector('[data-api-detail]').getAttribute('aria-busy')==='false');
  for(const item of [...e.w.document.querySelectorAll('[data-item]')]) {
   item.click();await waitFor(()=>e.w.document.querySelector('[data-api-detail]').getAttribute('aria-busy')==='false');
   const expected=new JSDOM(read(item.dataset.item.slice(1))).window.document.querySelector('h2').textContent;
   assert.equal(e.title(),expected);assert.equal(e.active('[data-item]').length,1);
  }
 }
});

test('new examples cover text safety, persistence, and outer swaps',async t=>{
 const e=setup(t,'examples.html');
 e.button('button','Show first message').click();
 assert.equal(e.w.document.querySelector('[receiver="demo9"]').textContent.trim(),'Updated as plain text with talkDOM.');
 e.button('button','Choose dark').click();
 const saved=JSON.parse(e.w.localStorage.getItem('talkDOM:demo10'));
 assert.equal(saved.content,'Preference saved as dark');
 e.button('button','Load Replacement').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="demo11"]')?.textContent.includes('Replacement loaded.'));
 assert.equal(e.w.document.querySelector('[receiver="demo11"]').getAttribute('accepts'),'outer');
 assert.ok(e.w.document.querySelector('button[sender^="demo11 "]'));
});

test('standalone page bodies match their fragments',()=>{
 for(const page of ['index','browser','docs','examples']) {
  const full=new JSDOM(read(page+'.html'));const fragment=read('partials/'+(page==='index'?'home':page)+'-content.html');
  const partial=new JSDOM('<!doctype html><body>'+fragment+'</body>');
  assert.equal(full.window.document.querySelector('main').innerHTML.trim(),partial.window.document.body.innerHTML.trim());
  assert.equal(full.window.document.querySelector('script[src="/talkdom.js?v=0.8.0"]')!==null,true);
  assert.equal(full.window.document.querySelector('script[src^="/site.js?v="]')!==null,true);
  full.window.close();
  partial.window.close();
 }
});

test('morph playground preserves keyed nodes, focused drafts and ignored widget state',async t=>{
 const e=setup(t,'docs.html');
 e.w.document.querySelector('a[href="/examples.html"]').click();
 await waitFor(()=>e.w.document.getElementById('morph-form'));
 const input=e.w.document.getElementById('morph-draft');
 const alpha=e.w.document.querySelector('[data-morph-key="alpha"]');
 const beta=e.w.document.querySelector('[data-morph-key="beta"]');
 const widget=e.w.document.getElementById('morph-widget');
 widget.open=true;
 input.focus();input.value='Unsent draft';input.setSelectionRange(2,6);
 e.w.document.getElementById('morph-form').dispatchEvent(new e.w.SubmitEvent('submit',{bubbles:true,cancelable:true}));
 await waitFor(()=>beta.textContent.includes('updated'));
 assert.equal(e.w.document.getElementById('morph-draft'),input);
 assert.equal(e.w.document.activeElement,input);
 assert.equal(input.value,'Unsent draft');
 assert.equal(input.selectionStart,2);assert.equal(input.selectionEnd,6);
 assert.equal(e.w.document.querySelector('#morph-cards li:first-child'),beta);
 assert.equal(e.w.document.querySelector('#morph-cards li:last-child'),alpha);
 assert.equal(widget.open,true);assert.ok(widget.textContent.includes('Client-managed notes'));
 assert.equal(e.w.document.querySelector('.talkdom-loading'),null);
});

test('loading indicator works on fetched examples and cleans up on completion',async t=>{
 const e=setup(t,'docs.html');e.w.document.querySelector('a[href="/examples.html"]').click();await waitFor(()=>e.w.document.querySelector('[receiver="demo6a"]'));
 const box=e.w.document.querySelector('[receiver="demo6a"]'),release=e.hold('/partials/demos/hello.html');
 const pending=new Promise(resolve=>box.addEventListener('talkdom:done',resolve,{once:true}));
 e.button('button','Load with Indicator').click();
 assert.equal(box.classList.contains('talkdom-loading'),true);release();await pending;assert.equal(box.classList.contains('talkdom-loading'),false);assert.ok(box.textContent.includes('Hello'));
});

test('the Forms reference lists the four released selectors', async t => {
 const e=setup(t);
 e.button('[data-category]','Forms').click();
 await waitFor(()=>e.title()==='post:with:');
 const items=[...e.w.document.querySelectorAll('[data-item]')].map(el=>el.textContent.trim());
 assert.deepEqual(items,['post:with:','post:with:apply:','put:with:','put:with:apply:']);
 for(const selector of items) assert.equal(typeof e.w.talkDOM.methods[selector],'function');
});

test('example alternatives cover text vs html, append/clear, broadcast, and event senders', async t => {
 const e=setup(t,'examples.html');
 e.button('button','Load Raw Text (text)').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="demo1"]').textContent.includes('<div'));
 assert.equal(e.w.document.querySelector('[receiver="demo1"] p'),null);
 e.button('button','Load HTML (inner)').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="demo1"] p')?.textContent.includes('Hello from talkDOM!'));

 e.button('button','Append Deploy').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="demo2"]').textContent.includes('Release v0.8.0'));
 e.button('button','Append Notice').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="demo2"]').textContent.includes('Worker queue spike'));
 e.button('button','Clear Feed').click();
 assert.equal(e.w.document.querySelector('[receiver="demo2"]').children.length,0);

 e.button('button','Broadcast to Both Badges').click();
 const badges=[...e.w.document.querySelectorAll('[receiver="demo4-badge"]')].map(el=>el.textContent.trim());
 assert.deepEqual(badges,['Broadcasted!','Broadcasted!']);

 const input=e.w.document.querySelector('input[sender-input]');
 input.dispatchEvent(new e.w.Event('input',{bubbles:true}));
 assert.ok(e.w.document.querySelector('[receiver="demo-events"]').textContent.includes('sender-input'));
 const select=e.w.document.querySelector('select[sender-change]');
 select.dispatchEvent(new e.w.Event('change',{bubbles:true}));
 assert.ok(e.w.document.querySelector('[receiver="demo-events"]').textContent.includes('sender-change'));
 e.button('button','Double-click me').dispatchEvent(new e.w.MouseEvent('dblclick',{bubbles:true}));
 assert.ok(e.w.document.querySelector('[receiver="demo-events"]').textContent.includes('sender-dblclick'));
});

test('inner morph status board keeps keyed row identity and ignored notes across snapshots', async t => {
 const e=setup(t,'docs.html');
 e.w.document.querySelector('a[href="/examples.html"]').click();
 await waitFor(()=>e.w.document.querySelector('[receiver="morph-board"]'));
 const board=e.w.document.querySelector('[receiver="morph-board"]');
 const worker=board.querySelector('[data-morph-key="worker"]');
 const notes=e.w.document.getElementById('board-notes');
 notes.open=true;
 e.button('button','Load Busy Snapshot').click();
 await waitFor(()=>worker.textContent.includes('38 jobs'));
 assert.equal(board.querySelector('ul li:first-child'),worker);
 assert.equal(notes.open,true);
 assert.ok(notes.textContent.includes('Local operator note'));
 e.button('button','Load Healthy Snapshot').click();
 await waitFor(()=>worker.textContent.includes('4 jobs'));
 assert.equal(board.querySelector('ul li:nth-child(2)'),worker);
 assert.equal(notes.open,true);
});

test('lifecycle log, accepts guard, persist reset, and programmatic alternatives work', async t => {
 const e=setup(t,'examples.html');
 e.button('button','Load with Indicator').click();
 await waitFor(()=>e.w.document.querySelector('[data-event-log="demo6a"]').textContent.includes('talkdom:done'));
 assert.ok(e.w.document.querySelector('[data-event-log="demo6a"]').textContent.includes('talkdom:start'));
 e.button('button','Trigger 404 Error').click();
 await waitFor(()=>e.w.document.querySelector('[data-event-log="demo6a"]').textContent.includes('talkdom:error'));
 e.button('button','Clear log').click();
 assert.ok(e.w.document.querySelector('[data-event-log="demo6a"] [data-event-empty]'));

 e.button('button','Try HTML as Text').click();
 const demo9=e.w.document.querySelector('[receiver="demo9"]');
 assert.equal(demo9.textContent.trim(),'<b>Literal tags stay escaped</b>');
 assert.equal(demo9.querySelector('b'),null);
 e.button('button','Try Blocked HTML (inner)').click();
 await flush();await flush();
 assert.equal(demo9.textContent.trim(),'<b>Literal tags stay escaped</b>');

 e.button('button','Choose system').click();
 assert.equal(JSON.parse(e.w.localStorage.getItem('talkDOM:demo10')).content,'Preference saved as system');
 e.button('button','Clear Saved').click();
 assert.equal(e.w.localStorage.getItem('talkDOM:demo10'),null);
 assert.equal(e.w.document.querySelector('[receiver="demo10"]').textContent.trim(),'No preference selected yet.');

 e.w.eval(e.button('button','talkDOM.deliver()').getAttribute('onclick'));
 await waitFor(()=>e.w.document.querySelector('[receiver="demo8"]').textContent.includes('colons : pipes | semicolons ;'));
 e.w.eval(e.button('button','talkDOM.morph()').getAttribute('onclick'));
 await waitFor(()=>e.w.document.querySelector('[receiver="demo8"]').textContent.includes('talkDOM.morph()'));
});

test('toggle background wins CSS cascade and morphing is featured first', async t => {
 const e=setup(t,'examples.html');
 assert.equal(e.w.document.querySelector('main section')?.id,'sec-morph');
 const box=e.w.document.querySelector('[receiver="demo5"]');
 assert.ok(box.classList.contains('demo-stage'));
 assert.equal([...box.classList].some(c=>c.startsWith('bg-gray-')||c.startsWith('border-gray-')),false);
 const btn=e.button('button','Toggle Background');
 btn.click();
 assert.equal(box.classList.contains('bg-amber-400/20'),true);
 btn.dispatchEvent(new e.w.MouseEvent('dblclick',{bubbles:true}));
 assert.equal(box.classList.contains('bg-amber-400/20'),false);
 const css=read('dist/tailwind.css');
 const base=css.indexOf('.demo-stage');
 assert.ok(base>=0);
 for(const cls of ['.border-dashed','.border-amber-400\\/60','.bg-amber-400\\/20']) {
  assert.ok(css.indexOf(cls)>base, cls+' must follow .demo-stage in dist/tailwind.css');
 }
});

test('homepage sends, resets and copies real markup, including the script tag', async t=>{
 const {w,button}=setup(t,'index.html'), doc=w.document;
 const output=doc.querySelector('[receiver="reply"]');
 button('button','Send message').click();
 await waitFor(()=>output.textContent==='Hello, DOM!');
 button('button','Reset').click();
 await waitFor(()=>output.textContent==='Waiting…');
 const copied=[];
 w.navigator.clipboard={writeText:async value=>copied.push(value)};
 for (const action of doc.querySelectorAll('[data-copy-source]')) action.click();
 assert.match(copied[0],/sender="reply text: Hello, DOM!"/);
 assert.match(copied[1],/^<script src="https:.*talkdom@0\.8\.0/);
});

test('compact navigation and the desktop index point at real sections after a swap', async t=>{
 const {w}=setup(t,'index.html'), doc=w.document;
 doc.querySelector('.topnav a[href="/docs.html"]').click();
 await waitFor(()=>doc.querySelector('select[data-jump]'));
 const jump=doc.querySelector('[data-jump]');
 assert.equal(doc.querySelector('.topnav [aria-current]').textContent,'Docs');
 assert.equal(doc.title,'Documentation - talkDOM');
 const sections=Array.from(doc.querySelectorAll('.toc a'),a=>a.hash);
 assert.deepEqual(Array.from(jump.options,o=>o.value).filter(Boolean),sections);
 for(const hash of sections) assert.ok(doc.querySelector(hash),hash);
 jump.value='#morphing';
 jump.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(w.location.hash,'#morphing');
});
