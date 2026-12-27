FROM mirror.gcr.io/library/node:22-slim AS search
WORKDIR /w
COPY search/package.json search/package-lock.json search/
RUN cd search && npm ci --no-audit --no-fund
COPY search/build.mjs search/
COPY nginx.conf ./
COPY site/ ./site/
# отложенные публикации: включаются в образ, только когда наступила их дата (tools/scheduled.mjs)
COPY tools/scheduled.mjs tools/
COPY scheduled/ ./scheduled/
RUN node tools/scheduled.mjs nginx.conf site scheduled
COPY tools/preview.mjs tools/
RUN node tools/preview.mjs
RUN node search/build.mjs nginx.conf site /w/pagefind

FROM mirror.gcr.io/library/nginx:alpine
COPY --from=search /w/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=search /w/site/ /usr/share/nginx/html/
COPY --from=search /w/pagefind /usr/share/nginx/html/pagefind
