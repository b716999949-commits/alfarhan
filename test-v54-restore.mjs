import assert from 'node:assert/strict';
const url=process.env.V54_RESTORE_URL;
assert.equal(url,'http://127.0.0.1:18455');
let ready=false;
for(let i=0;i<45;i++){try{const r=await fetch(url+'/api/healthz');if(r.ok&&(await r.json()).ok===true){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,1000))}
assert(ready,'Restored instance did not start');
const r=await fetch(url+'/api/admin/v22/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:url},body:JSON.stringify({email:'v54-test@example.invalid',password:process.env.V54_TEST_PASSWORD})});
assert.equal(r.status,200,'Restored account login failed');
const cookie=r.headers.getSetCookie().find(x=>x.startsWith('farhan_admin=')).split(';')[0];
const q=await fetch(url+'/api/admin/v38/queue',{headers:{Cookie:cookie}});
assert.equal(q.status,200);
const data=await q.json();
assert(data.recent.some(o=>o.customer==='عميل اختبار V54'&&o.status==='completed'&&o.payment.state==='paid'));
assert(data.active.some(o=>o.customer==='عميل تحويل اختبار'&&o.status==='preparing'&&o.payment.state==='paid'));
const products=await (await fetch(url+'/api/products')).json();
assert.equal(products.find(p=>p.name==='تفاح اختبار V54').qty,16);
console.log('PASS restored SQLite instance: administrator login, completed and active orders, payments and stock');
