const $=id=>document.getElementById(id); const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(p,data){let r=await fetch('/api/'+p,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let x=await r.json();if(!r.ok)throw Error(x.error||'تعذر الاتصال');return x}
const notify=e=>{ $('msg').textContent=typeof e==='string'?e:e.message; }; const statusName={pending:'قيد المراجعة',confirmed:'مؤكد',preparing:'قيد التجهيز',ready:'جاهز',completed:'مكتمل',cancelled:'ملغي'};
async function act(fn){try{await fn()}catch(e){notify(e)}}
