FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
WORKDIR /opt/s1
# Populate only from clean npm ci --ignore-scripts with the pinned lock.
COPY --chown=node:node node_modules/ ./node_modules/
COPY --chown=node:node caller.cjs package.json package-lock.json ./
USER node
ENTRYPOINT ["node","caller.cjs"]
