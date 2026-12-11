#!/bin/sh
# Offline runtime smoke test of an already built candidate image.
# No host network, external credentials, mounts, port publishing or live searches.
set -eu
image="${1:?usage: offline-beta-smoke.sh IMAGE}"
name="uu-offline-smoke-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT
docker image inspect "$image" >/dev/null
docker run -d --pull=never --network none --name "$name" --memory 768m --pids-limit 128 "$image" >/dev/null
test "$(docker inspect -f '{{.HostConfig.NetworkMode}}' "$name")" = none
test "$(docker inspect -f '{{len .Mounts}}' "$name")" = 0
test "$(docker inspect -f '{{len .HostConfig.PortBindings}}' "$name")" = 0
ready=0
for i in $(seq 1 30); do
  if docker exec "$name" node -e '
    fetch("http://127.0.0.1:1337/health",{signal:AbortSignal.timeout(2000)})
      .then(async r=>{const h=await r.json();
        if(!r.ok||h.status!=="ok"||h.indexers!==0||h.syncedIndexers!==0||h.easynewsEnabled!==false)process.exit(1);
        console.log(JSON.stringify(h));})
      .catch(()=>process.exit(1))' 2>/dev/null; then
    ready=1
    break
  fi
  sleep 2
done
test "$ready" = 1
docker exec "$name" node -e '
  fetch("http://127.0.0.1:1337/",{signal:AbortSignal.timeout(5000)})
    .then(async r=>{if(!r.ok||!r.headers.get("content-type")?.includes("text/html")||!(await r.text()).includes("<html"))process.exit(1);
      console.log("PASS: WebUI HTML served");})
    .catch(()=>process.exit(1))'
echo "PASS: no-network runtime; no configured indexers; no mounts or published ports"
