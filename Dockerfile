FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs catalog.mjs products.json integrate-catalog.mjs upgrade-v12.mjs upgrade-v16.mjs ./
COPY index.html admin.html account.html manifest.webmanifest sw.js icon.svg icon-192.png icon-512.png common.js app.css motion.css offline.html ./public/
COPY AF-*.webp ./public/catalog-images/
RUN node integrate-catalog.mjs && node upgrade-v12.mjs && node upgrade-v16.mjs && node --check server.mjs
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
EXPOSE 3000
CMD ["node","server.mjs"]
