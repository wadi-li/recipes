"""Synchronize the web version with version.json."""
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
info = json.loads((root / "version.json").read_text(encoding="utf8"))
if not isinstance(info["build"], int) or info["build"] < 1:
    raise ValueError("Build must be a positive integer")
script = """(function(){
  const info=INFO;
  window.RECIPES_BUILD=info;
  window.addEventListener('DOMContentLoaded',()=>{
    const footer=document.createElement('footer');
    footer.className='build-info';
    footer.textContent='❧ Книга рецептов ❧ · версия '+info.version+' · сборка '+info.build;
    document.body.appendChild(footer);
  });
})();
""".replace("INFO", json.dumps(info, ensure_ascii=False, separators=(",", ":")))
(root / "assets/build-info.js").write_text(script, encoding="utf8", newline="\n")
(root / "ubuntu-touch/BuildInfo.js").write_text(
    "var build = " + str(info["build"]) + ";\n", encoding="utf8", newline="\n")
for folder in ("", "diets", "hot", "menu", "office", "recipe", "salads", "soups", "soups/chechevichnyj-sup", "sous-vide", "tourism"):
    page = root / folder / "index.html"
    text = page.read_text(encoding="utf8")
    if "assets/build-info.js" in text:
        continue
    relative = "../" * (len(page.relative_to(root).parts) - 1)
    tag = '<script defer src="' + relative + 'assets/build-info.js"></script>'
    if "</head>" in text:
        text = text.replace("</head>", tag + "</head>", 1)
    else:
        text = text.replace("<header", tag + "<header", 1)
    page.write_text(text, encoding="utf8", newline="\n")
