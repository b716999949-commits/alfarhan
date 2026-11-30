import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const patch=(s,a,b)=>{if(s.split(a).length!==2)throw Error('V23 marker mismatch: '+a);return s.replace(a,()=>b)};
let s=fs.readFileSync('server.mjs','utf8'),h=fs.readFileSync('public/admin.html','utf8'),ui=fs.readFileSync('v23-dashboard.js','utf8');
if(!s.includes('V22_ADMIN_PORTAL')||s.includes('V23_UNIFIED_ADMIN'))throw Error('V23 requires compiled V22 exactly once');
const route=String.raw`
// V23_UNIFIED_ADMIN: live, role-scoped pending task snapshot.
if(p==='/api/admin/v23/alerts'&&m==='GET'){
 const u=v22Allow(req,['admin','v22_orders','v22_finance']),items=[];
 const add=(kind,rows)=>{for(const r of rows)items.push({kind,id:r.id,label:r.label||'',at:r.at||'',key:kind+':'+r.id+(kind==='receipt'?':'+r.at:'')})};
 let counts={quick:0,order:0,receipt:0,stock:0,prepare:0,ready:0};
 const n=(sql)=>Number(q(sql).n);
 if(u.role==='admin'){
 counts.quick=n("SELECT count(*) n FROM quick_v19 WHERE order_id IS NULL AND status='pending'");
 counts.order=n("SELECT count(*) n FROM orders WHERE status='pending'");
 counts.receipt=n("SELECT count(*) n FROM pay20 p JOIN orders o ON o.id=p.order_id WHERE p.state='review' AND o.status<>'cancelled'");
 counts.stock=n("SELECT count(*) n FROM products WHERE sample=0 AND qty<=5");
 add('quick',all("SELECT id,created at FROM quick_v19 WHERE order_id IS NULL AND status='pending' ORDER BY created DESC LIMIT 50"));
 add('order',all("SELECT id,created at FROM orders WHERE status='pending' ORDER BY created DESC LIMIT 50"));
 add('receipt',all("SELECT p.order_id id,p.updated at FROM pay20 p JOIN orders o ON o.id=p.order_id WHERE p.state='review' AND o.status<>'cancelled' ORDER BY p.updated DESC LIMIT 50"));
 add('stock',all("SELECT id,name label FROM products WHERE sample=0 AND qty<=5 ORDER BY qty,id LIMIT 50"));
 }
 if(u.role!=='v22_finance'){
 counts.prepare=n("SELECT count(*) n FROM orders WHERE status='confirmed'");counts.ready=n("SELECT count(*) n FROM orders WHERE status='ready'");
 add('prepare',all("SELECT id,created at FROM orders WHERE status='confirmed' ORDER BY created DESC LIMIT 50"));
 add('ready',all("SELECT id,created at FROM orders WHERE status='ready' ORDER BY created DESC LIMIT 50"));
 }
 return json(res,{counts,items:items.sort((a,b)=>b.at.localeCompare(a.at)).slice(0,120)});
}
`;
s=patch(s,'const p=url.pathname,m=req.method;','const p=url.pathname,m=req.method;\n'+route);
new vm.Script(ui);h=patch(h,'</html>','<script>'+ui+'</script></html>');
const tmp='.v23-check-'+process.pid+'.mjs';try{fs.writeFileSync(tmp,s,{flag:'wx'});let x=spawnSync(process.execPath,['--check',tmp],{encoding:'utf8'});if(x.status!==0)throw Error(x.stderr)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
if(!process.argv.includes('--check')){fs.writeFileSync('server.mjs',s);fs.writeFileSync('public/admin.html',h)}console.log('V23 runtime syntax validated');
