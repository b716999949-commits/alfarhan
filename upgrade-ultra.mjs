import fs from 'node:fs';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('ULTRA incompatible marker: '+a.slice(0,100));return s.replace(a,()=>b)};
let s=fs.readFileSync('server.mjs','utf8');
s="const {WebSocketServer,WebSocket}=await import('ws').catch(()=>({}));\n"+s;
const helpers=String.raw`
const ultraRows=()=>all('SELECT id,name,nameEn,cat,price,unit FROM products WHERE sample=0 AND qty>0 AND price IS NOT NULL ORDER BY id LIMIT 5000');
async function ultraCall(res,path,data){
 let r,x;try{r=await fetch('http://127.0.0.1:8100/'+path,{method:data===undefined?'GET':'POST',headers:{'Content-Type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)}),signal:AbortSignal.timeout(path==='assistant'?24000:12000)});x=await r.json()}catch{fail(503,'الخدمة الذكية غير متاحة مؤقتًا؛ التسوق الأساسي يعمل')}
 if(!r.ok)fail(r.status===422?400:r.status,typeof x.detail==='string'?x.detail:'تحقق من البيانات المدخلة');return json(res,x);
}
`;
s=patch(s,'const server=http.createServer',helpers+'\nconst server=http.createServer');
const routes=String.raw`
if(p==='/api/ultra/health'&&m==='GET')return await ultraCall(res,'health');
if(p==='/api/ultra/recommend'&&m==='POST'){rate(req);const b=await body(req),budget=Math.round(Number(b.budget)*100);if(!Number.isSafeInteger(budget)||budget<0||budget>1000000)fail(400,'ميزانية غير صحيحة');return await ultraCall(res,'recommend',{budget,category:clean(b.category,30)||'all',query:clean(b.query,100),rows:ultraRows()});}
if(p==='/api/ultra/assistant'&&m==='POST'){auth(req);rate(req);const b=await body(req);return await ultraCall(res,'assistant',{question:requireField(b.question,400),rows:ultraRows()});}
if(p==='/api/admin/ultra-image'&&m==='POST'){auth(req,true);rate(req);const b=await body(req);if(typeof b.image!=='string'||b.image.length>2050000)fail(400,'صورة غير صالحة أو كبيرة');return await ultraCall(res,'optimize',{image:b.image});}
if(p==='/api/admin/ultra-metrics'&&m==='POST'){auth(req,true);rate(req);const a=q('SELECT COUNT(*) products,COALESCE(SUM(CASE WHEN sample=0 AND qty>0 AND price IS NOT NULL THEN 1 ELSE 0 END),0) available FROM products'),b=q("SELECT COALESCE(SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END),0) completed,COALESCE(SUM(CASE WHEN status='completed' THEN total ELSE 0 END),0) revenue_halalas,COALESCE(SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END),0) pending FROM orders");return await ultraCall(res,'metrics',{...a,...b});}
`;
s=patch(s,"if(p.startsWith('/api/admin/')){",routes+"\nif(p.startsWith('/api/admin/')){");
s=patch(s,"const staticFiles={'/':'index.html'", "const staticFiles={'/ultra.js':'ultra.js','/':'index.html'");
const socket=String.raw`
// Only change notifications travel over WebSocket, never customer addresses or coordinates.
if(WebSocketServer){
const ultraWss=new WebSocketServer({noServer:true,maxPayload:1024,perMessageDeflate:false});
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const catalogRev=()=>digest(all('SELECT id,name,cat,price,qty,sample,unit,origin,length(image) AS imageSize FROM products ORDER BY id'));
const userRev=id=>digest(all('SELECT o.id,o.status,t.updated FROM orders o LEFT JOIN order_tracking_v16 t ON t.order_id=o.id WHERE o.user_id=? ORDER BY o.id',id));
let lastCatalog=catalogRev();
function sendUltra(ws,kind){if(ws.readyState===WebSocket.OPEN&&ws.bufferedAmount<16384)ws.send(JSON.stringify({kind}));}
server.on('upgrade',(req,socket,head)=>{try{const origin=new URL(req.headers.origin||'invalid');if(new URL(req.url,'http://local').pathname!=='/ultra-events'||origin.host!==req.headers.host||!['http:','https:'].includes(origin.protocol)||ultraWss.clients.size>=100){socket.destroy();return}const u=getUser(req);ultraWss.handleUpgrade(req,socket,head,ws=>{ws.ultraRequest=req;ws.ultraUser=u?.id||null;ws.ultraRev=u?userRev(u.id):null;ws.ultraAlive=true;ws.on('pong',()=>ws.ultraAlive=true);ws.on('message',()=>ws.close(1008,'read only'));ws.on('error',()=>{});sendUltra(ws,'connected');});}catch{socket.destroy()}});
const ultraTimer=setInterval(()=>{try{const v=catalogRev(),changed=v!==lastCatalog;lastCatalog=v;for(const ws of ultraWss.clients){if(!ws.ultraAlive){ws.terminate();continue}ws.ultraAlive=false;ws.ping();if(changed)sendUltra(ws,'catalog');if(ws.ultraUser){const u=getUser(ws.ultraRequest);if(u?.id!==ws.ultraUser){ws.close(1008,'session expired');continue}const rev=userRev(u.id);if(rev!==ws.ultraRev){ws.ultraRev=rev;sendUltra(ws,'orders')}}}}catch(e){console.error('Ultra event refresh failed')}},10000);ultraTimer.unref();
server.on('close',()=>{clearInterval(ultraTimer);for(const ws of ultraWss.clients)ws.terminate();ultraWss.close()});
}else{console.warn('WebSocket unavailable: using existing polling');}
`;
s=patch(s,'server.listen(',socket+'\nserver.listen(');fs.writeFileSync('server.mjs',s);
let home=fs.readFileSync('public/index.html','utf8');
const bridge=String.raw`<script>window.alfarhanUltra={refresh:()=>sync(),search:(value)=>{document.getElementById('search').value=value;document.getElementById('search').dispatchEvent(new Event('input'));document.getElementById('searchGo').click()},detail:id=>showDetail(id),active:()=>{const p=product(document.getElementById('detailBody').dataset.ultraId);return p?{id:p.id,name:p.name,nameEn:p.nameEn||''}:null},add:ids=>{let added=0;for(const id of new Set(ids)){const p=product(id),n=quantity(id);if(canBuy(p)&&n<Math.min(99,p.qty)){cart[id]=n+1;added++}}save('cart',cart);renderCart();renderProducts();if(added)openCart();return added}};</script>`;
home=patch(home,'fruit360.mount(p);imgFallback()',"fruit360.mount(p);imgFallback();document.getElementById('detailBody').dataset.ultraId=p.id;document.dispatchEvent(new CustomEvent('ultra-product',{detail:{name:p.name,nameEn:p.nameEn||'',id:p.id}}))");
home=patch(home,"api('assistant-v16',{question})","api('ultra/assistant',{question})");
home=patch(home,'<title>متاجر آل فرحان | Smart Commerce V16.02</title>','<title>متاجر آل فرحان | Ultra Stack V17</title>');
home=patch(home,'</body>',bridge+'<script type="module" src="/ultra.js"></script></body>');fs.writeFileSync('public/index.html',home);
for(const file of ['admin.html','account.html']){let h=fs.readFileSync('public/'+file,'utf8');h=patch(h,'</html>','<script type="module" src="/ultra.js"></script></html>');fs.writeFileSync('public/'+file,h)}
let sw=fs.readFileSync('public/sw.js','utf8');sw=patch(sw,'alfarhan-v16-06-static','alfarhan-v17-ultra-static');sw=patch(sw,"'/motion.css','/app.css'","'/motion.css','/app.css','/ultra.js'");fs.writeFileSync('public/sw.js',sw);console.log('V17 additive stack upgrade applied');
