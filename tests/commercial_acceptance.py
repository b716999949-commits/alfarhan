"""Commercial acceptance tests. Run ONLY against the isolated CI container."""
import base64, http.cookiejar, json, secrets, urllib.request, urllib.error, os
origin="http://127.0.0.1:18080"
assert os.environ.get("FARHAN_ISOLATED_TEST")=="1", "Refusing to run on production"
def client():
    return urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def call(c, path, data=None, expected=200, headers=None, raw=False, method=None):
    h={"Origin":origin,"Sec-Fetch-Site":"same-origin"}
    if data is not None: h["Content-Type"]="application/json"
    h.update(headers or {})
    payload=None if data is None else json.dumps(data).encode()
    req=urllib.request.Request(origin+path,data=payload,headers=h,method=method)
    try:
        with c.open(req,timeout=20) as r:
            status=r.status; rh=r.headers; body=r.read()
    except urllib.error.HTTPError as e:
        status=e.code; rh=e.headers; body=e.read()
    assert status==expected, (path,status,expected,body[:300])
    if raw: return body,rh
    return json.loads(body)
a,c,other=client(),client(),client()
api=lambda c,p,*args,**kw: call(c,"/api/"+p,*args,**kw)
for p in ["/","/admin","/account","/manifest.webmanifest","/sw.js"]:
    body,h=call(c,p,raw=True)
    assert body and h.get("X-Content-Type-Options")=="nosniff",p
assert api(c,"healthz")["ok"]
assert isinstance(api(c,"products"),list)
assert isinstance(api(c,"categories"),list)
for p in ["admin/orders","admin/pay20","admin/v39/summary","admin/v38/queue","admin/v28/categories","admin/v32/security","admin/v21/customers"]:
    api(c,p,expected=401)
api(a,"admin/v22/login",{"email":"test-admin@example.invalid","password":"test-only-password-123"})
for p in ["admin/v39/summary","admin/v38/queue","admin/pay20","admin/v21/customers","admin/v22/report?period=month","admin/v28/categories","admin/v32/security"]:
    api(a,p)
api(c,"register",{"email":"commercial-customer@example.invalid","name":"CI Customer","password":"ci-customer-password-123"},expected=201)
api(other,"register",{"email":"commercial-other@example.invalid","name":"CI Other","password":"ci-other-password-123"},expected=201)
api(c,"admin/products",{},expected=401)
api(a,"admin/products",{},expected=403,headers={"Origin":"https://invalid.example","Sec-Fetch-Site":"cross-site"})
api(a,"admin/products",{},expected=415,headers={"Content-Type":"text/plain"})
api(a,"admin/products",[],expected=400)
api(a,"admin/products",{"name":"Invalid","cat":"fruit","price":-5,"unit":"kg","qty":1},expected=400)
product=api(a,"admin/products",{"name":"CI Product","cat":"fruit","price":12.5,"unit":"kg","qty":10,"sample":False})
pid=product["id"]
def stock(): return next(p["qty"] for p in api(c,"products") if p["id"]==pid)
assert stock()==10
token=secrets.token_hex(32)
request={"token":token,"name":"CI Customer","phone":"0500000000","address":"CI isolated address","items":[{"id":pid,"qty":2,"price":0}]}
q=api(c,"quick/request",request,expected=201)
assert q["subtotal"]==25 and stock()==10
assert api(c,"quick/request",request)["id"]==q["id"]
assert api(other,"quick/status",{"tokens":[secrets.token_hex(32)]})==[]
quote=api(a,"admin/quick/quote",{"id":q["id"],"fee":5})
assert quote["total"]==30
api(c,"quick/accept",{"token":token,"updated":quote["updated"],"total":1},expected=409)
accepted=api(c,"quick/accept",{"token":token,"updated":quote["updated"],"total":30})
oid=accepted["orderId"]
assert oid and stock()==8
assert api(c,"quick/accept",{"token":token,"updated":quote["updated"],"total":30})["orderId"]==oid
assert stock()==8
api(other,"pay20/view",{"id":oid},expected=404)
api(other,"pay20/view",{"token":secrets.token_hex(32)},expected=404)
assert api(c,"pay20/view",{"token":token})["total"]==30
# Synthetic checksum-valid IBAN; no external payment service or real bank account is used.
bban="00000000000000000000"
iban="SA"+str(98-int(bban+"281000")%97).zfill(2)+bban
api(a,"admin/pay20/settings",{"cash":True,"bank":True,"bankName":"CI Bank","accountName":"CI Only","iban":iban,"gateway":False})
api(c,"pay20/method",{"token":token,"method":"bank"})
api(a,"admin/status",{"id":oid,"status":"preparing"},expected=409)
api(c,"pay20/receipt",{"token":token,"image":"data:image/png;base64,AAAA"},expected=400)
png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jQ1sAAAAASUVORK5CYII="
r=api(c,"pay20/receipt",{"token":token,"image":"data:image/png;base64,"+png})
assert r["state"]=="review"
api(a,"admin/pay20/update",{"id":oid,"action":"paid","amount":1,"reference":"CI-ONLY"},expected=409)
api(a,"admin/pay20/update",{"id":oid,"action":"paid","amount":30,"reference":"CI-ONLY"})
assert api(c,"pay20/view",{"token":token})["state"]=="paid"
api(a,"admin/pay20/update",{"id":oid,"action":"paid","amount":30,"reference":"CI-ONLY"},expected=409)
pdf,h=api(c,"pay20/pdf",{"token":token},raw=True)
assert pdf.startswith(b"%PDF") and "application/pdf" in h.get("Content-Type","")
for state in ["preparing","ready"]:
    api(a,"admin/status",{"id":oid,"status":state})
api(a,"admin/status",{"id":oid,"status":"completed"},expected=409)
api(a,"admin/v38/dispatch",{"id":oid,"checked":[]},expected=400)
api(a,"admin/v38/dispatch",{"id":oid,"checked":[0]})
api(a,"admin/status",{"id":oid,"status":"completed"})
assert api(c,"pay20/view",{"token":token})["orderStatus"]=="completed"
# Another independent order, cancel and verify inventory restoration.
token2=secrets.token_hex(32)
q2=api(c,"quick/request",{**request,"token":token2},expected=201)
q2=api(a,"admin/quick/quote",{"id":q2["id"],"fee":0})
o2=api(c,"quick/accept",{"token":token2,"updated":q2["updated"],"total":25})["orderId"]
assert stock()==6
api(a,"admin/status",{"id":o2,"status":"cancelled"})
assert stock()==8
api(a,"admin/status",{"id":o2,"status":"cancelled"},expected=409)
assert stock()==8
print("PASS: commercial flow, pricing, stock, idempotency, bank receipt, payment validation, invoice, dispatch, cancellation, isolation")
