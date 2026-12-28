# Build context is the repository root.
FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /srv/portal
COPY portal/package*.json ./
RUN npm install --omit=dev
COPY portal ./
COPY shared /srv/shared
RUN mkdir -p /srv/reports && chown pwuser /srv/reports
USER pwuser
CMD ["npm", "start"]
