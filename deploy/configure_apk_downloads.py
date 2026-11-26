"""Serve APK downloads with Android's MIME type and no stale browser cache."""
from pathlib import Path
from datetime import datetime
import subprocess

config = Path('/etc/nginx/sites-available/shree-backend')
original = config.read_text()
marker = '    location /uploads/ {'
block = '''    location ^~ /uploads/apk/ {
        alias /opt/shree-backend/uploads/apk/;
        types { application/vnd.android.package-archive apk; }
        default_type application/vnd.android.package-archive;
        add_header Content-Disposition "attachment";
        add_header Cache-Control "no-store";
        add_header X-Content-Type-Options "nosniff";
        autoindex off;
    }

'''
if 'location ^~ /uploads/apk/' not in original:
    assert original.count(marker) == 2, 'Unexpected nginx layout'
    backup = config.with_name(config.name + '.before-apk-' + datetime.now().strftime('%Y%m%d-%H%M%S'))
    backup.write_text(original)
    try:
        config.write_text(original.replace(marker, block + marker))
        subprocess.run(['nginx', '-t'], check=True)
        subprocess.run(['systemctl', 'reload', 'nginx'], check=True)
    except Exception:
        config.write_text(original)
        subprocess.run(['nginx', '-t'], check=True)
        subprocess.run(['systemctl', 'reload', 'nginx'], check=True)
        raise
print('APK download headers configured')
