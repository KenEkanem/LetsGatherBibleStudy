# Build. The public address is needed at build time for canonical links and to trust the HTTPS proxy.
# It defaults to the live domain; another copy of the site passes its own with the SITE_URL build argument.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG SITE_URL=https://www.letsgatherbiblestudy.com
ENV SITE_URL=$SITE_URL
RUN test -n "$SITE_URL" || (echo "Set the SITE_URL build argument, for example https://www.letsgatherbiblestudy.com" && exit 1)
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# The admin account script runs from source using Node's built-in TypeScript support.
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/src/lib ./src/lib
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 4321
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:4321/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/server/entry.mjs"]
