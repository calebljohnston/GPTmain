"""Package only the public static game and its reproducible source/test material."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent
output = root / "dist" / "foothold-source.zip"
files = [root / "README.md", root / "DESIGN.md", root / "launcher.html", root / "build_web.py", root / "build_worker.py", Path(__file__).resolve()]
for folder in ["dist", "tests", "western-front", "experiments"]:
    files.extend(path for path in (root / folder).rglob("*")
                 if path.is_file() and path != output and not {"_qa", ".openai", "server", "__pycache__"}.intersection(path.parts))
with ZipFile(output, "w", ZIP_DEFLATED) as archive:
    for path in sorted(files):
        archive.write(path, "foothold/" + path.relative_to(root).as_posix())
print(output)

