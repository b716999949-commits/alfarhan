// Offline operator-only helper. Never expose a download route or commit database files.
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync,backup} from 'node:sqlite';
process.umask(0o077);
const src=path.resolve(process.env.DATA_DIR||'/data','store.sqlite');const dest=process.argv[2]&&path.resolve(process.argv[2]);
if(!dest||dest===src||fs.existsSync(dest)||!fs.existsSync(src))throw Error('Provide a new private backup destination path; source must exist.');
const db=new DatabaseSync(src,{readOnly:true});
try{await backup(db,dest,{rate:64});fs.chmodSync(dest,0o600);const copy=new DatabaseSync(dest,{readOnly:true});try{const checks=copy.prepare('PRAGMA quick_check').all();if(checks.length!==1||Object.values(checks[0])[0]!=='ok')throw Error('Backup integrity check failed')}finally{copy.close()}console.log('SQLite backup verified. Transfer it to encrypted off-host storage.');}finally{db.close()}
