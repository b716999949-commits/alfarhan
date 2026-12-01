import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
process.umask(0o077);
const root=path.resolve(process.env.DATA_DIR||'/data'),src=path.join(root,'store.sqlite'),dst=path.join(root,'v32-backups');
fs.mkdirSync(dst,{recursive:true,mode:0o700});fs.chmodSync(dst,0o700);
const day=new Date().toISOString().slice(0,10),final=path.join(dst,`backup-${day}.sqlite`),tmp=final+'.partial';
const list=()=>fs.readdirSync(dst).filter(x=>/^backup-\d{4}-\d{2}-\d{2}\.sqlite$/.test(x)).sort().reverse();
if(fs.existsSync(final)){const db=new DatabaseSync(final,{readOnly:true});try{if(Object.values(db.prepare('PRAGMA quick_check').get())[0]!=='ok')throw Error('Existing snapshot failed integrity check')}finally{db.close()}process.exit(0)}
const bytes=fs.statSync(src).size+(fs.existsSync(src+'-wal')?fs.statSync(src+'-wal').size:0),stat=fs.statfsSync(root),free=stat.bavail*stat.bsize;
if(free<Math.max(64*1024*1024,bytes*2+32*1024*1024))throw Error('Insufficient free space; snapshot skipped');
for(const f of [tmp,tmp+'-wal',tmp+'-shm'])fs.rmSync(f,{force:true});const db=new DatabaseSync(src,{readOnly:true});try{await backup(db,tmp,{rate:64});fs.chmodSync(tmp,0o600);const c=new DatabaseSync(tmp);try{c.exec('PRAGMA journal_mode=DELETE');let check=c.prepare('PRAGMA quick_check').all();if(check.length!==1||Object.values(check[0])[0]!=='ok')throw Error('Backup check failed')}finally{c.close()}fs.renameSync(tmp,final);for(let f of list().slice(2))fs.rmSync(path.join(dst,f));console.log('V32 daily local snapshot verified')}finally{db.close();for(const f of [tmp,tmp+'-wal',tmp+'-shm'])fs.rmSync(f,{force:true})}
