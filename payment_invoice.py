import sys,json,io
from PIL import Image,ImageDraw,ImageFont,features
p=json.load(sys.stdin)
if not features.check('raqm'): raise RuntimeError('Arabic shaping unavailable')
W,H=1240,1754
regular='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def font(n,b=False):return ImageFont.truetype(bold if b else regular,n)
def money(n):return f'{float(n):,.2f}'+' ر.س'
def fit(d,t,n,width,b=False):
 t=str(t)
 while n>18 and d.textlength(t,font=font(n,b),direction='rtl')>width:n-=2
 while len(t)>1 and d.textlength(t,font=font(n,b),direction='rtl')>width:t=t[:-2]+'…'
 return t,font(n,b)
def txt(d,t,x,y,n=30,color='#173c29',b=False,width=1080,anchor='ra'):
 t,f=fit(d,t,n,width,b);d.text((x,y),t,font=f,fill=color,anchor=anchor,direction='rtl')
items=p['items']; pages=[];chunks=[items[i:i+13] for i in range(0,len(items),13)] or [[]]
for i,chunk in enumerate(chunks):
 im=Image.new('RGB',(W,H),'white');d=ImageDraw.Draw(im)
 d.rectangle((0,0,W,270),fill='#124a30');d.rectangle((0,270,W,280),fill='#d7bd71')
 txt(d,'مؤسسة فرحان',W-65,75,54,'white',True);txt(d,'مستند بيع / ملخص طلب غير ضريبي',W-65,155,33,'white');txt(d,p['id'],W-65,215,29,'#e2efdc')
 txt(d,'العميل: '+p['customer'],W-65,325,31,b=True);txt(d,'تاريخ الطلب: '+p['created'][:10],W-65,375,26);txt(d,'طريقة الدفع: '+p['method']+'  •  '+p['state'],W-65,425,27)
 d.rounded_rectangle((60,495,1180,565),12,fill='#e8f2e6');txt(d,'الصنف / الوحدة',1140,515,28,b=True,width=510);txt(d,'الكمية',575,515,25,b=True,width=140);txt(d,'السعر',375,515,25,b=True,width=160);txt(d,'الإجمالي',220,515,25,b=True,width=160)
 y=590
 for j,it in enumerate(chunk):
  if j%2==0:d.rectangle((60,y-8,1180,y+48),fill='#f5f8f3')
  txt(d,str(it['name'])+' / '+str(it['unit']),1140,y,27,width=530);txt(d,str(it['qty']),575,y,26,width=120);txt(d,money(it['price']),375,y,23,width=150);txt(d,money(it['price']*it['qty']),220,y,23,width=160);y+=58
 if i==len(chunks)-1:
  y=max(y+25,1380)
  txt(d,'مجموع المنتجات: '+money(p['subtotal']),1140,y,28);txt(d,'رسوم التوصيل: '+money(p['fee']),1140,y+48,28)
  d.rounded_rectangle((60,y+100,1180,y+180),12,fill='#124a30');txt(d,'الإجمالي: '+money(p['total']),1140,y+120,38,'white',True)
 d.line((60,1640,1180,1640),fill='#d7bd71',width=3);txt(d,'ليس فاتورة ضريبية معتمدة. حالة الدفع حسب سجل المؤسسة.',1180,1662,24);txt(d,f'{i+1} / {len(chunks)}',1180,1705,22)
 pages.append(im)
b=io.BytesIO();pages[0].save(b,'PDF',save_all=True,append_images=pages[1:],resolution=150,quality=88);sys.stdout.buffer.write(b.getvalue())
