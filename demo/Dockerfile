# Online demo of HMS: the client, the API and MySQL 8 in one container, with sample data only.
# The data is created again at every start, so nothing entered in the demo is kept.
# NOT for a hospital: use the server installation for real patients.
FROM node:22-bookworm-slim AS build
WORKDIR /hms
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev
COPY client/package.json client/package-lock.json client/
RUN cd client && npm ci
COPY client client
RUN cd client && VITE_DEMO=true npm run build
COPY server server
COPY database database
COPY demo demo

FROM ubuntu:24.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends mysql-server-core-8.0 libstdc++6 \
 && useradd --system --user-group --no-create-home mysql
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /hms
COPY --from=build /hms/server server
COPY --from=build /hms/database database
COPY --from=build /hms/demo demo
COPY --from=build /hms/client/dist client/dist
RUN mkdir -p /data /hms/server/uploads \
 && chown mysql:mysql /data /hms/server/uploads
USER mysql
# Preparing the empty database here makes each start faster.
RUN mysqld --defaults-file=/hms/demo/mysql.cnf --initialize-insecure
ENV NODE_ENV=production PORT=10000 SERVE_CLIENT=true COOKIE_SECURE=true TRUST_PROXY=1
EXPOSE 10000
CMD ["bash", "demo/start.sh"]
