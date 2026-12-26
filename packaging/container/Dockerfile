# Vein in a container: the node, and the console for people who control networks from a browser.
# packaging/container/build.sh builds it. compose.yaml beside this file runs both.
FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends iproute2 iputils-ping && rm -rf /var/lib/apt/lists/* \
  && useradd --system --uid 9798 --home-dir /var/lib/vein-console --shell /usr/sbin/nologin vein-console \
  && install -d -m 700 /var/lib/vein && install -d -m 700 -o 9798 -g 9798 /var/lib/vein-console && install -d /ui
ARG TARGETARCH
COPY vein-$TARGETARCH /usr/bin/vein
COPY entrypoint.sh /usr/bin/vein-entrypoint
COPY share/ /usr/share/vein/
COPY LICENSE THIRD-PARTY.md /usr/share/doc/vein/
LABEL org.opencontainers.image.licenses=MIT org.opencontainers.image.source=https://github.com/Nsttt/vein
# No VOLUME: each container would leave a nameless one behind. Mount /var/lib/vein, or /var/lib/vein-console for the console.
EXPOSE 9797/udp 9797/tcp 9798/tcp
# Healthy when each network in VEIN_JOIN is up and a heart answers. `docker inspect` shows what is missing.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 CMD ["vein-entrypoint", "health"]
ENTRYPOINT ["vein-entrypoint"]
CMD ["node"]
