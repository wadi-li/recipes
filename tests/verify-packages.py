"""Check package structure and integrity without installing anything."""
import hashlib
import io
import json
from pathlib import Path
import tarfile
import zipfile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
version = json.loads((root / "version.json").read_text(encoding="utf8"))
prefix = f"recipes-{version['version']}-build{version['build']}"


def ar_members(path):
    result = {}
    with path.open("rb") as f:
        assert f.read(8) == b"!<arch>\n"
        while header := f.read(60):
            assert len(header) == 60 and header[-2:] == b"`\n"
            name = header[:16].decode().strip().rstrip("/")
            size = int(header[48:58])
            result[name] = f.read(size)
            if size % 2:
                f.read(1)
    return result


def tar_read(data):
    return tarfile.open(fileobj=io.BytesIO(data), mode="r:gz")


for line in (dist / "SHA256SUMS.txt").read_text(encoding="utf8").splitlines():
    digest, name = line.split("  ", 1)
    assert hashlib.sha256((dist / name).read_bytes()).hexdigest() == digest, name

with zipfile.ZipFile(dist / f"{prefix}-android.apk") as apk:
    assert "AndroidManifest.xml" in apk.namelist()
    assert "assets/index.html" in apk.namelist()
    assert "assets/assets/recipes-data.js" in apk.namelist()
with zipfile.ZipFile(dist / f"{prefix}-windows.zip") as archive:
    assert "Recipes/Recipes.exe" in archive.namelist()
    assert "Recipes/site/index.html" in archive.namelist()
for suffix in ("linux.deb", "ubuntu-touch.click"):
    members = ar_members(dist / f"{prefix}-{suffix}")
    assert members["debian-binary"] == b"2.0\n"
    with tar_read(members["control.tar.gz"]) as control:
        assert "./control" in control.getnames()
        if suffix.endswith("click"):
            manifest = json.load(control.extractfile("./manifest"))
            assert manifest["framework"] == "ubuntu-sdk-20.04"
            assert members["_click-binary"] == b"0.4\n"
    with tar_read(members["data.tar.gz"]) as data:
        expected = "./site/index.html" if suffix.endswith("click") else "./opt/recipes/site/index.html"
        assert expected in data.getnames()
with tarfile.open(dist / f"{prefix}-linux.tar.gz") as archive:
    assert "recipes/site/index.html" in archive.getnames()
    assert archive.getmember("recipes/recipes").mode & 0o111
print("Пакеты и контрольные суммы проверены.")
