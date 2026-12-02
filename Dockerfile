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
# V63 direct source. Historical upgrade scripts are never executed in production.
COPY package.json products.json payment_invoice.py ultra_service.py ultra-start.sh backup-local.mjs backup-v32.mjs ./
COPY clean-core/server.mjs clean-core/catalog.mjs ./
COPY clean-core/public/ ./public/
COPY icon-192.png icon-512.png ./public/
COPY AF-*.webp ./public/catalog-images/
COPY --from=frontend /build/ultra.js ./public/ultra.js
COPY --from=frontend /build/node_modules/ws ./node_modules/ws
RUN node --check server.mjs && test -f public/admin.html && test -f public/index.html
RUN /opt/ultra/bin/python -c "from PIL import features; assert features.check('raqm'), 'Arabic invoice shaping unavailable'" && printf '%s' '{"id":"CI-PDF","customer":"عميل تجريبي","created":"2026-12-02","method":"تحويل بنكي","state":"مدفوع","items":[{"name":"تفاح","unit":"كيلو","qty":2,"price":12.5}],"subtotal":25,"fee":5,"total":30}' | /opt/ultra/bin/python payment_invoice.py > /tmp/ci-invoice.pdf && /opt/ultra/bin/python -c "from pathlib import Path; p=Path('/tmp/ci-invoice.pdf'); assert p.read_bytes().startswith(b'%PDF'); p.unlink()"
ENV NODE_ENV=production DATA_DIR=/data PORT=3000 PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
EXPOSE 3000
CMD ["bash","ultra-start.sh"]
