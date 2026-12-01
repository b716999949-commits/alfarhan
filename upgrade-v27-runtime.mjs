import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V27 marker mismatch: '+a.slice(0,130));return s.replace(a,()=>b)};
let server=fs.readFileSync('server.mjs','utf8'),home=fs.readFileSync('public/index.html','utf8'),admin=fs.readFileSync('public/admin.html','utf8');
if(!server.includes('V25_BANNER_GALLERY')||!home.includes('v26-dots')||server.includes('V27_CHICKEN_CATEGORIES'))throw Error('V27 requires compiled V26 once');
// Two real product categories. Parent is storefront-only, never a writable SKU category.
const migration=String.raw`
// V27_CHICKEN_CATEGORIES — no sample stock, prices or products inserted.
for(const c of [['chicken_frozen','دجاج مجمد','❄️'],['chicken_chilled','دجاج مبرد','🍗']])if(!categories.some(x=>x[0]===c[0]))categories.push(c);
`;
server=patch(server,'const server=http.createServer',migration+'\nconst server=http.createServer');
const parent="['chicken','الدجاج','🐔']",kids="['chicken_frozen','دجاج مجمد','❄️'],['chicken_chilled','دجاج مبرد','🍗']";
home=patch(home,'const DEFAULT=[','const DEFAULT=['+parent+','+kids+',');
// Always display parent after the real API categories, even when there is no stock.
home=patch(home,"...cs.filter(c=>Array.isArray(c)&&c.length>=3),['offers'", "...cs.filter(c=>Array.isArray(c)&&c.length>=3),"+parent+",['offers'");
home=patch(home,"'nuts','eggs','offers'].includes(id)","'nuts','eggs','chicken','offers'].includes(id)");
home=patch(home,"const nav=show.filter(c=>c[0]!=='offers');","const nav=show.filter(c=>!['offers','chicken_frozen','chicken_chilled'].includes(c[0]));");
home=patch(home,"category===id&&!onlyFav&&!query?'active':''","(category===id||(id==='chicken'&&['chicken_frozen','chicken_chilled'].includes(category)))&&!onlyFav&&!query?'active':''");
home=patch(home,'const QUICK=[',"const QUICK=[['الدجاج','','@chicken','🐔'],['دجاج مجمد','','@chicken_frozen','❄️'],['دجاج مبرد','','@chicken_chilled','🍗'],");
home=patch(home,"category==='offers'?offer(p):p.cat===category", "category==='offers'?offer(p):category==='chicken'?['chicken_frozen','chicken_chilled'].includes(p.cat):p.cat===category");
const tabs=String.raw`function v27ChickenTabs(){const tabs=document.getElementById('v27-chicken-tabs');if(!tabs)return;tabs.hidden=onlyFav||!!query||!['chicken','chicken_frozen','chicken_chilled'].includes(category);for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(category===b.dataset.category));}
`;
home=patch(home,'function renderCategories(){',tabs+'function renderCategories(){v27ChickenTabs();');
const tabsHtml=String.raw`<div id="v27-chicken-tabs" role="group" aria-label="أنواع الدجاج" hidden><button type="button" data-category="chicken" aria-pressed="true">🐔 جميع الدجاج</button><button type="button" data-category="chicken_frozen" aria-pressed="false">❄️ دجاج مجمد</button><button type="button" data-category="chicken_chilled" aria-pressed="false">🍗 دجاج مبرد</button></div>`;
home=patch(home,'<div class="filters" id="filtersPanel" hidden>',tabsHtml+'<div class="filters" id="filtersPanel" hidden>');
const css=String.raw`<style id="v27-chicken-style">#v27-chicken-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;padding:10px;background:#f1f7ed;border:1px solid #dbe8d5;border-radius:14px}#v27-chicken-tabs[hidden]{display:none!important}#v27-chicken-tabs button{flex:1 1 100px;min-height:44px;padding:8px 10px;border:1px solid #dbe8d5;background:#fff;color:#164c2d;border-radius:12px;font:inherit;font-weight:700}#v27-chicken-tabs button[aria-pressed=true]{background:#07532c;color:white;border-color:#07532c}#v27-chicken-tabs button:focus-visible{outline:2px solid #bc8c20;outline-offset:2px}@media(max-width:400px){#v27-chicken-tabs{gap:5px;padding:6px}#v27-chicken-tabs button{font-size:12px;flex-basis:75px;padding:7px 4px}}</style>`;
home=patch(home,'</body>',css+'</body>');
admin=patch(admin,'<select id="cat">','<select id="cat"><optgroup label="الدجاج"><option value="chicken_frozen">دجاج مجمد</option><option value="chicken_chilled">دجاج مبرد</option></optgroup>');
// Validate actual compiled inline scripts touched by this update and Node server syntax.
const scripts=[...home.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(m=>m[1].includes('function v27ChickenTabs()'));
if(scripts.length!==1)throw Error('V27 storefront script not found');new vm.Script(scripts[0][1]);
const tmp='.v27-check-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,server,{flag:'wx'});const r=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
if(!process.argv.includes('--check')){fs.writeFileSync('server.mjs',server);fs.writeFileSync('public/index.html',home);fs.writeFileSync('public/admin.html',admin)}
console.log('V27 chicken parent and two product categories validated');
