"""
Shree Yantra Astrology — automated deploy to Hostinger VPS
Uploads backend code + admin panel + uploads, runs server-setup.sh.

Usage:
  python deploy_to_server.py <ssh-password> [--with-uploads]
"""
import sys, os, time, paramiko

HOST = "187.126.118.172"
USER = "root"
HERE = os.path.dirname(os.path.abspath(__file__))

BACKEND_TAR = os.path.join(HERE, "backend-code.tar")
UPLOADS_TAR = os.path.join(HERE, "uploads.tar")
ENV_FILE    = os.path.join(HERE, "env.production")
SETUP_SH    = os.path.join(HERE, "server-setup.sh")


def run(ssh, cmd, timeout=3600):
    print(f"\n$ {cmd}")
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=timeout, get_pty=True)
    for line in iter(stdout.readline, ""):
        print("   " + line.rstrip())
    code = stdout.channel.recv_exit_status()
    if code != 0:
        raise RuntimeError(f"Command failed ({code}): {cmd}")
    return code


def sftp_upload(sftp, local, remote, label):
    size = os.path.getsize(local)
    print(f"⬆  uploading {label} ({size/1024/1024:.0f} MB) ...")
    t0 = time.time()
    last = [0]

    def cb(done, total):
        pct = int(done * 100 / total)
        if pct >= last[0] + 10:
            last[0] = pct
            speed = done / 1024 / 1024 / max(time.time() - t0, 1)
            print(f"    {pct}%  ({speed:.1f} MB/s)")

    sftp.put(local, remote, callback=cb)
    print(f"    done in {time.time()-t0:.0f}s")


def main():
    if len(sys.argv) < 2:
        sys.exit("usage: python deploy_to_server.py <ssh-password> [--with-uploads]")
    password = sys.argv[1]
    with_uploads = "--with-uploads" in sys.argv

    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    print(f"🔌 connecting {USER}@{HOST} ...")
    ssh.connect(HOST, username=USER, password=password, timeout=30)
    print("✅ connected")
    sftp = ssh.open_sftp()

    try:
        run(ssh, "mkdir -p /root/deploy")

        # 1) environment + setup script
        sftp_upload(sftp, ENV_FILE, "/root/deploy/env.production", "env.production")
        sftp_upload(sftp, SETUP_SH, "/root/deploy/server-setup.sh", "server-setup.sh")

        # 2) backend code (incl. freshly built admin panel in public/admin)
        sftp_upload(sftp, BACKEND_TAR, "/root/deploy/backend-code.tar", "backend-code.tar")
        run(ssh, "cd /root/deploy && tar -xf backend-code.tar")

        # 3) uploads (1.1 GB audio) — optional, can be done later
        if with_uploads:
            sftp_upload(sftp, UPLOADS_TAR, "/root/deploy/uploads.tar", "uploads.tar (1.1 GB)")

        # 4) run the one-shot server setup
        run(ssh, "bash /root/deploy/server-setup.sh", timeout=7200)

        # 5) verify
        run(ssh, "sleep 3 && curl -s -m 10 http://127.0.0.1:4000/api/health && echo '' && pm2 ls")
    finally:
        sftp.close()
        ssh.close()

    print("\n🎉 DEPLOY COMPLETE — backend + admin panel are live (HTTP).")
    print("   Next: add DNS A record 'api' -> 187.126.118.172, then run certbot for HTTPS.")


if __name__ == "__main__":
    main()
