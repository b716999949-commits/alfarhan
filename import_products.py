"""Import new draft products via the current Alfarhan admin API. Dry-run by default."""
import argparse, base64, getpass, json, re, unicodedata
from pathlib import Path
from urllib.request import Request, build_opener, HTTPCookieProcessor
from urllib.error import HTTPError
from http.cookiejar import CookieJar

ROOT=Path(__file__).resolve().parent
BASE='https://alfarhan-commerce-v4-production.up.railway.app'

def norm(s):
    s=unicodedata.normalize('NFKC',s or '').lower().translate(str.maketrans('أإآى','اااي'))
    return re.sub(r'[^\w]','', ''.join(c for c in s if not unicodedata.combining(c)))

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--apply',action='store_true',help='Sign in and create missing draft products')
    args=ap.parse_args()
    op=build_opener(HTTPCookieProcessor(CookieJar()))
    def api(path,data=None):
        b=None if data is None else json.dumps(data,ensure_ascii=False).encode()
        with op.open(Request(BASE+path,data=b,headers={'Content-Type':'application/json','Accept':'application/json'}),timeout=40) as r:
            return json.load(r)
    rows=json.loads((ROOT/'products.json').read_text(encoding='utf-8'))
    existing=api('/api/products')
    known_ids={p['id'] for p in existing}
    known_ar={norm(p['name']) for p in existing}
    known_en={norm(p.get('nameEn','')) for p in existing if p.get('nameEn')}
    plan=[]; skipped=[]
    for r in rows:
        if r['review_required'] or r['sku'] in known_ids or norm(r['name_ar']) in known_ar or norm(r['name_en']) in known_en:
            skipped.append(r); continue
        plan.append(r); known_ar.add(norm(r['name_ar'])); known_en.add(norm(r['name_en']))
    print(f'Existing products: {len(existing)} | new drafts: {len(plan)} | review or existing: {len(skipped)}')
    for r in plan: print('ADD',r['sku'],r['name_ar'])
    for r in skipped: print('SKIP',r['sku'],r['name_ar'])
    if not args.apply:
        print('Dry run only. To import missing drafts, use --apply.'); return
    if input('Create only new draft products? Type YES: ')!='YES': return
    user=api('/api/login',{'email':input('Admin email: '),'password':getpass.getpass('Admin password: ')})
    if user.get('role')!='admin': raise SystemExit('Administrator account required.')
    created=0
    for r in plan:
        image='data:image/webp;base64,'+base64.b64encode((ROOT/r['image']).read_bytes()).decode()
        payload=dict(id=r['sku'],name=r['name_ar'],nameEn=r['name_en'],cat='fruit' if r['category']=='fruits' else 'veg',unit='كيلو',qty=0,price=None,sample=True,image=image,description='من كتالوج مؤسسة فرحان؛ يحدد المسؤول السعر والوحدة والمخزون قبل إتاحته للبيع.',origin='',emoji='🌱')
        try: api('/api/admin/products',payload)
        except HTTPError as e:
            raise SystemExit(f'Import stopped after {created} successful requests; HTTP {e.code}. Rerun dry-run before retrying.')
        created+=1; print('CREATED',r['sku'],r['name_ar'])
    print(f'Created {created} drafts. Existing product records were not intentionally changed.')
if __name__=='__main__': main()
