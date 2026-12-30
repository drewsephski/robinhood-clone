FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-15 gosu openssl ca-certificates tini \
 && rm -rf /var/lib/apt/lists/* && useradd --system market
ENV PATH="/usr/lib/postgresql/15/bin:${PATH}"
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN npx --yes pnpm@10.33.2 install --prod --frozen-lockfile --ignore-scripts
COPY . .
EXPOSE 8080
ENTRYPOINT ["tini","--","bash","deploy/beta/start.sh"]
