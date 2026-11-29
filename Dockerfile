FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs catalog.mjs ./
COPY index.html admin.html account.html manifest.webmanifest sw.js icon.svg icon-192.png icon-512.png common.js app.css motion.css offline.html ./public/
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
EXPOSE 3000
CMD ["node","server.mjs"]FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs catalog.mjs ./
COPY public ./public
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
EXPOSE 3000
CMD ["node","server.mjs"]
