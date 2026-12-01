import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V28 marker mismatch: '+a.slice(0,100));return s.replace(a,()=>b)};
let server=fs.readFileSync('server.mjs','utf8'),home=fs.readFileSync('public/index.html','utf8'),admin=fs.readFileSync('public/admin.html','utf8');
if(!server.includes('V27_CHICKEN_CATEGORIES')||server.includes('V28_CATEGORY_MANAGER'))throw Error('V28 requires compiled V27 exactly once');
const helpers=String.raw`
// V28_CATEGORY_MANAGER: persistent, non-destructive catalog navigation.
db.exec("CREATE TABLE IF NOT EXISTS v28_categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,emoji TEXT NOT NULL,position INTEGER NOT NULL,parent TEXT NOT NULL DEFAULT '',virtual INTEGER NOT NULL DEFAULT 0,visible INTEGER NOT NULL DEFAULT 1)");
function v28Init(){if(q("SELECT v FROM config WHERE k='v28_categories_initialized'"))return;db.exec('BEGIN IMMEDIATE');try{
 let pos=0;for(const [id,name,emoji] of categories){if(['chicken_frozen','chicken_chilled'].includes(id))continue;run('INSERT OR IGNORE INTO v28_categories VALUES(?,?,?,?,?,?,?)',id,name,emoji,pos++,'',0,1)}
 run('INSERT OR IGNORE INTO v28_categories VALUES(?,?,?,?,?,?,?)','chicken','الدجاج','🐔',pos++,'',1,1);
 for(const [i,id,name,emoji] of [[0,'chicken_frozen','دجاج مجمد','❄️'],[1,'chicken_chilled','دجاج مبرد','🍗']])run('INSERT OR IGNORE INTO v28_categories VALUES(?,?,?,?,?,?,?)',id,name,emoji,i,'chicken',0,1);
 for(const r of all('SELECT DISTINCT cat FROM products')){if(r.cat&&!['all','offers','chicken'].includes(r.cat)&&!q('SELECT id FROM v28_categories WHERE id=?',r.cat))run('INSERT INTO v28_categories VALUES(?,?,?,?,?,?,?)',r.cat,r.cat,'📦',pos++,'',0,1)}
 run("INSERT INTO config(k,v) VALUES('v28_categories_initialized','1')");db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}}
function v28Rows(){return all('SELECT c.*, (SELECT count(*) FROM products p WHERE p.cat=c.id) AS products FROM v28_categories c ORDER BY c.position,c.id')}
function v28Ordered(rows){return rows.filter(x=>!x.parent).flatMap(x=>[x,...rows.filter(y=>y.parent===x.id)])}
function v28Sync(){categories.splice(0,categories.length,...v28Ordered(v28Rows()).filter(r=>!r.virtual).map(r=>[r.id,r.name,r.emoji]))}
function v28Public(){const rows=v28Rows(),visible=new Set(rows.filter(x=>x.visible&&!x.parent).map(x=>x.id));return v28Ordered(rows).filter(x=>x.visible&&(!x.parent||visible.has(x.parent))).map(r=>[r.id,r.name,r.emoji,r.parent,r.virtual])}
function v28State(){return v28Ordered(v28Rows())}
function v28Name(n,id){n=requireField(n,80);if(v28Rows().some(r=>r.id!==id&&r.name.toLowerCase()===n.toLowerCase()))fail(409,'يوجد قسم بهذا الاسم');return n}
function v28Icon(v){return clean(v,10)||'📦'}
function v28Change(b){if(!b||typeof b!=='object')fail(400,'طلب غير صحيح');db.exec('BEGIN IMMEDIATE');try{
 const rows=v28Rows(),id=clean(b.id,80),r=rows.find(x=>x.id===id);
 if(b.action==='add'){if(rows.length>=80)fail(409,'الحد الأقصى 80 قسمًا');let name=v28Name(b.name,''),parent=clean(b.parent,80);if(parent&&!rows.some(x=>x.id===parent&&x.virtual&&!x.parent))fail(400,'القسم الرئيسي غير صحيح');let pos=Math.max(-1,...rows.filter(x=>x.parent===parent).map(x=>x.position))+1;run('INSERT INTO v28_categories VALUES(?,?,?,?,?,?,?)','c_'+randomBytes(12).toString('hex'),name,v28Icon(b.emoji),pos,parent,0,1)}
 else{if(!r)fail(404,'القسم غير موجود');if(b.action==='edit')run('UPDATE v28_categories SET name=?,emoji=? WHERE id=?',v28Name(b.name,id),v28Icon(b.emoji),id);
 else if(b.action==='visibility'){if(typeof b.visible!=='boolean')fail(400,'خيار غير صحيح');run('UPDATE v28_categories SET visible=? WHERE id=?',b.visible?1:0,id)}
 else if(b.action==='move'){if(![-1,1].includes(b.direction))fail(400,'اتجاه غير صحيح');let siblings=rows.filter(x=>x.parent===r.parent),i=siblings.findIndex(x=>x.id===id),j=i+b.direction;if(j>=0&&j<siblings.length){[siblings[i],siblings[j]]=[siblings[j],siblings[i]];siblings.forEach((x,k)=>run('UPDATE v28_categories SET position=? WHERE id=?',k,x.id))}}
 else if(b.action==='delete'){if(r.products||rows.some(x=>x.parent===id))fail(409,'القسم يحتوي على منتجات أو أقسام فرعية؛ انقلها أو أخفِ القسم من القائمة أولاً');run('DELETE FROM v28_categories WHERE id=?',id)}
 else fail(400,'عملية غير صحيحة')}
 db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e}v28Sync();return v28State()}
v28Init();v28Sync();
`;
server=patch(server,'const server=http.createServer',helpers+'\nconst server=http.createServer');
server=patch(server,"if(p==='/api/categories'&&m==='GET')return json(res,categories);","if(p==='/api/categories'&&m==='GET')return json(res,v28Public());");
const routes=String.raw`
if(p==='/api/admin/v28/categories'&&m==='GET'){v22Allow(req,['admin']);return json(res,v28State())}
if(p==='/api/admin/v28/categories'&&m==='POST'){const u=v22Allow(req,['admin']),b=await body(req),rows=v28Change(b);try{v22Audit(u,'category:'+b.action,clean(b.id||b.name,80))}catch(e){console.error('V28 audit write failed')}return json(res,rows)}
`;
server=patch(server,'const p=url.pathname,m=req.method;','const p=url.pathname,m=req.method;\n'+routes);
// Remove V27's hard-coded parent append. Dynamic API returns parent, children, and sort order.
const parentAppend=",['chicken','الدجاج','🐔'],['offers'";
home=patch(home,parentAppend,",['offers'");
// Preserve current selection when possible, and fall back after section removal or hiding.
home=patch(home,"const old=$('origin').value;","if(category!=='all'&&category!=='offers'&&!cats.some(c=>c[0]===category))category='all';const old=$('origin').value;");
// Replace V27 renderer and its tabs with one renderer driven by the actual persisted category list.
const start=home.indexOf('function v27ChickenTabs(){'),end=home.indexOf('function controls(id){',start);
if(start<0||end<start||!home.slice(start,end).includes('function renderCategories(){'))throw Error('V28 storefront categories marker');
const renderer=String.raw`function v28Parent(id){return cats.find(c=>c[0]===id)?.[3]||''}
function v28Match(p,id){const c=cats.find(x=>x[0]===id);return c?.[4]?v28Parent(p.cat)===id:p.cat===id}
function renderCategories(){const nav=cats.filter(c=>!c[3]);$('nav').innerHTML=nav.map(([id,name,emoji])=>'<button type="button" data-category="'+esc(id)+'" class="'+((category===id||v28Parent(category)===id)&&!onlyFav&&!query?'active':'')+'">'+(id==='all'?icon('grid'):'<span class="nav-photo">'+photoIcon(CATEGORY_PHOTOS[id],emoji)+'</span>')+esc(id==='all'?'جميع الأقسام':name)+'</button>').join('');
 const quick=nav.filter(c=>!['all','offers'].includes(c[0]));$('categories').innerHTML=quick.map(([id,name,emoji])=>'<button type="button" class="category '+((category===id||v28Parent(category)===id)&&!onlyFav&&!query?'active':'')+'" data-category="'+esc(id)+'"><span aria-hidden="true">'+photoIcon(CATEGORY_PHOTOS[id],emoji)+'</span>'+esc(name)+'</button>').join('');
 const tabs=$('v27-chicken-tabs'),root=cats.find(x=>x[0]===(v28Parent(category)||category)&&x[4]);tabs.hidden=!root||onlyFav||!!query;tabs.replaceChildren();if(!tabs.hidden){for(const [id,name,emoji] of [root,...cats.filter(c=>c[3]===root[0])]){let b=document.createElement('button');b.type='button';b.dataset.category=id;b.setAttribute('aria-pressed',String(category===id));b.textContent=emoji+' '+(id===root[0]?'جميع '+name:name);tabs.append(b)}}}
`;
home=home.slice(0,start)+renderer+home.slice(end);
home=patch(home,"category==='offers'?offer(p):category==='chicken'?['chicken_frozen','chicken_chilled'].includes(p.cat):p.cat===category","category==='offers'?offer(p):v28Match(p,category)");
// API remains authoritative for order and sales data; hiding only changes discovery/navigation.
// Refresh editor category choices before its product data is rendered, plus immediately on category changes.
admin=patch(admin,"[products,orders]=await Promise.all([api('products'),api('admin/orders')]);","[products,orders]=await Promise.all([api('products'),api('admin/orders')]);await window.v28RefreshSelect();");
admin=patch(admin,"['appearance','▧','مظهر المتجر'],['tools'","['appearance','▧','مظهر المتجر'],['categories','▦','إدارة الأقسام'],['tools'");
admin=patch(admin,"if(appearance)appearance.hidden=key!=='appearance';if(key==='appearance')", "if(appearance)appearance.hidden=key!=='appearance';const catPanel=document.getElementById('v28categoryPanel');if(catPanel)catPanel.hidden=key!=='categories';if(key==='categories'){document.body.dataset.v23View='operations';root.hidden=true;window.v28Open(shell)}else if(key==='appearance')");
const ui=String.raw`(()=>{'use strict';if(location.pathname!=='/admin')return;
 const e=(tag,t='',cls='')=>{let n=document.createElement(tag);n.textContent=t;if(cls)n.className=cls;return n};
 const api28=async data=>{const r=await fetch('/api/admin/v28/categories',{cache:'no-store',credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const j=await r.json();if(!r.ok)throw Error(j.error||'تعذر حفظ الأقسام');return j};
 let panel,list,status,addName,addIcon,addParent,addBtn,rows=[],busy=false;
 function selectRows(data){const select=document.getElementById('cat');if(!select)return;const old=select.value;select.replaceChildren();for(const r of data){if(r.virtual)continue;const parent=data.find(x=>x.id===r.parent);select.add(new Option((parent?parent.name+' / ':'')+r.name+(!r.visible||(parent&&!parent.visible)?' (مخفي من القائمة)':''),r.id))}if([...select.options].some(o=>o.value===old))select.value=old;}
 window.v28RefreshSelect=async()=>{try{rows=await api28();selectRows(rows)}catch(err){console.warn('V28 category refresh:',err.message)}};
 const btn=(label,fn)=>{const b=e('button',label,'v23button');b.type='button';b.onclick=fn;return b};const label=(t,node)=>{const l=e('label',t);l.append(node);return l};
 function state(v){busy=v;for(const n of panel.querySelectorAll('button,input,select')){if(v){n.dataset.v28WasDisabled=String(n.disabled);n.disabled=true}else{n.disabled=n.dataset.v28WasDisabled==='true';delete n.dataset.v28WasDisabled}}}
 async function change(data,msg){if(busy)return;state(true);try{rows=await api28(data);selectRows(rows);if(data.action==='add')addName.value='';status.textContent=msg;state(false);render();}catch(err){status.textContent=err.message;state(false)}}
 function render(){list.replaceChildren();addParent.replaceChildren(new Option('قسم رئيسي',''));for(const r of rows.filter(x=>x.virtual&&!x.parent))addParent.add(new Option('داخل '+r.name,r.id));for(const r of rows){const card=e('article','','v28row');if(r.parent)card.classList.add('v28child');const parent=rows.find(x=>x.id===r.parent);const title=e('strong',r.emoji+' '+r.name);const meta=e('small',(r.virtual?'قسم رئيسي تجميعي':r.products+' منتج')+' • '+(!r.visible||(parent&&!parent.visible)?'مخفي من القائمة':'ظاهر في القائمة'));const form=e('div','','v28fields'),name=e('input'),ico=e('input');name.value=r.name;name.maxLength=80;ico.value=r.emoji;ico.maxLength=10;form.append(label('اسم القسم',name),label('الرمز',ico));const actions=e('div','','v23bar');const siblings=rows.filter(x=>x.parent===r.parent),i=siblings.findIndex(x=>x.id===r.id);let up=btn('↑ رفع',()=>change({action:'move',id:r.id,direction:-1},'تم تغيير الترتيب')),down=btn('↓ خفض',()=>change({action:'move',id:r.id,direction:1},'تم تغيير الترتيب'));up.disabled=i===0;down.disabled=i===siblings.length-1;let del=btn('حذف',()=>{if(confirm('حذف القسم '+r.name+'؟'))change({action:'delete',id:r.id},'تم حذف القسم الفارغ')});del.disabled=!!r.products||rows.some(x=>x.parent===r.id);actions.append(btn('حفظ الاسم والرمز',()=>change({action:'edit',id:r.id,name:name.value,emoji:ico.value},'تم حفظ القسم')),up,down,btn(r.visible?'إخفاء من القائمة':'إظهار في القائمة',()=>change({action:'visibility',id:r.id,visible:!r.visible},'تم تحديث الظهور')),del);card.append(title,meta,form,actions);if(del.disabled)card.append(e('small','الحذف غير متاح قبل نقل المنتجات أو إزالة الأقسام الفرعية.'));list.append(card)}if(!rows.length)list.append(e('p','لا توجد أقسام بعد.'))}
 function build(shell){panel=e('section');panel.id='v28categoryPanel';panel.hidden=true;panel.append(e('h2','إدارة الأقسام'),e('p','أضف الأقسام ورتبها كما تريد. الإخفاء يزيل القسم من القائمة فقط؛ تبقى منتجاته متاحة في جميع المنتجات والبحث. الحذف لا يمس المنتجات أو الطلبات.'));const form=e('div','','v28fields');addName=e('input');addName.placeholder='مثلاً: الألبان';addName.maxLength=80;addIcon=e('input');addIcon.value='📦';addIcon.maxLength=10;addParent=e('select');addBtn=btn('＋ إضافة قسم',()=>change({action:'add',name:addName.value,emoji:addIcon.value,parent:addParent.value},'تم إضافة القسم ونشره'));form.append(label('اسم القسم الجديد',addName),label('رمز القسم',addIcon),label('مكان القسم',addParent),addBtn);status=e('p');status.setAttribute('role','status');list=e('div');panel.append(form,status,list);shell.append(panel)}
 window.v28Open=async shell=>{if(!panel)build(shell);panel.hidden=false;if(busy)return;state(true);try{rows=await api28();selectRows(rows);status.textContent=rows.length+' قسم';state(false);render()}catch(err){status.textContent=err.message;state(false)}};
 const css=e('style','#v28categoryPanel[hidden]{display:none!important}#v28categoryPanel{padding:12px;margin:12px 0;border-top:1px solid #dbe7db}#v28categoryPanel .v28fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0;align-items:end}#v28categoryPanel label{display:grid;gap:5px;font-weight:bold;font-size:13px}#v28categoryPanel input,#v28categoryPanel select{box-sizing:border-box;width:100%;min-width:0;background:white;border:1px solid #cbdccc;border-radius:10px;padding:10px;font:inherit;color:#173c28}#v28categoryPanel .v28row{display:grid!important;gap:7px;background:#f5f9f4;border:1px solid #dbe7db;border-radius:13px;padding:12px!important;margin:9px 0}#v28categoryPanel .v28child{margin-inline-start:16px;border-inline-start:4px solid #79a776}#v28categoryPanel small{color:#496b53}#v28categoryPanel button:disabled{opacity:.45;cursor:not-allowed}@media(max-width:500px){#v28categoryPanel .v23button{font-size:12px;padding:8px}#v28categoryPanel .v28fields{grid-template-columns:1fr 75px}#v28categoryPanel .v28fields label:has(select){grid-column:1/-1}}');document.head.append(css);
})();`;
new vm.Script(ui);
// Install before old admin script so initial refresh can use the dynamic select helper.
admin=patch(admin,'<script src="/common.js"></script>','<script src="/common.js"></script><script id="v28-categories-admin">'+ui+'</script>');
for(const [h,mark] of [[home,'function v28Parent(id)'],[admin,'function choose(key)'],[admin,'async function refresh(){']]){let scripts=[...h.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m=>m[1].includes(mark));if(!scripts.length)throw Error('V28 script validation marker: '+mark);for(const m of scripts)new vm.Script(m[1]);}
const tmp='.v28-check-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,server,{flag:'wx'});const r=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
if(!process.argv.includes('--check')){fs.writeFileSync('server.mjs',server);fs.writeFileSync('public/index.html',home);fs.writeFileSync('public/admin.html',admin)}
console.log('V28 persistent category management syntax and integration validated');
