import fs from 'node:fs';
import vm from 'node:vm';
const file='public/index.html';
let home=fs.readFileSync(file,'utf8');
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V26 marker mismatch: '+a.slice(0,100));return s.replace(a,()=>b)};
if(home.includes('id="v26-gallery-style"'))throw Error('V26 already compiled');
const re=/<script id="v24-banner-client">([\s\S]*?)<\/script>/g;
const matches=[...home.matchAll(re)];if(matches.length!==1)throw Error('V26 requires V25 banner client');
let js=matches[0][1];
const start=js.indexOf('const controls=document.createElement('),end=js.indexOf('function schedule()');
if(start<0||end<=start||!js.slice(start,end).includes('controls.append(prev,count,next,pause)'))throw Error('V26 V25 navigation marker missing');
const controls=String.raw`const controls=document.createElement('div');controls.className='v25-controls';controls.hidden=true;controls.setAttribute('role','group');controls.setAttribute('aria-label','التنقل بين خلفيات المتجر');const make=(label,txt,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=txt;b.setAttribute('aria-label',label);b.onclick=fn;return b};
const count=document.createElement('span');count.className='v25-count';count.setAttribute('aria-live','polite');
const dots=document.createElement('div');dots.className='v26-dots';dots.setAttribute('role','group');dots.setAttribute('aria-label','اختيار الخلفية');let dotKey='';
function arrow(label,dir,fn){const b=make(label,'',fn);b.className='v26-arrow';const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',dir==='left'?'M15 3 6 12l9 9':'M9 3l9 9-9 9');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2.5');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);b.append(svg);return b}
const prev=arrow('الخلفية السابقة','left',()=>step(-1)),next=arrow('الخلفية التالية','right',()=>step(1)),pause=make('إيقاف التبديل التلقائي','Ⅱ',()=>{paused=!paused;update();schedule()});pause.className='v26-pause';controls.append(prev,dots,next,pause,count);hero.append(controls);
function selectDot(i){if(i<0||i>=data.items.length)return;idx=i;display()}
function update(){controls.hidden=data.items.length<2;count.textContent='الخلفية '+(idx+1)+' من '+data.items.length;const k=data.items.map(r=>r.id).join(',');if(k!==dotKey){dotKey=k;dots.replaceChildren();data.items.forEach((r,i)=>{const b=make('عرض الخلفية '+(i+1),'',()=>selectDot(i));b.className='v26-dot';b.append(document.createElement('span'));dots.append(b)})}Array.from(dots.children).forEach((b,i)=>b.setAttribute('aria-current',String(i===idx)));pause.hidden=data.mode!=='auto'||reduced.matches;pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'تشغيل التبديل التلقائي':'إيقاف التبديل التلقائي')}
let swipe=null;hero.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.target.closest('button,a,input,select,textarea')||data.items.length<2)return;swipe={id:e.pointerId,x:e.clientX,y:e.clientY}},{passive:true});hero.addEventListener('pointercancel',()=>{swipe=null},{passive:true});hero.addEventListener('pointerup',e=>{if(!swipe||swipe.id!==e.pointerId)return;const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5)step(dx<0?1:-1)},{passive:true});controls.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}});
`;
js=js.slice(0,start)+controls+js.slice(end);new vm.Script(js);
home=patch(home,matches[0][0],'<script id="v24-banner-client">'+js+'</script>');
const css=String.raw`<style id="v26-gallery-style">
#home .hero{touch-action:pan-y}
#home .hero .v25-controls{position:absolute;bottom:9px;left:50%;right:auto;transform:translateX(-50%)!important;width:min(360px,calc(100% - 28px));box-sizing:border-box;z-index:8;display:flex;justify-content:space-between;align-items:center;gap:5px;border:0;background:none;padding:0;border-radius:0;direction:ltr;color:#fff;filter:drop-shadow(0 1px 3px #0009)}
#home .hero .v25-controls button{background:transparent!important;color:white!important;box-shadow:none!important;border:0!important;padding:0;min-width:0;min-height:0;display:grid;place-items:center;cursor:pointer;transform:none!important}
#home .hero .v25-controls .v26-arrow{width:44px;height:44px;flex:0 0 44px}#home .hero .v26-arrow svg{width:30px;height:30px;display:block}
#home .hero .v26-dots{display:flex;align-items:center;justify-content:center;gap:0;min-width:0;flex:1}
#home .hero .v25-controls .v26-dot{width:25px;height:44px;flex:0 1 25px;border-radius:99px!important}#home .hero .v26-dot span{display:block;width:9px;height:9px;max-width:100%;background:#fff9;border-radius:99px}#home .hero .v25-controls .v26-dot[aria-current=true]{width:42px;flex:0 1 42px}#home .hero .v26-dot[aria-current=true] span{width:32px;height:9px;background:#fff}
#home .hero .v25-controls .v26-pause{position:absolute;right:0;bottom:45px;width:36px;height:36px;border-radius:99px!important;background:#123b2888!important;font-size:16px}
#home .hero .v25-controls .v25-count{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
#home .hero .v25-controls button:focus-visible{outline:2px solid #fff;outline-offset:2px}#home .hero .v25-controls[hidden],#home .hero .v25-controls button[hidden]{display:none!important}
@media(max-width:360px){#home .hero .v25-controls{width:calc(100% - 12px);bottom:4px}#home .hero .v25-controls .v26-arrow{flex-basis:40px;width:40px}#home .hero .v26-arrow svg{width:25px;height:25px}#home .hero .v25-controls .v26-dot{width:21px;flex-basis:21px}#home .hero .v25-controls .v26-dot[aria-current=true]{width:34px;flex-basis:34px}#home .hero .v26-dot[aria-current=true] span{width:26px}}
</style>`;
home=patch(home,'</body>',css+'</body>');
if(!process.argv.includes('--check'))fs.writeFileSync(file,home);
console.log('V26 navigation: syntax and V25 integration markers validated.');
