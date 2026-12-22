FROM node:24-bookworm-slim AS frontend
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci --include=dev
COPY client/ ./
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY --from=frontend /app/client/package.json /app/client/package.json
COPY --from=frontend /app/client/src/utils /app/client/src/utils
COPY --from=frontend /app/client/dist /app/client/dist
ENV NODE_ENV=production PORT=5000
USER node
EXPOSE 5000
CMD ["node", "src/index.js"]
