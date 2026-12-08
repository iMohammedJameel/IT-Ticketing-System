# Frontend image — multi-stage.
# © 2026 Mohammed Jameel — https://imohammedjameel.github.io/ (MIT, see LICENSE)
# Attribution labels on the runtime stage show up in `docker inspect`.
# Stage 1: build the static bundle with Vite.
# Stage 2: serve it with nginx.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund
COPY . .
# VITE_API_URL is set at build time — relative path so nginx can proxy /api to backend.
# Declared as ARGs so CI/builders can override (docker build --build-arg VITE_API_URL=…).
ARG VITE_API_URL=/api
ARG VITE_WS_URL=
ENV VITE_API_URL=${VITE_API_URL}
ENV VITE_WS_URL=${VITE_WS_URL}
RUN npm run build

FROM nginx:1.31-alpine AS runtime
# OCI image labels — author attribution visible via docker inspect
LABEL org.opencontainers.image.title="Jameel IT Help Desk — Frontend"
LABEL org.opencontainers.image.authors="Mohammed Jameel <https://imohammedjameel.github.io/>"
LABEL org.opencontainers.image.licenses="MIT"
LABEL org.opencontainers.image.vendor="Mohammed Jameel"
RUN apk update && apk upgrade --no-cache
# Replace default config with our SPA-aware one
COPY deploy/nginx/frontend.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
