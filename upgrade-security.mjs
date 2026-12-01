import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const file='server.mjs'; let s=fs.readFileSync(file,'utf8');
function patch(a,b){if(s.split(a).length!==2)throw Error('V31 incompatible marker: '+a.slice(0,90));s=s.replace(a,()=>b)}
const guard=String.raw`
// V31 defense-in-depth. No schema or inventory replacement.
import {scrypt as v31Scrypt} from 'node:crypto';
db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_size_limit=16777216;');
const v31Buckets=new Map();
function v31Limit(key,max,window=60000){const now=Date.now();let v=v31Buckets.get(key);if(!v||v.until<=now){if(v31Buckets.size>=12000&&!v31Buckets.has(key))fail(429,'حاول لاحقًا');v={n:0,until:now+window};v31Buckets.set(key,v)}if(++v.n>max)fail(429,'طلبات كثيرة، حاول لاحقًا')}
setInterval(()=>{const now=Date.now();for(const [k,v] of v31Buckets)if(v.until<=now)v31Buckets.delete(k)},60000).unref();
function v31Route(req){return new URL(req.url,'http://local').pathname}
function v31Peer(req){return String(req.socket.remoteAddress||'unknown').slice(0,100)}
function v31Login(req,b){if(['/api/login','/api/register','/api/admin/v22/login'].includes(v31Route(req))){const key=createHash('sha256').update(String(b.email||'').trim().toLowerCase().slice(0,160)).digest('hex');v31Limit('login-account:'+key,8,300000)}}
let v31Hashing=0;async function v31Verify(p,h){if(v31Hashing>=4)fail(429,'حاول تسجيل الدخول لاحقًا');if(typeof h!=='string'||!/^([a-f0-9]{32}):([a-f0-9]{128})$/.test(h))return false;const [salt,key]=h.split(':');v31Hashing++;try{const out=await new Promise((resolve,reject)=>v31Scrypt(p,salt,64,(e,v)=>e?reject(e):resolve(v)));return timingSafeEqual(Buffer.from(key,'hex'),out)}finally{v31Hashing--}}
function v31Guard(req,res,p,m){
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','geolocation=(self), microphone=(self), camera=(), payment=(self)');
 if(process.env.NODE_ENV==='production')res.setHeader('Strict-Transport-Security','max-age=31536000');
 if(p.startsWith('/api/')||p==='/admin'||p==='/account')res.setHeader('Cache-Control','no-store');
 const policy="default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; connect-src 'self' wss:; worker-src 'self' blob:; media-src 'self' blob: data:;";
 const hashes=V31_HASHES[p]||'';
 const strict=policy+" script-src 'self' "+hashes+"; script-src-attr 'none';";
 res.setHeader('Content-Security-Policy',process.env.SECURITY_STRICT_CSP==='1'?strict:policy+" script-src 'self' 'unsafe-inline';");
 if(process.env.SECURITY_STRICT_CSP!=='1')res.setHeader('Content-Security-Policy-Report-Only',strict);
 if(!p.startsWith('/api/'))return;
 if(!['GET','HEAD','POST'].includes(m))fail(405,'طريقة غير مسموحة');
 v31Limit('api:global',6000);v31Limit('api:peer:'+v31Peer(req),1800);
 if(m==='POST'){
  // Must precede every version-specific route, including early banner routes.
  const site=req.headers['sec-fetch-site'];if(site==='cross-site'||site==='same-site')fail(403,'طلب غير مصرح');
  const production=process.env.NODE_ENV==='production';const canonical=process.env.SECURITY_PUBLIC_HOST||process.env.RAILWAY_PUBLIC_DOMAIN||req.headers.host;
  const origin=req.headers.origin;let ok=false;
  if(origin){try{const x=new URL(origin);ok=x.host===canonical&&(production?x.protocol==='https:':['http:','https:'].includes(x.protocol))}catch{}if(!ok)fail(403,'مصدر غير مصرح')}
  else if(req.headers.cookie&&site!=='same-origin'){let ref;try{ref=new URL(req.headers.referer)}catch{}if(!ref||ref.host!==canonical||(production&&ref.protocol!=='https:'))fail(403,'مصدر غير مصرح')}
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']||'')))fail(415,'JSON required');
  const size=req.headers['content-length'];if(size!==undefined&&(!/^\d+$/.test(String(size))||Number(size)>2500000))fail(413,'الملف كبير جدًا');
  if(req.headers['content-encoding']&&req.headers['content-encoding']!=='identity')fail(415,'ترميز غير مدعوم');
  if(['/api/login','/api/register','/api/admin/v22/login'].includes(p))v31Limit('login:global',60);
  if(p==='/api/quick/request')v31Limit('quick:global',100);
  if(/\/pdf$/.test(p))v31Limit('pdf:global',8);
  if(/\/receipt$/.test(p))v31Limit('receipt:global',45);
 }
}
function v31Rate(req){v31Limit('legacy:'+v31Peer(req)+':'+v31Route(req),120)}
`;
// Collect hashes from final, already-built HTML (opt-in enforcing mode).
const hashes={};for(const [url,name] of Object.entries({'/':'index.html','/admin':'admin.html','/account':'account.html','/offline.html':'offline.html'})){let h=fs.readFileSync('public/'+name,'utf8').replace(/\r\n?/g,'\n');hashes[url]=[...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(x=>!/(?:^|\s)src\s*=/i.test(x[1])).map(x=>"'sha256-"+createHash('sha256').update(x[2]).digest('base64')+"'").join(' ')}
patch('const server=http.createServer','const V31_HASHES='+JSON.stringify(hashes)+';\n'+guard+'\nconst server=http.createServer');
patch('const p=url.pathname,m=req.method;','const p=url.pathname,m=req.method;\nv31Guard(req,res,p,m);\nif(p===\'/api/healthz\'&&m===\'GET\'){q(\'SELECT 1\');return json(res,{ok:true})}\n');
// Remove the legacy narrower origin gate; the new guard is applied before all handlers.
const oldGate=s.match(/if\(p\.startsWith\('\/api\/'\)&&!\['GET','HEAD'\]\.includes\(m\)\)\{[^\n]*\}/g);if(!oldGate||oldGate.length!==1)throw Error('V31 legacy guard not found');patch(oldGate[0],'');
const oldRate=s.match(/const limits=new Map\(\);function rate\(req\)\{[^\n]*\}/g);if(!oldRate||oldRate.length!==1)throw Error('V31 legacy limiter not found');patch(oldRate[0],'function rate(req){v31Rate(req)}');
const oldBody=s.match(/async function body\(req\)\{[^\n]*\}/g);if(!oldBody||oldBody.length!==1)throw Error('V31 body parser not found');patch(oldBody[0],String.raw`async function body(req){let size=0,chunks=[];for await(const c of req){const buf=Buffer.isBuffer(c)?c:Buffer.from(c);size+=buf.length;if(size>2500000)fail(413,'الملف كبير جدًا');chunks.push(buf)}let b;try{b=JSON.parse(Buffer.concat(chunks,size).toString('utf8')||'{}')}catch{fail(400,'بيانات غير صحيحة')}if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'بيانات غير صحيحة');v31Login(req,b);return b}`);
// Both owner/staff and customer login use bounded asynchronous scrypt.
const loginChecks=s.match(/!verify\(pw,u\.hash\)/g)||[];if(loginChecks.length<1||loginChecks.length>2)throw Error('V31 unexpected login marker count');s=s.replaceAll('!verify(pw,u.hash)','!(await v31Verify(pw,u.hash))');
patch('server.listen(Number(process.env.PORT||3000)',`server.requestTimeout=30000;server.headersTimeout=15000;server.keepAliveTimeout=5000;server.maxHeadersCount=80;server.maxRequestsPerSocket=500;server.listen(Number(process.env.PORT||3000)`);
// Errors after disconnected clients must not crash the process.
const err='json(res,{error:e.status?e.message:\'حدث خطأ في الخادم\'},e.status||500);';if(s.includes(err))patch(err,"if(!res.headersSent&&!res.destroyed)json(res,{error:e.status?e.message:'حدث خطأ في الخادم'},e.status||500);else if(!res.destroyed)res.destroy();");
const tmp='.v31-check-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,s,{flag:'wx'});const x=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(x.status!==0)throw Error(x.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
fs.writeFileSync(file,s);console.log('V31 security guard validated; existing database retained');
