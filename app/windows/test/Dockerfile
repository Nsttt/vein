# Windows as far as Wine goes, with a screen that nobody sees. On an ARM machine Wine runs in box64, so this needs no other emulation.
# The box64 of Debian 13 crashes half the programs of .NET, so this makes a newer one.
FROM debian:13@sha256:db311a288aef4e4e0a3c2c1de9a948150774c7a16ac449fc117c899faff8902c AS box64
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git gcc g++ libc6-dev cmake make python3
RUN mkdir -p /out && if [ "$(dpkg --print-architecture)" = arm64 ]; then \
      git init -q /box64 && cd /box64 && git fetch -q --depth 1 https://github.com/ptitSeb/box64 2f130fab1d6e1a4ee8a71dc60cfdfcc839ad192a && git checkout -q FETCH_HEAD \
      && cmake -B build -DARM_DYNAREC=ON -DCMAKE_BUILD_TYPE=Release && make -C build -j"$(nproc)" && cp build/box64 /out/; fi

FROM debian:13@sha256:db311a288aef4e4e0a3c2c1de9a948150774c7a16ac449fc117c899faff8902c
RUN dpkg --add-architecture amd64 && apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl fonts-dejavu-core fonts-liberation fonts-wine imagemagick iproute2 xvfb xz-utils \
      libxcomposite1 libxcursor1 libxfixes3 libxi6 libxinerama1 libxrandr2 libxrender1 \
      libwine:amd64 wine64:amd64 \
 && rm -rf /var/lib/apt/lists/*
# The .NET of Wine, in the version that this Wine asks for.
RUN curl -sSfL https://dl.winehq.org/wine/wine-mono/9.4.0/wine-mono-9.4.0-x86.tar.xz -o /tmp/mono.tar.xz \
 && echo 'fd772219aacf46b825fa891a647af4a9ddf8439320101c231918b2037bf13858  /tmp/mono.tar.xz' | sha256sum -c - \
 && mkdir -p /usr/share/wine/mono && tar -C /usr/share/wine/mono -xf /tmp/mono.tar.xz && rm /tmp/mono.tar.xz
COPY --from=box64 /out/ /usr/local/bin/
ENV WINEPREFIX=/root/wine WINEARCH=win64 WINEDEBUG=-all WINEDLLOVERRIDES=winedbg.exe=d BOX64_LOG=0 BOX64_NOBANNER=1 DISPLAY=:9
# Wine starts the file beside it, and Debian has a script there, which box64 cannot take over from.
RUN mv /usr/lib/wine/wineserver64 /usr/lib/wine/wineserver \
 && printf '#!/bin/sh\nexec %s /usr/lib/wine/wine64 "$@"\n' "$(command -v box64)" >/usr/local/bin/wine && chmod 755 /usr/local/bin/wine \
 && wine wineboot -i && for i in $(seq 60); do [ -f /root/wine/system.reg ] && break; sleep 1; done; [ -f /root/wine/system.reg ]
