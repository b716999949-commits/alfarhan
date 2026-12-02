import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const dir=mkdtempSync(path.join(tmpdir(),'backup-v42-ci-'));
const port=18492,base='http://127.0.0.1:'+port;
const env={...process.env,NODE_ENV:'test',DATA_DIR:dir,PORT:String(port),ADMIN_EMAIL:'backup-test@example.invalid',ADMIN_PASSWORD:'test-only-password-123',SECURITY_PUBLIC_HOST:'127.0.0.1:'+port};
const child=spawn(process.execPath,['server.mjs'],{env,stdio:['ignore','ignore','inherit']});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(route,{data,cookie,origin=base}={}){let headers={Origin:origin};if(cookie)headers.Cookie=cookie;if(data!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+'/api/'+route,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(5000)});return {status:r.status,json:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]||''}}
try{
let ready=false;for(let i=0;i<100;i++){try{ready=(await call('healthz')).status===200;if(ready)break}catch{}if(child.exitCode!==null)break;await sleep(100)}assert.ok(ready,'server startup');
const route='admin/v32/backup-run';
assert.equal((await call(route,{data:{}})).status,401,'anonymous denied');
const guest=await call('register',{data:{email:'backup-customer@example.invalid',name:'Synthetic customer',password:'test-customer-123'}});assert.equal(guest.status,201);
assert.ok([401,403].includes((await call(route,{data:{},cookie:guest.cookie})).status),'customer denied');
const admin=await call('admin/v22/login',{data:{email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD}});assert.equal(admin.status,200);assert.ok(admin.cookie);
assert.equal((await call(route,{data:{},cookie:admin.cookie,origin:'https://example.invalid'})).status,403,'cross-origin denied');
assert.equal((await call(route,{data:{},cookie:admin.cookie})).status,202,'administrator accepted');
let info;for(let i=0;i<100;i++){info=await call('admin/v32/security',{cookie:admin.cookie});if(info.json.backup?.copies>0&&info.json.backup.status.includes('تم التحقق'))break;await sleep(100)}
assert.equal(info.status,200);assert.equal(info.json.backup.copies,1);assert.ok(info.json.backup.status.includes('تم التحقق'));
const snapshots=path.join(dir,'v32-backups');assert.ok(existsSync(snapshots));const file=readdirSync(snapshots).find(f=>/^backup-.*\.sqlite$/.test(f));assert.ok(file);
const copy=new DatabaseSync(path.join(snapshots,file),{readOnly:true});try{assert.equal(Object.values(copy.prepare('PRAGMA integrity_check').get())[0],'ok');assert.equal(copy.prepare("SELECT count(*) n FROM users WHERE email='backup-customer@example.invalid'").get().n,1)}finally{copy.close()}
console.log('PASS V42: anonymous/customer/CSRF denial, authorized backup request, completed snapshot and recovered synthetic customer.');
}finally{if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r))}rmSync(dir,{recursive:true,force:true})}
