"""Create the update descriptor for the exact Click artifact being published."""
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
info = json.loads((root / "version.json").read_text(encoding="utf8"))
if not isinstance(info["build"], int) or info["build"] < 1:
    raise ValueError("Invalid build")
import re
if not re.fullmatch(r"\d+\.\d+\.\d+", info["version"]):
    raise ValueError("Invalid version")
name = f"recipes-{info['version']}-build{info['build']}-ubuntu-touch.click"
package = root / "dist" / name
digest = hashlib.sha256(package.read_bytes()).hexdigest()
manifest = {**info, "sha256": digest}
(root / "dist/update.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf8")
print(f"v{info['version']}-build{info['build']}")
