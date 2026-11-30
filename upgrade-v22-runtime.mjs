import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V22 marker mismatch: '+a.slice(0,100));return s.replace(a,()=>b)};
let server=fs.readFileSync('server.mjs','utf8');
if(server.includes('V22_ADMIN_PORTAL'))throw Error('V22 already compiled');
const authStart=server.match(/^const getUser=req=>\{[^\n]+\};$/m)?.[0];if(!authStart)throw Error('V22 auth marker missing');
const authCode=String.raw`
// V22_ADMIN_PORTAL: independent browser sessions and least-privilege staff.
const v22Roles=['admin','v22_orders','v22_finance'];
function v22Context(req){return new URL(req.url,'http://local').pathname.startsWith('/api/admin/')||req.headers['x-farhan-admin']==='1'}
function v22Token(req,name){return (req.headers.cookie||'').match(new RegExp('(?:^|;\\s*)'+name+'=([a-f0-9]{64})(?:;|$)'))?.[1]}
const getUser=req=>{let admin=v22Context(req),t=v22Token(req,admin?'farhan_admin':'session');if(!t)return null;let u=q('SELECT u.id,u.email,u.name,u.role FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.token=? AND s.expires>?',tokenHash(t),Date.now());return u&&(admin?v22Roles.includes(u.role):u.role==='customer')?u:null};
function v22Cookie(res,t,age){res.setHeader('Set-Cookie','farhan_admin='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(process.env.NODE_ENV==='production'?'; Secure':''))}
function v22Session(req,res,id){let old=v22Token(req,'farhan_admin');if(old)run('DELETE FROM sessions WHERE token=?',tokenHash(old));let t=randomBytes(32).toString('hex');run('INSERT INTO sessions VALUES(?,?,?)',tokenHash(t),id,Date.now()+12*3600000);v22Cookie(res,t,43200)}
function v22Allow(req,roles){let u=getUser(req);if(!u)fail(401,'سجّل الدخول إلى بوابة الإدارة');if(!roles.includes(u.role))fail(403,'لا تملك صلاحية هذه العملية');return u}
`;
server=patch(server,authStart,authCode);
const loginMarker="if(!u||u.role==='guest'||pw.length>128||!verify(pw,u.hash))";
server=patch(server,loginMarker,"if(!u||u.role!=='customer'||pw.length>128||!verify(pw,u.hash))");
const helpers=String.raw`
db.exec("CREATE TABLE IF NOT EXISTS v22_audit(id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created TEXT NOT NULL)");
function v22Audit(u,action,target=''){run('INSERT INTO v22_audit VALUES(?,?,?,?,?)',randomUUID(),u.id,action,target,new Date().toISOString())}
function v22Orders(term=''){const list=all('SELECT o.id,o.created,o.status,o.customer,o.phone,o.address,o.notes,o.method,o.slot,o.total,o.items,p.method AS pay_method,p.state AS pay_state FROM orders o LEFT JOIN pay20 p ON p.order_id=o.id ORDER BY o.created DESC LIMIT 1000');return list.filter(o=>!term||[o.id,o.customer,o.phone].some(x=>String(x||'').toLowerCase().includes(term))).slice(0,100).map(o=>({...o,total:o.total/100,items:JSON.parse(o.items),pay_state:o.pay_state||'unpaid'}))}
function v22Report(period){const report=payReport(period),match=t=>!!t&&new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Riyadh'}).startsWith(report.period);let rows=all('SELECT o.id,o.created,o.status,o.total,p.method,p.state,p.paid_at,p.refunded_at,p.cost FROM orders o LEFT JOIN pay20 p ON p.order_id=o.id ORDER BY o.created DESC').filter(o=>match(o.created)||match(o.paid_at)||match(o.refunded_at)).map(o=>({id:o.id,created:o.created,status:o.status,total:o.total/100,method:o.method||'',state:o.state||'unpaid',paidAt:o.paid_at,refundedAt:o.refunded_at,cost:o.cost==null?null:o.cost/100}));return {report,rows}}
`;
server=patch(server,'const server=http.createServer',helpers+'\nconst server=http.createServer');
const routes=String.raw`
if(p==='/api/admin/v22/login'&&m==='POST'){rate(req);let b=await body(req),u=q('SELECT * FROM users WHERE email=?',clean(b.email,160).toLowerCase()),pw=String(b.password||'');if(!u||!v22Roles.includes(u.role)||pw.length>128||!verify(pw,u.hash))fail(401,'بيانات دخول الإدارة غير صحيحة');v22Session(req,res,u.id);v22Audit(u,'login');return json(res,{id:u.id,name:u.name,role:u.role})}
if(p==='/api/admin/v22/me'&&m==='GET')return json(res,getUser(req));
if(p==='/api/admin/v22/logout'&&m==='POST'){let t=v22Token(req,'farhan_admin'),u=getUser(req);if(t)run('DELETE FROM sessions WHERE token=?',tokenHash(t));v22Cookie(res,'',0);if(u)v22Audit(u,'logout');return json(res,{ok:true})}
// Audit existing successful admin writes without recording credentials, receipt contents or request bodies.
if(p.startsWith('/api/admin/')&&m==='POST'&&!p.startsWith('/api/admin/v22/')&&!/\/(pdf|receipt)$/.test(p)){let u=getUser(req),end=res.end;if(u?.role==='admin')res.end=function(...args){if(res.statusCode>=200&&res.statusCode<300)try{v22Audit(u,p.slice(11))}catch(e){console.error('V22 audit write failed')}return end.apply(this,args)}}
if(p==='/api/admin/v22/orders'&&m==='GET'){v22Allow(req,['admin','v22_orders']);return json(res,v22Orders(clean(url.searchParams.get('q'),100).toLowerCase()))}
if(p==='/api/admin/v22/order'&&m==='GET'){v22Allow(req,['admin','v22_orders']);let o=q('SELECT * FROM orders WHERE id=?',clean(url.searchParams.get('id'),80));if(!o)fail(404,'الطلب غير موجود');let r=payRow(o.id);return json(res,{...orderView(o),payment:{method:r.method,state:r.state,paidAt:r.paid_at},paymentState:r.state})}
if(p==='/api/admin/v22/progress'&&m==='POST'){let u=v22Allow(req,['admin','v22_orders']),b=await body(req),id=clean(b.id,80),status=clean(b.status,20);db.exec('BEGIN IMMEDIATE');try{let o=q('SELECT * FROM orders WHERE id=?',id);if(!o||({confirmed:'preparing',preparing:'ready',ready:'completed'})[o.status]!==status)fail(409,'انتقال حالة غير مسموح');if(status==='completed'){let r=payRow(id);if(r.method==='bank'&&r.state!=='paid')fail(409,'يلزم اعتماد التحويل البنكي قبل إكمال الطلب')}run('UPDATE orders SET status=? WHERE id=?',status,id);v22Audit(u,'order:'+status,id);db.exec('COMMIT');return json(res,{ok:true})}catch(e){db.exec('ROLLBACK');throw e}}
if(p==='/api/admin/v22/report'&&m==='GET'){v22Allow(req,['admin','v22_finance']);return json(res,v22Report(url.searchParams.get('period')==='month'?'month':'day'))}
if(p==='/api/admin/v22/staff'&&m==='GET'){v22Allow(req,['admin']);return json(res,all("SELECT id,name,email,role FROM users WHERE role IN ('v22_orders','v22_finance','v22_disabled') ORDER BY name"))}
if(p==='/api/admin/v22/staff'&&m==='POST'){let u=v22Allow(req,['admin']),b=await body(req),id=clean(b.id,80),role=clean(b.role,30),name=requireField(b.name,100),email=requireField(b.email,160).toLowerCase(),pw=String(b.password||'');if(!['v22_orders','v22_finance','v22_disabled'].includes(role)||!/^\S+@\S+\.\S+$/.test(email)||pw.length>128||pw&&pw.length<12)fail(400,'بيانات غير صحيحة؛ كلمة المرور 12 حرفًا على الأقل');db.exec('BEGIN IMMEDIATE');try{if(id){let old=q('SELECT id,role FROM users WHERE id=?',id);if(!old||!['v22_orders','v22_finance','v22_disabled'].includes(old.role))fail(403,'لا يمكن تعديل حساب مدير أو عميل');if(q('SELECT id FROM users WHERE email=? AND id<>?',email,id))fail(409,'البريد مستخدم');run('UPDATE users SET name=?,email=?,role=? WHERE id=?',name,email,role,id);if(pw)run('UPDATE users SET hash=? WHERE id=?',hash(pw),id);run('DELETE FROM sessions WHERE user_id=?',id);v22Audit(u,'staff:update',id)}else{if(role==='v22_disabled'||pw.length<12)fail(400,'اختر صلاحية وكلمة مرور للموظف');if(q('SELECT id FROM users WHERE email=?',email))fail(409,'البريد مستخدم');id=randomUUID();run('INSERT INTO users VALUES(?,?,?,?,?)',id,email,name,hash(pw),role);v22Audit(u,'staff:create',id)}db.exec('COMMIT');return json(res,{ok:true})}catch(e){db.exec('ROLLBACK');throw e}}
if(p==='/api/admin/v22/audit'&&m==='GET'){v22Allow(req,['admin']);return json(res,all('SELECT a.action,a.target,a.created,u.name AS actor FROM v22_audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.created DESC LIMIT 200'))}
`;
server=patch(server,'const p=url.pathname,m=req.method;','const p=url.pathname,m=req.method;\n'+routes);
// Ensure all customers remain outside admin sessions. Existing auth(req,true) still requires owner.
let admin=fs.readFileSync('public/admin.html','utf8');
const early=`<script>(()=>{const native=window.fetch.bind(window);window.fetch=(input,init={})=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))return native(input,init);let h=new Headers(init.headers||(input instanceof Request?input.headers:undefined));h.set('X-Farhan-Admin','1');return native(input,{...init,headers:h})}})();</script>`;
admin=patch(admin,'<html lang="ar" dir="rtl">','<html lang="ar" dir="rtl">'+early);
admin=patch(admin,'<a href="/account">حسابي</a>','<a href="/account">دخول العميل</a>');
admin=patch(admin,'<a href="/account">تسجيل الدخول</a>','<div id="v22LoginMount"></div>');
const ui=fs.readFileSync('v22-admin-ui.js','utf8');new vm.Script(ui);
admin=patch(admin,'</html>','<script>'+ui+'</script></html>');
let account=fs.readFileSync('public/account.html','utf8');account=patch(account,'<h2>تسجيل الدخول أو إنشاء حساب</h2>','<h2>دخول العملاء أو إنشاء حساب</h2><p>هذه الصفحة مخصصة للعملاء. <a href="/admin">بوابة الإدارة المستقلة</a></p>');
const tmp='.v22-server-check-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,server,{flag:'wx'});let x=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(x.status!==0)throw Error(x.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
if(process.argv.includes('--check')){console.log('V22 compiled markers and syntax validated');process.exit(0)}
fs.writeFileSync('server.mjs',server);fs.writeFileSync('public/admin.html',admin);fs.writeFileSync('public/account.html',account);console.log('V22 Admin Portal compiled');
