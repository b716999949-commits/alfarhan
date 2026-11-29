import fs from 'node:fs';
const rows=JSON.parse(fs.readFileSync('products.json','utf8'));
if(!Array.isArray(rows)||rows.length!==156||new Set(rows.map(p=>p.sku)).size!==156)throw Error('Unexpected PDF catalog');
const data=rows.filter(p=>!p.review_required).map(p=>({id:p.sku,name:p.name_ar,nameEn:p.name_en,cat:p.category==='fruits'?'fruit':'veg'}));
if(data.length!==150||data.some(p=>!/^AF-\d{3}$/.test(p.id)||!p.name||!p.nameEn||!fs.existsSync('public/catalog-images/'+p.id+'.webp')))throw Error('Catalog validation failed');
const marker='const clean=(x,n=300)';
const staticMarker='const staticFiles=';
let source=fs.readFileSync('server.mjs','utf8');
if(source.includes('catalog_pdf_20261130'))throw Error('Catalog already integrated; review existing server');
if(source.split(marker).length!==2||source.split(staticMarker).length!==2)throw Error('Server layout changed; review integration');
const migration=`// PDF catalog: additive, idempotent, with commercial terms left unset.
const pdfCatalog=${JSON.stringify(data)};
if(!q("SELECT v FROM config WHERE k='catalog_pdf_20261130'")){
 db.exec('BEGIN IMMEDIATE');
 try{
 for(const p of pdfCatalog){
  const image='https://'+(process.env.RAILWAY_PUBLIC_DOMAIN||'alfarhan-commerce-v4-production.up.railway.app')+'/catalog-images/'+p.id+'.webp';
  const old=q("SELECT * FROM products WHERE id=? OR name=? OR (nameEn<>'' AND lower(nameEn)=lower(?)) ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END LIMIT 1",p.id,p.name,p.nameEn,p.id);
  if(old){if(!old.image&&old.sample)run("UPDATE products SET image=? WHERE id=? AND image=''",image,old.id);continue;}
  run('INSERT INTO products(id,name,cat,price,unit,emoji,image,qty,sample,description,origin,nameEn) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',p.id,p.name,p.cat,null,'كيلو',p.cat==='fruit'?'🍎':'🥬',image,0,1,'من كتالوج المؤسسة؛ السعر والوحدة والتوفر تحددها الإدارة.','',p.nameEn);
 }
 run('INSERT INTO config VALUES(?,?)','catalog_pdf_20261130','1');db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e;}
}
`;
const route=`if(m==='GET'&&/^\\/catalog-images\\/AF-\\d{3}\\.webp$/.test(p)){const asset=new URL('./public'+p,import.meta.url);if(!fs.existsSync(asset))fail(404,'غير موجود');res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});return res.end(fs.readFileSync(asset));}`;
source=source.replace(marker,migration+marker).replace(staticMarker,route+staticMarker);
fs.writeFileSync('server.mjs',source);
console.log('Prepared 150 reviewed catalog cards; existing database unchanged until startup.');
