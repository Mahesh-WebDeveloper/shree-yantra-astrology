#!/bin/bash
set -euo pipefail
umask 077
base=/var/backups/shree-yantra/daily
install -d -m 0700 "$base"
exec 9>"$base/.lock"
flock -n 9
stamp=$(date -u +%Y%m%dT%H%M%SZ)
stage=$(mktemp -d "$base/.partial.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
mongodump --config=/etc/shree-yantra/mongodb/dump.yml --db shree_yantra --gzip --archive="$stage/mongo.gz" --quiet
gzip -t "$stage/mongo.gz"
previous=$(find "$base" -maxdepth 1 -type d -name '20??????T??????Z' | sort | tail -1)
link=()
if [[ -n "$previous" ]]; then link=(--link-dest="$previous/uploads"); fi
rsync -a "${link[@]}" /srv/shree-yantra/shared/uploads/ "$stage/uploads/"
install -m 0600 /etc/shree-yantra/backend.env "$stage/backend.env"
install -m 0600 /etc/shree-yantra/firebase.json "$stage/firebase.json"
tar -C /etc -czf "$stage/nginx.tgz" nginx
(cd "$stage" && sha256sum mongo.gz nginx.tgz > SHA256SUMS)
mv -T "$stage" "$base/$stamp"
trap - EXIT
find "$base" -mindepth 1 -maxdepth 1 -type d -name '20??????T??????Z' -mtime +7 -exec rm -rf -- {} +
