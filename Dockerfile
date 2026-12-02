FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY ultra-package.json package.json
RUN npm install --no-audit --no-fund
COPY ultra.tsx ./
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv libgomp1 ca-certificates fonts-dejavu-core libraqm0 libfribidi0 && rm -rf /var/lib/apt/lists/*
COPY ultra-requirements.txt ./
RUN python3 -m venv /opt/ultra && /opt/ultra/bin/pip install --no-cache-dir -r ultra-requirements.txt
COPY package.json server.mjs catalog.mjs products.json integrate-catalog.mjs upgrade-v12.mjs upgrade-v16.mjs upgrade-ultra.mjs upgrade-commerce.mjs upgrade-quick.mjs upgrade-payment.mjs payment-server.txt payment-routes.txt payment-ui.js payment_invoice.py ultra_service.py ultra-start.sh ./
COPY upgrade-v22-runtime.mjs v22-admin-ui.js ./
COPY upgrade-v23-runtime.mjs v23-dashboard.js ./
COPY upgrade-v24-runtime.mjs ./
COPY upgrade-v25-runtime.mjs ./
COPY upgrade-v26-runtime.mjs ./
COPY upgrade-v27-runtime.mjs ./
COPY upgrade-v28-runtime.mjs ./
COPY upgrade-v29-runtime.mjs ./
COPY upgrade-v30-runtime.mjs ./
COPY upgrade-security.mjs backup-local.mjs upgrade-v32.mjs backup-v32.mjs upgrade-v33-runtime.mjs upgrade-v38-runtime.mjs upgrade-v39-runtime.mjs upgrade-v40-runtime.mjs upgrade-v41-runtime.mjs upgrade-v54-runtime.mjs upgrade-v55-runtime.mjs upgrade-v56-runtime.mjs design-reference-v52.html ./
COPY index.html admin.html account.html manifest.webmanifest sw.js icon.svg icon-192.png icon-512.png common.js app.css motion.css offline.html ./public/
COPY AF-*.webp ./public/catalog-images/
COPY --from=frontend /build/ultra.js ./public/ultra.js
COPY --from=frontend /build/node_modules/ws ./node_modules/ws
RUN node integrate-catalog.mjs && node upgrade-v12.mjs && node upgrade-v16.mjs && node upgrade-ultra.mjs && node upgrade-commerce.mjs && node upgrade-quick.mjs && node upgrade-payment.mjs && node upgrade-v22-runtime.mjs && node upgrade-v23-runtime.mjs && node upgrade-v24-runtime.mjs && node upgrade-v25-runtime.mjs && node upgrade-v26-runtime.mjs && node upgrade-v27-runtime.mjs && node upgrade-v28-runtime.mjs && node upgrade-v29-runtime.mjs && node upgrade-v30-runtime.mjs && node upgrade-v32.mjs && node upgrade-v33-runtime.mjs && node upgrade-v38-runtime.mjs && node upgrade-v39-runtime.mjs && node upgrade-v40-runtime.mjs && node --check upgrade-v41-runtime.mjs && node upgrade-v41-runtime.mjs && node upgrade-v54-runtime.mjs && node upgrade-v55-runtime.mjs && node upgrade-v56-runtime.mjs && node upgrade-security.mjs && node --check server.mjs
RUN /opt/ultra/bin/python -c "from PIL import features; assert features.check('raqm'), 'Arabic invoice shaping unavailable'" && printf '%s' '{"id":"CI-PDF","customer":"عميل تجريبي","created":"2026-12-02","method":"تحويل بنكي","state":"مدفوع","items":[{"name":"تفاح","unit":"كيلو","qty":2,"price":12.5}],"subtotal":25,"fee":5,"total":30}' | /opt/ultra/bin/python payment_invoice.py > /tmp/ci-invoice.pdf && /opt/ultra/bin/python -c "from pathlib import Path; p=Path('/tmp/ci-invoice.pdf'); assert p.read_bytes().startswith(b'%PDF'); p.unlink()"
ENV NODE_ENV=production DATA_DIR=/data PORT=3000 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 3000
CMD ["bash","ultra-start.sh"]
