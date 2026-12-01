import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V24 marker mismatch: '+a.slice(0,100));return s.replace(a,()=>b)};
const removeOne=(s,re)=>{const matches=[...s.matchAll(re)];if(matches.length!==1)throw Error('V24 unexpected banner marker: '+re.source.slice(0,100));return s.replace(re,'')};
let s=fs.readFileSync('server.mjs','utf8'),home=fs.readFileSync('public/index.html','utf8'),admin=fs.readFileSync('public/admin.html','utf8');
if(!s.includes('V23_UNIFIED_ADMIN')||!s.includes('V22_ADMIN_PORTAL')||s.includes('V24_STATIC_BANNER'))throw Error('V24 requires compiled V23 exactly once');
const helpers=String.raw`
// V24_STATIC_BANNER: persistent store-wide banner settings, independent of orders.
const v24Positions={center:'center center',left:'left center',right:'right center',top:'center top',bottom:'center bottom'};
function v24Banner(){const row=q("SELECT v FROM config WHERE k='v24_banner'");if(row)try{const x=JSON.parse(row.v);if(x&&typeof x.jpeg==='string'&&Object.hasOwn(v24Positions,x.position)&&typeof x.rev==='string')return x}catch{}return {jpeg:'',position:'center',rev:'default'}}
function v24Meta(b){return {custom:!!b.jpeg,position:b.position,revision:b.rev}}
function v24Jpeg(value){
 if(typeof value!=='string'||value.length>1800000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))fail(400,'صورة JPEG غير صالحة أو كبيرة جدًا');
 const raw=value.slice('data:image/jpeg;base64,'.length),b=Buffer.from(raw,'base64');
 if(b.toString('base64')!==raw||b.length<20||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217)fail(400,'ملف JPEG غير صالح');
 // Read dimensions from JPEG start-of-frame; image is re-encoded in the browser.
 let i=2,w=0,h=0;while(i<b.length-4){if(b[i++]!==255)break;while(b[i]===255)i++;const mark=b[i++];if(mark===218||mark===217)break;if(mark===1||(mark>=208&&mark<=215))continue;const n=b.readUInt16BE(i);if(n<2||i+n>b.length)break;if([192,193,194].includes(mark)&&n>=8){h=b.readUInt16BE(i+3);w=b.readUInt16BE(i+5);break}i+=n}
 if(w<1||h<1||w>1800||h>1200)fail(400,'أبعاد الصورة غير مدعومة');return raw;
}
`;
const routes=String.raw`
if(p==='/api/v24/banner'&&m==='GET')return json(res,v24Meta(v24Banner()));
if(p==='/api/v24/banner-image'&&m==='GET'){const b=v24Banner();if(!b.jpeg)fail(404,'لا توجد خلفية مخصصة');const image=Buffer.from(b.jpeg,'base64');res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':image.length,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});return res.end(image)}
if(p==='/api/admin/v24/banner'&&m==='GET'){v22Allow(req,['admin']);return json(res,v24Meta(v24Banner()))}
if(p==='/api/admin/v24/banner'&&m==='POST'){
 const u=v22Allow(req,['admin']),body24=await body(req);if(!body24||typeof body24!=='object'||!['save','reset'].includes(body24.action))fail(400,'عملية غير صحيحة');
 let b=v24Banner();if(body24.action==='reset')b={jpeg:'',position:'center',rev:randomUUID()};else{if(!Object.hasOwn(v24Positions,body24.position))fail(400,'اختر موضع الصورة');if(body24.image!==undefined)b.jpeg=v24Jpeg(body24.image);if(!b.jpeg)fail(400,'اختر صورة أولاً');b.position=body24.position;b.rev=randomUUID()}
 run("INSERT INTO config(k,v) VALUES('v24_banner',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",JSON.stringify(b));
 try{v22Audit(u,body24.action==='reset'?'banner:reset':'banner:update')}catch(e){console.error('V24 audit write failed')}
 return json(res,v24Meta(b));
}
`;
s=patch(s,'const server=http.createServer',helpers+'\nconst server=http.createServer');
s=patch(s,'const p=url.pathname,m=req.method;','const p=url.pathname,m=req.method;\n'+routes);
const css=String.raw`<style id="v24-static-banner">
#home .hero,#home .hero *,#home .hero::before,#home .hero::after{animation:none!important;transition:none!important}
#home .hero .hero-photo{transform:none!important;will-change:auto!important}
#home .hero .v16-scene,#home .hero .v16-drop,#home .hero .v16-pause,#home .hero .hero-arrow,#home .hero .hero-dots{display:none!important}
#home .hero .hero-photo.v24-custom{background-image:var(--v24-image)!important;background-size:cover!important;background-position:var(--v24-position)!important}
</style>`;
const front=String.raw`(()=>{'use strict';const photo=document.querySelector('#home .hero .hero-photo');if(!photo)return;const positions={center:'center center',left:'left center',right:'right center',top:'center top',bottom:'center bottom'};let busy=false,current='';async function refresh(){if(busy||document.hidden)return;busy=true;try{let r=await fetch('/api/v24/banner',{cache:'no-store'});if(!r.ok)return;let b=await r.json();if(!b.custom){photo.classList.remove('v24-custom');photo.style.removeProperty('--v24-image');photo.style.removeProperty('--v24-position');current='';return}if(!Object.hasOwn(positions,b.position)||!/^[a-f0-9-]{36}$/.test(b.revision))return;const sig=b.revision+':'+b.position;if(sig===current)return;const url='/api/v24/banner-image?v='+encodeURIComponent(b.revision),img=new Image();img.src=url;await img.decode();photo.style.setProperty('--v24-image','url("'+url+'")');photo.style.setProperty('--v24-position',positions[b.position]);photo.classList.add('v24-custom');current=sig}catch{}finally{busy=false}}refresh();window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh);setInterval(refresh,60000)})();`;
home=removeOne(home,/<div class="v16-scene" aria-hidden="true">[\s\S]*?<\/div><\/div><button class="v16-pause" id="v16Motion"[^>]*>[\s\S]*?<\/button>/g);
home=removeOne(home,/<script id="v16-motion-engine">[\s\S]*?<\/script>/g);
// Keep the initial hero text and CTA, but hide manual slide controls; no banner motion engine remains.
home=patch(home,'</body>',css+'<script id="v24-banner-client">'+front+'</script></body>');
const adminUi=String.raw`(()=>{'use strict';if(location.pathname!=='/admin')return;
const positions={center:'center center',left:'left center',right:'right center',top:'center top',bottom:'center bottom'};
const e=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
const api=async(data)=>{const r=await fetch('/api/admin/v24/banner',{cache:'no-store',credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const b=await r.json();if(!r.ok)throw Error(b.error||'تعذر حفظ الخلفية');return b};
const css=e('style', '#v24appearance{border-top:1px solid #dbe7db;margin-top:14px;padding:14px 0;display:grid;gap:12px}#v24appearance h2,#v24appearance p{margin:0}#v24appearance label{display:grid;gap:6px;font-weight:bold;color:#164c2e}#v24appearance input,#v24appearance select{max-width:100%;width:100%;box-sizing:border-box;font:inherit;border:1px solid #c9d9cd;padding:10px;border-radius:10px;background:#fff;color:#143c28}#v24preview{position:relative;min-height:160px;aspect-ratio:16/8;max-height:280px;border:1px solid #cbd9cc;border-radius:14px;overflow:hidden;background:#103e29;display:flex;align-items:center;padding:18px;color:#fff}#v24preview img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}#v24preview:after{content:"";position:absolute;inset:0;background:linear-gradient(270deg,#073b24d9,transparent)}#v24preview strong{z-index:1;font-size:clamp(20px,4vw,30px)}#v24status{white-space:pre-wrap;color:#164c2e;font-weight:bold}#v24appearance button:disabled{opacity:.55}#v24appearance[hidden]{display:none!important}');document.head.append(css);
let panel,preview,position,file,save,reset,status,label,meta,pending,busy=false,seq=0;
function setStatus(t){status.textContent=t}
function disabled(v){busy=v;for(const x of [file,position,save,reset])x.disabled=v}
function show(){preview.style.objectPosition=positions[position.value]||positions.center;if(pending){preview.src=pending;preview.hidden=false;label.textContent='معاينة الصورة الجديدة (غير محفوظة)'}else if(meta?.custom){preview.src='/api/v24/banner-image?v='+encodeURIComponent(meta.revision);preview.hidden=false;label.textContent='الخلفية المخصصة الحالية'}else{preview.removeAttribute('src');preview.hidden=true;label.textContent='الخلفية الأصلية للمتجر • تظهر في واجهة المتجر'}}
async function readImage(f){if(!f||!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>15*1024*1024)throw Error('اختر صورة JPG أو PNG أو WebP حتى 15 ميجابايت');const url=URL.createObjectURL(f);try{const img=new Image();img.src=url;await img.decode();const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w*h>60000000)throw Error('أبعاد الصورة كبيرة جدًا');const scale=Math.min(1,1800/w,1200/h),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));const ctx=c.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);let out=c.toDataURL('image/jpeg',.86);for(let q=.76;out.length>1750000&&q>=.36;q-=.1)out=c.toDataURL('image/jpeg',q);if(!out.startsWith('data:image/jpeg;base64,')||out.length>1750000)throw Error('تعذر ضغط الصورة');return out}finally{URL.revokeObjectURL(url)}}
function build(shell){panel=e('section');panel.id='v24appearance';panel.hidden=true;panel.append(e('h2','مظهر المتجر'),e('p','البنر ثابت دون فقاعات أو حركة. تغيير الصورة هنا يظهر لجميع العملاء بعد الحفظ.'));const frame=e('div');frame.id='v24preview';preview=e('img');preview.alt='معاينة الخلفية';preview.hidden=true;frame.append(preview,e('strong','خيرات الطبيعة'));label=e('p','');const lf=e('label','رفع صورة من الهاتف');file=e('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';lf.append(file);const lp=e('label','موضع عرض الصورة');position=e('select');for(const [k,t] of [['center','الوسط'],['left','اليسار'],['right','اليمين'],['top','الأعلى'],['bottom','الأسفل']])position.add(new Option(t,k));lp.append(position);position.onchange=show;status=e('p');status.id='v24status';status.setAttribute('role','status');save=e('button','حفظ ونشر الخلفية','v23button');reset=e('button','استعادة الخلفية الأصلية','v23button');save.type=reset.type='button';const bar=e('div','','v23bar');const link=e('a','فتح المتجر للمعاينة');link.href='/';link.target='_blank';link.rel='noopener';bar.append(save,reset,link);panel.append(frame,label,lf,lp,bar,status);shell.append(panel);file.onchange=async()=>{const f=file.files[0];if(!f)return;let n=++seq;pending=undefined;disabled(true);try{const img=await readImage(f);if(n===seq){pending=img;show();setStatus('تم تجهيز الصورة؛ اضغط حفظ لنشرها للجميع.')}}catch(err){show();setStatus(err.message)}finally{disabled(false);file.value=''}};save.onclick=async()=>{if(busy)return;disabled(true);try{meta=await api({action:'save',position:position.value,...(pending?{image:pending}:{})});pending=undefined;show();setStatus('تم حفظ الخلفية على الخادم ونشرها لجميع العملاء.')}catch(err){setStatus(err.message)}finally{disabled(false)}};reset.onclick=async()=>{if(busy||!confirm('هل تريد استعادة صورة البنر الأصلية؟'))return;disabled(true);try{meta=await api({action:'reset'});pending=undefined;position.value=meta.position;show();setStatus('تمت استعادة الخلفية الأصلية.')}catch(err){setStatus(err.message)}finally{disabled(false)}};}
window.farhanV24Open=async shell=>{if(!panel)build(shell);panel.hidden=false;if(busy)return;disabled(true);try{meta=await api();if(!pending)position.value=meta.position;show();setStatus('اختر صورة أو غيّر موضع الخلفية ثم احفظ.')}catch(err){setStatus(err.message)}finally{disabled(false)}};
})();`;
// Integrate into V23's existing navigation, preserving all other sections.
admin=patch(admin,"['tools','⚙','أدوات متقدمة']","['appearance','▧','مظهر المتجر'],['tools','⚙','أدوات متقدمة']");
admin=patch(admin,"if(old[key]){b=byData('data-easy',old[key]);", "const appearance=document.getElementById('v24appearance');if(appearance)appearance.hidden=key!=='appearance';if(key==='appearance'){document.body.dataset.v23View='operations';root.hidden=true;window.farhanV24Open(shell)}else if(old[key]){b=byData('data-easy',old[key]);");
admin=patch(admin,'</html>','<script id="v24-banner-admin">'+adminUi+'</script></html>');
new vm.Script(front);new vm.Script(adminUi);
// Validate modified inline V23 script as well as server syntax before writing any output.
const navScripts=[...admin.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].filter(x=>x[1].includes('function choose(key)')&&x[1].includes('farhanV24Open(shell)'));if(navScripts.length!==1)throw Error('V24 navigation integration missing');new vm.Script(navScripts[0][1]);
const tmp='.v24-syntax-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,s,{flag:'wx'});const r=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(r.status!==0)throw Error(r.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
if(!process.argv.includes('--check')){fs.writeFileSync('server.mjs',s);fs.writeFileSync('public/index.html',home);fs.writeFileSync('public/admin.html',admin)}
console.log('V24 static banner, admin navigation and syntax validated.');
