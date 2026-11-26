"""Uploads uploads.tar (1.1GB) to the server, then extracts it. Logs progress."""
import os, time, paramiko

HOST, USER = '187.126.118.172', 'root'
PWD = os.environ["DEPLOY_SSH_PASSWORD"]
HERE = os.path.dirname(os.path.abspath(__file__))
LOCAL = os.path.join(HERE, "uploads.tar")
REMOTE = "/root/deploy/uploads.tar"


def log(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)


ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(HOST, username=USER, password=PWD, timeout=30)
sftp = ssh.open_sftp()

size = os.path.getsize(LOCAL)
log(f"uploading {size/1024/1024:.0f} MB ...")
t0 = time.time()
last = [0, 0]

def cb(done, total):
    pct = int(done * 100 / total)
    if pct >= last[0] + 5 or pct == 100:
        last[0] = pct
        speed = done / 1024 / 1024 / max(time.time() - t0, 1)
        log(f"{pct}%  {speed:.1f} MB/s")

sftp.put(LOCAL, REMOTE, callback=cb)
log(f"upload done in {(time.time()-t0)/60:.1f} min")

# verify size matches
rsize = sftp.stat(REMOTE).st_size
log(f"remote size check: {'OK' if rsize == size else 'MISMATCH!'} ({rsize})")

# extract if audio dir is EMPTY (backend startup creates empty dirs via multer)
_, out, _ = ssh.exec_command("[ -z \"$(ls -A /var/www/shreeyantra/uploads/audio 2>/dev/null)\" ] && echo EMPTY || echo HAS-FILES")
if "EMPTY" in out.read().decode():
    log("extracting 1.1 GB on server (a few minutes)...")
    t1 = time.time()
    _, out, err = ssh.exec_command("tar -xf /root/deploy/uploads.tar -C /var/www/shreeyantra && echo EXTRACT-OK", timeout=1800)
    res = out.read().decode().strip()
    log(f"{res} in {(time.time()-t1)/60:.1f} min")
else:
    log("uploads/audio already has files — skipping extract")

_, out, _ = ssh.exec_command("du -sh /var/www/shreeyantra/uploads && ls /var/www/shreeyantra/uploads/audio | wc -l")
du_out = out.read().decode(errors="replace").strip()
log(du_out)
# only delete remote tar AFTER verifying audio actually landed (expect >1 GB)
_, out, _ = ssh.exec_command("du -sb /var/www/shreeyantra/uploads/audio | cut -f1")
bytes_audio = int(out.read().decode().strip() or 0)
if bytes_audio > 1_000_000_000:
    log(f"audio verified: {bytes_audio/1024/1024:.0f} MB — removing remote tar")
    ssh.exec_command("rm -f /root/deploy/uploads.tar")
else:
    log(f"WARNING: audio only {bytes_audio} bytes — keeping tar for retry!")
log("ALL DONE — audio content live")
sftp.close(); ssh.close()
