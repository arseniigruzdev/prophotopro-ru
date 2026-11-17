FROM mirror.gcr.io/library/node:22-slim AS search
WORKDIR /w
COPY search/package.json search/package-lock.json search/
RUN cd search && npm ci --no-audit --no-fund
COPY search/build.mjs search/
COPY nginx.conf ./
COPY site/ ./site/
RUN node search/build.mjs nginx.conf site /w/pagefind

FROM mirror.gcr.io/library/nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY site/ /usr/share/nginx/html/
COPY --from=search /w/pagefind /usr/share/nginx/html/pagefind
