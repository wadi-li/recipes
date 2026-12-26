"""Build portable desktop archives, Debian and Ubuntu Touch Click packages."""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
INFO = json.loads((ROOT / "version.json").read_text(encoding="utf8"))
VERSION = INFO["version"]
BUILD = INFO["build"]
DIST = ROOT / "dist"
NAME = f"recipes-{VERSION}-build{BUILD}"


def ar_file(path, members):
    with path.open("wb") as out:
        out.write(b"!<arch>\n")
        for name, data in members:
            label = (name + "/").ljust(16)
            header = f"{label}{0:<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}\x60\n"
            out.write(header.encode("ascii"))
            out.write(data)
            if len(data) % 2:
                out.write(b"\n")


def tar_bytes(folder, executable=()):
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        def fix(info):
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            info.mode = 0o755 if info.isdir() else 0o644
            if info.name.removeprefix("./") in executable:
                info.mode = 0o755
            return info
        tar.add(folder, arcname="./", filter=fix)
    return buffer.getvalue()


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf8", newline="\n")


def copy_site(destination):
    shutil.copytree(DIST / "build" / "site", destination)


def click_package(work):
    data = work / "click-data"
    control = work / "click-control"
    data.mkdir()
    control.mkdir()
    for file in (ROOT / "ubuntu-touch").iterdir():
        shutil.copy2(file, data / file.name)
    shutil.copy2(ROOT / "assets/app-icon.svg", data / "app-icon.svg")
    copy_site(data / "site")
    manifest = {
        "name": "recipes.wadili", "title": "❧ Книга рецептов ❧", "version": f"{VERSION}.{BUILD}",
        "architecture": "all", "framework": "ubuntu-sdk-20.04",
        "description": "Локальная кулинарная библиотека",
        "maintainer": "wadi-li <maintainer@example.org>",
        "hooks": {"recipes": {"desktop": "recipes.desktop", "apparmor": "apparmor.json"}}
    }
    size = str(sum(p.stat().st_size for p in data.rglob("*") if p.is_file()) // 1024 + 1)
    manifest["installed-size"] = size
    write(control / "manifest", json.dumps(manifest, ensure_ascii=False, indent=2))
    write(control / "control", f"Package: recipes.wadili\nVersion: {VERSION}.{BUILD}\nClick-Version: 0.4\nArchitecture: all\nMaintainer: {manifest['maintainer']}\nInstalled-Size: {size}\nDescription: Recipes\n")
    write(control / "preinst", "#! /bin/sh\necho \"Click packages may not be installed directly using dpkg.\"\necho \"Use 'click install' instead.\"\nexit 1\n")
    sums = []
    for p in sorted(data.rglob("*")):
        if p.is_file():
            sums.append(hashlib.md5(p.read_bytes()).hexdigest() + "  " + p.relative_to(data).as_posix())
    write(control / "md5sums", "\n".join(sums) + "\n")
    ar_file(DIST / f"{NAME}-ubuntu-touch.click", [
        ("debian-binary", b"2.0\n"), ("_click-binary", b"0.4\n"),
        ("control.tar.gz", tar_bytes(control, ("preinst",))),
        ("data.tar.gz", tar_bytes(data))
    ])


def deb_package(work):
    root = work / "deb-root"
    control = work / "deb-control"
    root.mkdir()
    control.mkdir()
    copy_site(root / "opt/recipes/site")
    write(root / "opt/recipes/recipes", (ROOT / "desktop/recipes").read_text(encoding="utf8"))
    app = root / "usr/share/applications/recipes.desktop"
    app.parent.mkdir(parents=True)
    shutil.copy2(ROOT / "desktop/recipes.desktop", app)
    icon = root / "usr/share/icons/hicolor/scalable/apps/recipes.svg"
    icon.parent.mkdir(parents=True)
    shutil.copy2(ROOT / "assets/app-icon.svg", icon)
    write(control / "control", f"Package: recipes-library\nVersion: {VERSION}-{BUILD}\nArchitecture: all\nMaintainer: wadi-li <maintainer@example.org>\nDepends: xdg-utils\nDescription: Offline recipes library\n")
    ar_file(DIST / f"{NAME}-linux.deb", [
        ("debian-binary", b"2.0\n"), ("control.tar.gz", tar_bytes(control)),
        ("data.tar.gz", tar_bytes(root, ("opt/recipes/recipes",)))
    ])


def desktops(work, csc):
    portable = work / "portable"
    portable.mkdir()
    copy_site(portable / "site")
    write(portable / "recipes", '#!/bin/sh\nDIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\nexec xdg-open "$DIR/site/index.html"\n')
    with tarfile.open(DIST / f"{NAME}-linux.tar.gz", "w:gz") as tar:
        tar.add(portable, arcname="recipes", filter=lambda i: executable_mode(i, "recipes/recipes"))
    if csc:
        exe = portable / "Recipes.exe"
        subprocess.run([str(csc), "/nologo", "/codepage:65001", "/target:winexe", "/reference:System.Windows.Forms.dll",
                        f"/out:{exe}", str(ROOT / "desktop/launch.cs")], check=True)
        write(portable / "README.txt", "Рецепты\nЗапустите Recipes.exe. Папка site должна находиться рядом.\nТребуется браузер по умолчанию. Интернет не нужен.\n")
        with zipfile.ZipFile(DIST / f"{NAME}-windows.zip", "w", zipfile.ZIP_DEFLATED) as z:
            for p in sorted(portable.rglob("*")):
                if p.is_file() and p.name != "recipes":
                    z.write(p, "Recipes/" + p.relative_to(portable).as_posix())


def executable_mode(info, name):
    info.mode = 0o755 if info.isdir() or info.name == name else 0o644
    return info


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csc", default=os.environ.get("CSC"))
    parser.add_argument("--apk", type=Path)
    args = parser.parse_args()
    DIST.mkdir(exist_ok=True)
    subprocess.run([os.sys.executable, str(ROOT / "tools/stage-site.py"),
                    "--output", "dist/build/site"], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        work = Path(tmp)
        click_package(work)
        deb_package(work)
        desktops(work, args.csc)
    if args.apk:
        shutil.copy2(args.apk, DIST / f"{NAME}-android.apk")
    artifacts = sorted(p for p in DIST.iterdir() if p.is_file() and p.name.startswith(NAME))
    write(DIST / "SHA256SUMS.txt", "\n".join(
        hashlib.sha256(p.read_bytes()).hexdigest() + "  " + p.name for p in artifacts) + "\n")
    for p in artifacts:
        print(p.name, p.stat().st_size)


if __name__ == "__main__":
    main()
