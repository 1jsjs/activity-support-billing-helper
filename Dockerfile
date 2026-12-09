# 활동지원 결제 도우미 MCP 서버 (Be My Agent 플랫폼 Git 소스 빌드용)
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src
ENV NODE_ENV=production PORT=8000
EXPOSE 8000
USER node
CMD ["node", "src/node.ts"]
