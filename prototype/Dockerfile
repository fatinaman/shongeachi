# Production image: builds the page, then runs `npm start` with only the runtime packages.
# docker build -t shongeachi prototype && docker run -p 4173:4173 --env-file prototype/.env.production shongeachi

FROM node:26-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm test

FROM node:26-slim
ENV NODE_ENV=production PORT=4173
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/data ./src/data
COPY src/lib ./src/lib
COPY src/i18n/lang.ts ./src/i18n/lang.ts
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server/index.ts"]
