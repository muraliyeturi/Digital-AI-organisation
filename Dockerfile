# ---- build: install, test, build the React app into server/public ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY . .
RUN npm test && npm run build

# ---- runtime: production deps only, non-root ----
FROM node:22-alpine
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev --workspace=server && npm cache clean --force
COPY --from=build /app/server/src server/src
COPY --from=build /app/server/public server/public
RUN mkdir -p server/data && chown -R node:node server/data
USER node
WORKDIR /app/server
VOLUME /app/server/data
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:4000/api/health || exit 1
CMD ["node", "src/index.js"]
