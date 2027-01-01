import base64
import pymupdf as pdf
import pytest
from app.services.pdf_review import Edit, inspect_pdf, render, safe_change


def test_review():
    with pdf.open() as doc:
        page = doc.new_page()
        page.insert_text((40, 60), "Developed Python services for 20 clients")
        page.insert_text((40, 80), "Education and training")
        page.insert_link({"kind":pdf.LINK_URI, "from":pdf.Rect(35,72,180,88), "uri":"https://example.org"})
        doc.new_page().insert_text((30, 80), "Page two")
        source = base64.b64encode(doc.tobytes()).decode()
    _, lines = inspect_pdf(source)
    edit = Edit(id=next(iter(lines)), text="Built Python services for 20 clients", reason="Concise")
    output, changes, text = render(source, lines, [edit], False)
    assert changes[0]["marks"] and "Developed" not in text and "Page two" in text
    with pdf.open(stream=base64.b64decode(output), filetype="pdf") as result:
        assert len(result) == 2 and result[0].get_links() and not result[0].first_annot
    assert render(source, lines, [], False)[0] == source
    with pytest.raises(ValueError):
        render(source, lines, [edit.model_copy(update={"id":"bad"})], False)


@pytest.mark.parametrize("change", ["Built AWS services in 2020", "Built Python services in 2021", "Built Python services in 2020 for Acme"])
def test_guard(change):
    assert not safe_change("Developed Python services in 2020", change)



@pytest.mark.asyncio
async def test_review_pipeline(monkeypatch):
    from app.services import pdf_review as review
    with pdf.open() as doc:
        page = doc.new_page()
        for i, line in enumerate([
            "Jordan Example | jordan@example.org", "Professional Summary",
            "Software engineer with experience in distributed systems",
            "Experience", "Developed Python services for 20 clients",
            "Skills", "Python, databases, testing and documentation",
            "Education", "Bachelor of Science in Computer Science",
        ]):
            page.insert_text((40, 50+i*20), line)
        page.insert_text((350, 130), "Second column")
        source = base64.b64encode(doc.tobytes()).decode()
    jd = "Requirements: Python and experience with databases. Responsibilities include building services for clients."

    class Client:
        async def _invoke_structured(self, schema, system, human, variables, temperature):
            import json
            assert "jordan@example.org" not in variables["lines"]
            lines = json.loads(variables["lines"])
            key = next(k for k, v in lines.items() if v.startswith("Developed"))
            return schema(edits=[Edit(id=key, text="Built Python services for 20 clients", reason="Shorter")])

    monkeypatch.setattr(review, "get_llm_client", Client)
    output = await review.review_pdf(review.Review(source=source, jd=jd))
    assert len(output["changes"]) == 1 and output["matched"]
    with pdf.open(stream=base64.b64decode(output["pdf"]), filetype="pdf") as doc:
        assert "Second column" in doc[0].get_text()
    reverted = await review.review_pdf(review.Review(source=source, jd=jd, edits=[]))
    assert reverted["pdf"] == source and reverted["before"] == reverted["after"]


def test_tex_word_fragments_preserve_bullet_and_style_boundaries():
    from app.services.pdf_review import style_runs

    def fragment(text, left, right, font="CMR10", y=60):
        return dict(text=text, font=font, flags=4, color=0, size=10,
                    origin=(left,y), bbox=(left,y-8,right,y+2))

    spans = [
        fragment("•", 10, 13, "CMSY6", 59),
        fragment(" ", 13, 18, y=59),
        fragment("Developed", 18, 60),
        fragment("\xa0", 60, 63),
        fragment("Python", 63, 95),
        fragment(" ", 95, 98),
        fragment("services", 98, 133),
        fragment("AWS", 136, 155, "CMBX10"),
        fragment("Other column", 280, 340, "CMBX10"),
    ]
    runs = list(style_runs(spans))
    assert [run["text"] for run in runs] == ["•", "Developed Python services", "AWS", "Other column"]
    assert runs[1]["bbox"] == (18, 52, 133, 62)
    assert runs[1]["origin"] == (18, 60)


def test_evidence_based_tailoring_and_keyword_coordinates():
    from app.services.pdf_review import job_edits, keyword_marks
    jd = "Requirements: Python, JavaScript, SQL and NoSQL. Experience with distributed systems."
    with pdf.open() as doc:
        page = doc.new_page()
        page.insert_text((40, 50), "JavaScript, TypeScript, Java, Python, SQL, C, C++")
        page.insert_text((40, 80), "MongoDB, PostgreSQL, MySQL, Redis")
        source = base64.b64encode(doc.tobytes()).decode()
    _, lines = inspect_pdf(source)
    result, changes, text = render(source, lines, list(job_edits(lines, jd)), True)
    assert len(changes) == 2 and all(c["marks"] for c in changes)
    assert "MongoDB (NoSQL)" in text and "JavaScript, Python, SQL" in text
    assert "distributed systems" not in text
    assert not safe_change("MongoDB, PostgreSQL, MySQL, Redis", "MongoDB, PostgreSQL, MySQL, AWS")
    hits = keyword_marks(result, jd, ["JavaScript", "Python", "SQL", "NoSQL"])
    assert {h["term"] for h in hits} == {"javascript", "python", "sql", "nosql"}
    with pdf.open(stream=base64.b64decode(result), filetype="pdf") as doc:
        assert not doc[0].first_annot
        for hit in hits:
            x, y, w, h = hit["marks"][0]
            rect = doc[0].rect
            center = pdf.Point((x+w/2)*rect.width, (y+h/2)*rect.height)
            assert any(box.contains(center) for box in doc[0].search_for(hit["term"]))


def test_longer_replacement_does_not_overwrite_neighbor():
    from app.services.pdf_review import job_edits
    with pdf.open() as doc:
        page = doc.new_page()
        line = "Built a Python application using MongoDB"
        page.insert_text((40, 50), line)
        page.insert_text((40 + pdf.get_text_length(line) + 8, 50), "2024", fontname="hebo")
        source = base64.b64encode(doc.tobytes()).decode()
    _, lines = inspect_pdf(source)
    edits = list(job_edits(lines, "Software development"))
    assert edits
    out, changes, text = render(source, lines, edits, True)
    assert not changes and out == source and "2024" in text
