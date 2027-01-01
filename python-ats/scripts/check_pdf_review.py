"""Opt-in integration check. Sends only synthetic lines to configured Gemini."""
import asyncio
import base64
import logging

import pymupdf as pdf

from app.services.pdf_review import Review, review_pdf

logging.disable(logging.CRITICAL)
with pdf.open() as doc:
    page = doc.new_page()
    for i, line in enumerate([
        "Demo Candidate | demo@example.org", "Experience",
        "Responsible for developing JavaScript services for 20 clients",
        "Implemented JavaScript dashboards with Python services",
        "Created TypeScript tools for the operations team",
        "Skills", "Python, JavaScript, TypeScript and documentation",
        "Education", "Bachelor of Science in Computer Science",
    ]):
        page.insert_text((40, 50+i*20), line)
    source = base64.b64encode(doc.tobytes()).decode()

jd = "Requirements: JS, TS and Python. Responsibilities include building JS services for clients and TS tools."
result = asyncio.run(review_pdf(Review(source=source, jd=jd)))
print("Verified edits:", len(result["changes"]), "Scores:", result["before"], result["after"])
for change in result["changes"]:
    print(change["original"], "->", change["text"])
