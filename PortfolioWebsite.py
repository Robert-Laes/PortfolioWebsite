"""Robert Laes: portfolio website (Flask).

Run:    python PortfolioWebsite.py           then open http://127.0.0.1:5000
Check:  python PortfolioWebsite.py --check   prints the projects, their skills and any typos
All text lives in content.py. Pictures go in static/images/ (see content.py).
"""
import difflib
import re
import sys
from datetime import datetime
from pathlib import Path

from flask import Flask, render_template

import content

BASE_DIR = Path(__file__).resolve().parent
IMAGE_DIR = BASE_DIR / "static" / "images"
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".webp")

app = Flask(__name__)


# ---------------------------------------------------------------- images

def image_url(base):
    """Return the URL of static/images/<base>.<ext> if the file exists, else None."""
    for ext in IMAGE_EXTS:
        candidate = (IMAGE_DIR / f"{base}{ext}").resolve()
        if candidate.parent == IMAGE_DIR.resolve() and candidate.is_file():
            return f"/static/images/{candidate.name}"
    return None


def resume_url():
    # named for the reader's downloads folder, not for this repository
    name = "Robert_Laes_Resume.pdf"
    return "/static/" + name if (BASE_DIR / "static" / name).is_file() else None


# ---------------------------------------------------------------- projects and skills
#
# content.py lists skills by name under group headings, and each project lists
# the names of the skills it used. Everything below turns that into ids, links
# and the skill list, so adding or removing a project only ever means editing content.py.

OTHER_GROUP = "Other"


def slugify(text):
    """'Ex-Alta 3 thermal model' -> 'ex-alta-3-thermal-model'. Used for ids and picture names."""
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-") or "item"


def _key(name):
    """Skill names match regardless of capitals and extra spaces."""
    return " ".join(str(name).split()).casefold()


def _unique(base, taken):
    out, n = base, 2
    while out in taken:
        out, n = f"{base}-{n}", n + 1
    return out


def load_content():
    """Read PROJECTS and SKILLS from content.py, fill in defaults, and resolve skill names.

    Returns (projects, skills, warnings). Problems that would only spoil the listing
    (a misspelled or missing skill, a duplicate) become warnings, not crashes.
    """
    warnings, skills, by_key = [], [], {}

    def add_skill(name, group):
        sk = {"id": _unique(slugify(name), {s["id"] for s in skills}), "name": " ".join(str(name).split()), "group": group}
        skills.append(sk)
        by_key[_key(name)] = sk
        return sk

    for group, names in content.SKILLS.items():
        for name in names:
            if _key(name) in by_key:
                warnings.append(f'The skill "{name}" is listed twice in SKILLS. Keeping the one under "{by_key[_key(name)]["group"]}".')
                continue
            add_skill(name, group)

    projects, slugs = [], set()
    for number, raw in enumerate(content.PROJECTS, 1):
        if not raw.get("title"):
            raise ValueError(f"Project number {number} in PROJECTS (content.py) has no title. Every project needs at least a title.")
        p = dict(raw)
        p.setdefault("short", p["title"])
        p.setdefault("cat", "Project")
        for field in ("org", "role", "blurb"):
            p.setdefault(field, "")
        p.setdefault("bullets", [])
        if "link" in p and "links" not in p:  # older single-link form still works
            p["links"] = [p["link"]]
        p.setdefault("links", [])
        p.setdefault("captions", ["Photo 1", "Photo 2", "Photo 3"])
        p["slug"] = slugify(p.get("slug") or p["title"])
        if p["slug"] in slugs:
            raise ValueError(f'Two projects in content.py share the short name "{p["slug"]}". '
                             f'Change one title, or give one of them its own "slug".')
        slugs.add(p["slug"])

        ids = []
        for name in p.get("skills", []):
            sk = by_key.get(_key(name))
            if sk is None:
                guess = difflib.get_close_matches(_key(name), [_key(s["name"]) for s in skills if s["group"] != OTHER_GROUP], n=1, cutoff=0.6)
                hint = f' Did you mean "{by_key[guess[0]]["name"]}"?' if guess else " If it's new, add it to a group in SKILLS."
                warnings.append(f'"{p["title"]}" uses the skill "{name}", which is not in SKILLS.{hint} '
                                f'For now it shows under "{OTHER_GROUP}".')
                sk = add_skill(name, OTHER_GROUP)
            if sk["id"] not in ids:
                ids.append(sk["id"])
        if not ids:
            warnings.append(f'"{p["title"]}" lists no skills.')
        p["skills"] = ids
        projects.append(p)
    return projects, skills, warnings


def build_graph(projects, skills):
    """Nodes for projects and the skills they used, links where a project used a skill."""
    used = {sid for p in projects for sid in p["skills"]}
    nodes = [{"id": "p:" + p["slug"], "label": p["short"], "title": p["title"], "type": "project", "slug": p["slug"]} for p in projects]
    nodes += [{"id": "s:" + s["id"], "label": s["name"], "type": "skill", "group": s["group"]} for s in skills if s["id"] in used]
    links = [{"source": "p:" + p["slug"], "target": "s:" + sid} for p in projects for sid in p["skills"]]
    return {"nodes": nodes, "links": links}, used


PROJECTS, SKILLS, CONTENT_WARNINGS = load_content()
SKILLS_BY_ID = {s["id"]: s for s in SKILLS}
GRAPH, USED_SKILLS = build_graph(PROJECTS, SKILLS)
_group_order = list(content.SKILL_GROUPS if hasattr(content, "SKILL_GROUPS") else content.SKILLS) + [OTHER_GROUP]
SKILL_GROUPS = [(g, items) for g in _group_order
                if (items := [s for s in SKILLS if s["group"] == g and s["id"] in USED_SKILLS])]
for _w in CONTENT_WARNINGS:
    print("content.py:", _w, file=sys.stderr)


def check_report():
    """Plain-text view of the content, printed by  python PortfolioWebsite.py --check"""
    out = ["Projects, in tab order:"]
    for n, p in enumerate(PROJECTS, 1):
        found = sum(1 for k in range(1, len(p["captions"]) + 1) if image_url(f'{p["slug"]}-{k}'))
        out.append(f'  {n:>2}. {p["title"]}')
        out.append(f'      pictures: static/images/{p["slug"]}-1.jpg ... -{len(p["captions"])}.jpg  ({found} found)')
        out.append(f'      skills:   {", ".join(SKILLS_BY_ID[s]["name"] for s in p["skills"]) or "(none)"}')
    out.append("")
    out.append("Skills listed, by group (number of projects):")
    for g, items in SKILL_GROUPS:
        counts = [f'{s["name"]} ({sum(s["id"] in p["skills"] for p in PROJECTS)})' for s in items]
        out.append(f"  {g}: " + ", ".join(counts))
    unused = [s["name"] for s in SKILLS if s["id"] not in USED_SKILLS]
    if unused:
        out.append("")
        out.append("In SKILLS but used by no project, so not shown:")
        out.append("  " + ", ".join(unused))
    out.append("")
    if CONTENT_WARNINGS:
        out.append(f"{len(CONTENT_WARNINGS)} thing(s) to fix:")
        out += ["  - " + w for w in CONTENT_WARNINGS]
    else:
        out.append("All skill names match.")
    return "\n".join(out)


# ---------------------------------------------------------------- pages

@app.context_processor
def inject_helpers():
    return {"img": image_url, "resume_url": resume_url(), "year": datetime.now().year}


@app.route("/")
def index():
    return render_template(
        "index.html",
        site=content.SITE,
        projects=PROJECTS,
        skills_by_id=SKILLS_BY_ID,
        skill_groups=SKILL_GROUPS,
        graph=GRAPH,
        # The Experience section is gone; its dates now show in each project's header line.
        dates_by_org={e["org"]: e["dates"] for e in content.EXPERIENCE},
        links=getattr(content, "LINKS", {}),
        education=content.EDUCATION,
        languages=content.LANGUAGES,
    )


@app.route("/orbits")
def orbits():
    """How the background simulation works: the live numbers and the equations behind them."""
    return render_template("orbits.html", site=content.SITE, links=getattr(content, "LINKS", {}))


@app.errorhandler(404)
def not_found(_error):
    return render_template("404.html", site=content.SITE), 404


if __name__ == "__main__":
    if "--check" in sys.argv:
        print(check_report())
    else:
        app.run(debug=True)
