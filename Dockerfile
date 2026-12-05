FROM node:22-alpine

LABEL org.opencontainers.image.source="https://github.com/dubeychandan996/alertondown-cli"
LABEL org.opencontainers.image.description="Zero-dependency AlertOnDown CLI: 5-stage HTTP waterfalls, SSL/DNS/RBL diagnostics, Monitoring-as-Code sync & cron wrapper."
LABEL org.opencontainers.image.licenses="MIT"

WORKDIR /opt/alertondown
COPY package.json README.md LICENSE ./
COPY bin ./bin
COPY src ./src
RUN chmod +x /opt/alertondown/bin/alertondown.mjs

ENTRYPOINT ["node", "/opt/alertondown/bin/alertondown.mjs"]
CMD ["--help"]
