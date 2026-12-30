"""Combine the browser sources into a portable offline HTML file."""
from pathlib import Path
ROOT = Path(__file__).resolve().parent

def read(name):
    return (ROOT / name).read_text(encoding="utf-8").strip()

def build():
    html = read("src/editor.html")
    for token, name in [("@STYLE@", "style.css"), ("@STAGE@", "stage.svg")]:
        html = html.replace(token, read("src/" + name))
    vendor = "/* mp4-muxer 5.2.2\n" + read("vendor/mp4-muxer.LICENSE") + "\n*/\n"
    vendor += read("vendor/mp4-muxer.js")
    scripts = [vendor] + [read(f"src/{name}.js") for name in ("motion", "sound", "export", "editor")]
    html = html.replace("@SCRIPTS@", "\n".join("<script>\n"+js+"\n</script>" for js in scripts))
    return html + "\n"

if __name__ == "__main__":
    (ROOT / "index.html").write_bytes(build().encode())
