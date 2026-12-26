"""Copy the complete static library into a build directory."""
import argparse
import json
from pathlib import Path
import shutil
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SECTIONS = ("diets", "hot", "menu", "office", "recipe", "salads", "soups", "sous-vide", "tourism")


def stage(output):
    output = Path(output).resolve()
    if ROOT not in output.parents or output == ROOT:
        raise ValueError("Output must be inside the project build directory")
    if not any(part in ("build", "dist") for part in output.relative_to(ROOT).parts):
        raise ValueError("Output must be under build or dist")
    info = json.loads((ROOT / "version.json").read_text(encoding="utf8"))
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        site = Path(tmp) / "site"
        site.mkdir()
        shutil.copy2(ROOT / "index.html", site / "index.html")
        for folder in ("assets", *SECTIONS):
            shutil.copytree(ROOT / folder, site / folder)
        for html in site.rglob("*.html"):
            relative = "../" * (len(html.relative_to(site).parts) - 1)
            text = html.read_text(encoding="utf8")
            script = '<script src="' + relative + 'assets/native-offline.js"></script>'
            if "assets/build-info.js" not in text:
                script += '<script defer src="' + relative + 'assets/build-info.js"></script>'
            if "</head>" in text:
                text = text.replace("</head>", script + "</head>", 1)
            else:
                text = text.replace("<header", script + "<header", 1)
            html.write_text(text, encoding="utf8")
        js = "(function(){const info=" + json.dumps(info) + """;window.RECIPES_BUILD=info;
window.addEventListener('DOMContentLoaded',()=>{const f=document.createElement('footer');
f.className='build-info';f.textContent='❧ Книга рецептов ❧ · версия '+info.version+' · сборка '+info.build;
document.body.appendChild(f);});})();\n"""
        (site / "assets/build-info.js").write_text(js, encoding="utf8")
        (site / "version.json").write_text(json.dumps(info), encoding="utf8")
        if output.exists():
            shutil.rmtree(output)
        shutil.copytree(site, output)
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    stage(ROOT / args.output)
