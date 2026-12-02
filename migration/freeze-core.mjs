// One-time migration of the tested V62/V63 runtime. This is not used in production builds.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const input=path.resolve(process.argv[2]||'migration-output');
const output=path.resolve(process.argv[3]||'clean-core');
if(fs.existsSync(output))throw Error('Refuse to overwrite the consolidated source');
const pub=path.join(input,'public'),dest=path.join(output,'public');
const read=p=>fs.readFileSync(p,'utf8');
const hash=s=>createHash('sha256').update(s).digest('hex');
fs.mkdirSync(dest,{recursive:true});
for(const name of ['server.mjs','catalog.mjs'])fs.copyFileSync(path.join(input,name),path.join(output,name));
// Catalog images and compiled React bundle remain normal build inputs, not duplicated.
const omit=new Set(['catalog-images','icon-192.png','icon-512.png','ultra.js']);
for(const name of fs.readdirSync(pub)){
 if(omit.has(name))continue;
 fs.cpSync(path.join(pub,name),path.join(dest,name),{recursive:true,errorOnExist:true,force:false});
}
let admin=read(path.join(dest,'admin.html'));
const modules=[];
admin=admin.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,(whole,attrs,body)=>{
 if(/(?:^|\s)src\s*=/i.test(attrs)||!body.trim())return whole;
 if(/(?:^|\s)type\s*=\s*["']?(?:application\/json|importmap|application\/ld\+json)/i.test(attrs))return whole;
 if(/document\.currentScript|document\.write\s*\(/.test(body))throw Error('Review parser-sensitive script before externalizing');
 const name=body.includes('function v56Mount')?'admin-shell':body.includes('window.farhanOrderActions=')?'admin-order-actions':body.includes('V21_BANK_ADMIN')?'admin-finance':body.includes('v22LoginMount')?'admin-auth':'admin-module';
 const file=name+'-'+String(modules.length+1).padStart(2,'0')+'-'+hash(body).slice(0,12)+'.js';
 if(!/\btype\s*=\s*["']module["']/.test(attrs))new vm.Script(body,{filename:file});
 fs.writeFileSync(path.join(dest,file),body);
 modules.push({file,sha256:hash(body)});
 // Preserve parser order, attributes, and same-origin script policy; never add async/defer.
 return '<script'+attrs+' src="/'+file+'"></script>';
});
if(!modules.some(m=>m.file.startsWith('admin-shell-'))||!modules.some(m=>m.file.startsWith('admin-order-actions-')))throw Error('Missing modern administration modules');
fs.writeFileSync(path.join(dest,'admin.html'),admin);
let server=read(path.join(output,'server.mjs'));
const marker='const staticFiles={';
if(server.split(marker).length!==2)throw Error('Static allowlist marker missing');
const entries=modules.map(m=>JSON.stringify('/'+m.file)+':'+JSON.stringify(m.file)).join(',');
server=server.replace(marker,()=>marker+entries+',');
// Recalculate only the admin HTML inline CSP hashes; leave every other route policy unchanged.
const hashes=server.match(/const V31_HASHES=(\{[^\n]*\});/);
if(!hashes)throw Error('Security hash table missing');
const table=JSON.parse(hashes[1]);
table['/admin']=[...admin.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter(m=>!/(?:^|\s)src\s*=/i.test(m[1])).map(m=>"'sha256-"+createHash('sha256').update(m[2].replace(/\r\n?/g,'\n')).digest('base64')+"'").join(' ');
server=server.replace(hashes[0],()=> 'const V31_HASHES='+JSON.stringify(table)+';');
// Administrative HTML must be fetched fresh after every deployment.
const cache="'Cache-Control':'no-cache'";
if(server.split(cache).length!==2)throw Error('Review static cache marker');
server=server.replace(cache,()=>"'Cache-Control':p==='/admin'||p==='/account'?'no-store':'no-cache'");
fs.writeFileSync(path.join(output,'server.mjs'),server);
const checked=spawnSync(process.execPath,['--check',path.join(output,'server.mjs')],{encoding:'utf8'});
if(checked.status!==0)throw Error(checked.stderr);
fs.writeFileSync(path.join(output,'source-manifest.json'),JSON.stringify({edition:'V63 CLEAN CORE PRO',modules,adminSha256:hash(admin),serverSha256:hash(server)},null,2)+'\n');
console.log('Consolidated direct source with '+modules.length+' admin modules');
