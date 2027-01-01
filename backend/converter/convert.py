"""One-shot, offline converter. No host directories or credentials are mounted."""
import subprocess
import sys
from pathlib import Path

kind = sys.argv[1]
data = sys.stdin.buffer.read(3145729)
if len(data) > 3145728:
    sys.exit(1)


def run(*args):
    subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL, check=True, timeout=22)


if kind == "tex":
    Path("resume.tex").write_bytes(data)
    run("pdflatex", "-no-shell-escape", "-halt-on-error", "-interaction=batchmode", "resume.tex")
elif kind == "docx":
    Path("resume.docx").write_bytes(data)
    run("soffice", "-env:UserInstallation=file:///tmp/profile", "--headless",
        "--convert-to", "pdf", "--outdir", "/tmp", "resume.docx")
elif kind == "ocr":
    import fitz
    import textwrap
    with fitz.open(stream=data, filetype="pdf") as doc, fitz.open() as out:
        if not 1 <= len(doc) <= 4:
            sys.exit(1)
        for page in doc:
            if max(page.rect.width, page.rect.height) > 1200:
                sys.exit(1)
            page.get_pixmap(dpi=180).save("scan.png")
            run("tesseract", "scan.png", "resume", "-l", "eng")
            dest, y = out.new_page(), 52
            for line in Path("resume.txt").read_text().splitlines():
                line = line.strip()
                heading = line.lower() in {"experience", "education", "skills", "projects", "summary", "work experience"}
                for part in textwrap.wrap(line, 78):
                    if y > 790:
                        dest, y = out.new_page(), 52
                    dest.insert_text((45, y), part, fontname="hebo" if heading else "helv",
                                     fontsize=12 if heading else 10)
                    y += 20 if heading else 14
                y += 3
        out.save("resume.pdf", deflate=True)
else:
    sys.exit(1)
result = Path("resume.pdf")
if result.stat().st_size <= 3145728:
    sys.stdout.buffer.write(result.read_bytes())
