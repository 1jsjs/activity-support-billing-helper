# 활동지원 결제 도우미 MCP 서버 (Be My Agent 플랫폼 Git 소스 빌드용)
# 12-10: 플랫폼 취약점 검사가 Debian(slim)의 zlib1g CVE-2023-45853(Critical)로 반려 → Alpine으로 바꾸고,
# 실행 이미지에서는 npm·corepack을 지워 쓰지 않는 패키지가 검사에 걸리지 않게 한다.
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

FROM node:24-alpine
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
ENV NODE_ENV=production PORT=8000
EXPOSE 8000
USER node
CMD ["node", "src/node.ts"]
