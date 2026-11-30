# Shree Yantra VPS operations

## Live deployment

Nginx serves the public API domain through `/etc/nginx/sites-available/shree-yantra-api`. The production container is `shree-api-live` on port 4000. Use `/srv/shree-yantra/current/compose.live.yaml` to access the active release. The `current` symlink points to a release directory named by deployment date and image ID prefix. Before a new deployment, record the running image ID and verify `/api/health` reports a connected database. Only one API process should own the payment renewal scheduler.

MongoDB runs on host loopback and stores its files in `/var/lib/mongodb/`. The container reads secrets from `/etc/shree-yantra/` and the palm model from `/srv/shree-yantra/models/`. Docker, Nginx and daily backups share `/srv/shree-yantra/shared/uploads/`. Nginx serves admin static files from `/srv/shree-yantra/shared/admin-assets/`. Audio review copies are under `/srv/shree-yantra/staging/audio-review/`. Treat the shared directories as live data when cleaning old releases.

## Recovery

The previous PM2 deployment is archived in the encrypted ZIP on the deployment PC, under `A:/ShreeYantra-Backups/Legacy-PM2-20261130/`. The accompanying recovery guide explains how to unlock and restore it. Stage and validate the recovered runtime before stopping Docker. Preserve current database and uploads when rolling back application code.

## Backups and recovery

MongoDB authorization is enabled. The API uses the application database read/write account. The systemd backup uses a separate read-only account configured in `/etc/shree-yantra/mongodb/dump.yml`. On a replacement host, provision the database users and protected credentials before starting the app and backup job. SSH administration uses public keys. Public HTTP redirects to HTTPS, except for certificate challenges. Nginx blocks direct access to support attachments.

The systemd timer runs the supplied backup script daily. Check `systemctl list-timers shree-backup.timer` and `journalctl -u shree-backup.service`. Successful timestamped directories contain the database archive, uploads, Nginx configuration and protected runtime credentials. Unchanged upload files use hard links across daily snapshots. Protect the parent directory from other users. The Mongo dump and filesystem copies are taken sequentially while the application runs.

Use an empty isolated MongoDB instance for restore drills. Verify the gzip archive, restore with `mongorestore --gzip --archive=<archive> --stopOnError` against that instance, then compare collection counts and indexes. For recovery from loss of the VPS, copy encrypted backups to a separately controlled destination and test retrieval using its recovery credentials.

## Media and scaling

Publish optimized media under versioned URLs after listening and seeking on representative devices. Keep originals for rollback. Use the existing public audio URLs during migration. Keep support attachments and private backups separate from public CDN content. APK URLs may be in circulation even when newer builds exist.

Measure request latency, memory, errors and database queries at expected peak traffic before adding replicas. Separate the renewal scheduler, introduce shared rate-limiting and verify real-time event routing before balancing API workers. A second failure domain is required to survive the loss of the VPS itself.
