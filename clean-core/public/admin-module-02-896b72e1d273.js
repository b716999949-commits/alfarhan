(()=>{'use strict';if(location.pathname!=='/admin')return;
 const e=(tag,t='',cls='')=>{let n=document.createElement(tag);n.textContent=t;if(cls)n.className=cls;return n};
 const api28=async data=>{const r=await fetch('/api/admin/v28/categories',{cache:'no-store',credentials:'same-origin',...(data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});const j=await r.json();if(!r.ok)throw Error(j.error||'تعذر حفظ الأقسام');return j};
 let panel,list,status,addName,addIcon,addParent,addBtn,rows=[],busy=false;
 function selectRows(data){const select=document.getElementById('cat');if(!select)return;const old=select.value;select.replaceChildren();for(const r of data){if(r.virtual)continue;const parent=data.find(x=>x.id===r.parent);select.add(new Option((parent?parent.name+' / ':'')+r.name+(!r.visible||(parent&&!parent.visible)?' (مخفي من القائمة)':''),r.id))}if([...select.options].some(o=>o.value===old))select.value=old;}
 window.v28RefreshSelect=async()=>{try{rows=await api28();selectRows(rows)}catch(err){console.warn('V28 category refresh:',err.message)}};
 const btn=(label,fn)=>{const b=e('button',label,'v23button');b.type='button';b.onclick=fn;return b};const label=(t,node)=>{const l=e('label',t);l.append(node);return l};
 function state(v){busy=v;for(const n of panel.querySelectorAll('button,input,select')){if(v){n.dataset.v28WasDisabled=String(n.disabled);n.disabled=true}else{n.disabled=n.dataset.v28WasDisabled==='true';delete n.dataset.v28WasDisabled}}}
 async function change(data,msg){if(busy)return;state(true);try{rows=await api28(data);selectRows(rows);if(data.action==='add')addName.value='';status.textContent=msg;state(false);render();}catch(err){status.textContent=err.message;state(false)}}

 function render(){
   list.replaceChildren();addParent.replaceChildren(new Option('قسم رئيسي',''));
   for(const r of rows.filter(x=>x.virtual&&!x.parent))addParent.add(new Option('داخل '+r.name,r.id));
   for(const r of rows){
     const parent=rows.find(x=>x.id===r.parent),visible=r.visible&&(!parent||parent.visible);
     const card=e('article','','v66categoryCard');if(r.parent)card.classList.add('v66categoryChild');
     const head=e('header','','v66cardHead'),identity=e('div','','v66identity'),ico=e('span',r.emoji||'📦','v66identityIcon'),copy=e('div');
     copy.append(e('h3',r.name),e('small',r.virtual?'قسم تجميعي':r.products+' منتج'));identity.append(ico,copy);
     const pill=e('span',visible?'ظاهر':'مخفي','v66pill');pill.dataset.kind=visible?'ok':'out';head.append(identity,pill);
     const details=e('details');details.append(e('summary','تعديل القسم وترتيبه'));
     const form=e('div','','v66formGrid'),name=e('input'),emoji=e('input');name.value=r.name;name.maxLength=80;emoji.value=r.emoji;emoji.maxLength=10;
     form.append(label('اسم القسم',name),label('رمز القسم',emoji));
     const actions=e('div','','v66cardActions'),siblings=rows.filter(x=>x.parent===r.parent),i=siblings.findIndex(x=>x.id===r.id);
     const save=btn('حفظ التعديلات',()=>change({action:'edit',id:r.id,name:name.value,emoji:emoji.value},'تم حفظ القسم'));save.classList.add('v66primary');
     const up=btn('↑ رفع',()=>change({action:'move',id:r.id,direction:-1},'تم تغيير الترتيب')),down=btn('↓ خفض',()=>change({action:'move',id:r.id,direction:1},'تم تغيير الترتيب'));up.disabled=i===0;down.disabled=i===siblings.length-1;
     const del=btn('حذف',()=>{if(confirm('حذف القسم '+r.name+'؟'))change({action:'delete',id:r.id},'تم حذف القسم الفارغ')});del.classList.add('danger');del.disabled=!!r.products||rows.some(x=>x.parent===r.id);
     actions.append(save,up,down,btn(r.visible?'إخفاء من القائمة':'إظهار في القائمة',()=>change({action:'visibility',id:r.id,visible:!r.visible},'تم تحديث الظهور')),del);
     details.append(form,actions);if(del.disabled)details.append(e('small','انقل المنتجات والأقسام الفرعية قبل الحذف.'));
     card.append(head,details);list.append(card)
   }
   if(!rows.length)list.append(e('p','لا توجد أقسام بعد.','v66count'));
 }
 function build(shell){
   panel=e('section','','v66screen');panel.id='v28categoryPanel';panel.hidden=true;
   const header=e('div','','v66sectionHead'),copy=e('div');copy.append(e('small','الكتالوج'),e('h2','إدارة الأقسام'),e('p','رتّب الأقسام وخصص ظهورها دون حذف منتجاتها.'));header.append(copy);
   const editor=e('details','','v66editor v66sectionEditor');editor.open=true;editor.append(e('summary','إضافة قسم جديد'));
   const form=e('div','','v66formGrid');addName=e('input');addName.placeholder='مثلاً: الألبان';addName.maxLength=80;addIcon=e('input');addIcon.value='📦';addIcon.maxLength=10;addParent=e('select');
   addBtn=btn('＋ إضافة قسم',()=>change({action:'add',name:addName.value,emoji:addIcon.value,parent:addParent.value},'تم إضافة القسم ونشره'));addBtn.classList.add('v66primary');form.append(label('اسم القسم الجديد',addName),label('رمز القسم',addIcon),label('مكان القسم',addParent),addBtn);editor.append(form);
   status=e('p','','v66count');status.setAttribute('role','status');list=e('div','','v66entityGrid');panel.append(header,editor,status,list);shell.append(panel)
 }
 window.v28Open=async shell=>{if(!panel)build(shell);panel.hidden=false;if(busy)return;state(true);try{rows=await api28();selectRows(rows);status.textContent=rows.length+' قسم';state(false);render()}catch(err){status.textContent=err.message;state(false)}};
 const css=e('style','#v28categoryPanel[hidden]{display:none!important}#v28categoryPanel{padding:12px;margin:12px 0;border-top:1px solid #dbe7db}#v28categoryPanel .v28fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:8px 0;align-items:end}#v28categoryPanel label{display:grid;gap:5px;font-weight:bold;font-size:13px}#v28categoryPanel input,#v28categoryPanel select{box-sizing:border-box;width:100%;min-width:0;background:white;border:1px solid #cbdccc;border-radius:10px;padding:10px;font:inherit;color:#173c28}#v28categoryPanel .v28row{display:grid!important;gap:7px;background:#f5f9f4;border:1px solid #dbe7db;border-radius:13px;padding:12px!important;margin:9px 0}#v28categoryPanel .v28child{margin-inline-start:16px;border-inline-start:4px solid #79a776}#v28categoryPanel small{color:#496b53}#v28categoryPanel button:disabled{opacity:.45;cursor:not-allowed}@media(max-width:500px){#v28categoryPanel .v23button{font-size:12px;padding:8px}#v28categoryPanel .v28fields{grid-template-columns:1fr 75px}#v28categoryPanel .v28fields label:has(select){grid-column:1/-1}}');document.head.append(css);
})();