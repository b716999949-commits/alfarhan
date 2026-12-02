import assert from 'node:assert/strict';
const base=process.env.V54_TEST_URL||'http://127.0.0.1:18454';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base))throw Error('Only isolated loopback test servers are permitted');
const password=process.env.V54_TEST_PASSWORD;
if(!password)throw Error('Set an ephemeral test password');
async function req(path,{method='GET',body,cookie,origin=base}={}){
 const headers={Accept:'application/json'};if(cookie)headers.Cookie=cookie;
 if(method==='POST'){headers.Origin=origin;headers['Content-Type']='application/json'}
 return fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
}
let ready=false;for(let i=0;i<45;i++){try{const r=await req('/api/healthz');if(r.ok&&(await r.json()).ok===true){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,1000))}
assert(ready,'health / SQLite failed');
for(const p of ['/api/admin/orders','/api/admin/pay20','/api/admin/v38/queue','/api/admin/v39/summary'])assert.equal((await req(p)).status,401,p+' anonymous access');
const h=await req('/admin');assert(h.ok);assert.match(await h.text(),/v54dialog/);assert.equal(h.headers.get('x-frame-options'),'DENY');assert.equal(h.headers.get('x-content-type-options'),'nosniff');
const payment=await (await req('/api/pay20/settings')).json();assert.equal(payment.gateway,false);assert.equal(payment.bank,false);
const bad=await req('/api/admin/v22/login',{method:'POST',origin:'https://example.invalid',body:{email:'v54-test@example.invalid',password}});assert.equal(bad.status,403);
const login=await req('/api/admin/v22/login',{method:'POST',body:{email:'v54-test@example.invalid',password}});assert.equal(login.status,200,'test admin login');
const cookie=login.headers.getSetCookie().find(x=>x.startsWith('farhan_admin='));assert(cookie);assert.match(cookie,/HttpOnly/i);assert.match(cookie,/SameSite=Strict/i);
const auth=cookie.split(';')[0];
const q=await req('/api/admin/v38/queue',{cookie:auth});assert.equal(q.status,200);const queue=await q.json();for(const k of ['quick','active','recent'])assert(Array.isArray(queue[k]),k);
const logout=await req('/api/admin/v22/logout',{method:'POST',cookie:auth,body:{}});assert.equal(logout.status,200);assert.equal((await req('/api/admin/v38/queue',{cookie:auth})).status,401);
console.log('V54 isolated health, authorization, session, CSRF, payment defaults and dashboard smoke tests passed');
