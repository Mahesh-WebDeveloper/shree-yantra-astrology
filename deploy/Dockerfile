FROM node:22-bookworm-slim AS admin
WORKDIR /build
COPY admin/package*.json ./
RUN npm ci --no-audit --no-fund
COPY admin/ ./
RUN npm run build

FROM node:22-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production PYTHONDONTWRITEBYTECODE=1 PALM_LANDMARK_PYTHON=/opt/palm/bin/python
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv libgl1 libegl1 libglib2.0-0 libgomp1 libsndfile1 ca-certificates && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/palm && /opt/palm/bin/pip install --no-cache-dir mediapipe==0.10.32 opencv-contrib-python==4.11.0.86 numpy==1.26.4 \
 && /opt/palm/bin/python -c 'import cv2, mediapipe, numpy'
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && node -e "require('sharp')" && npm cache clean --force
COPY backend/server.js ./
COPY backend/src/ ./src/
COPY backend/scripts/palm_orientation.py ./scripts/
COPY backend/public/*.html ./public/
COPY --from=admin /build/dist/ ./public/admin/
RUN install -d -o node -g node /app/uploads
USER node
CMD ["node","server.js"]
