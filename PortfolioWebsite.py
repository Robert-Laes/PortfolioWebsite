"""Robert Laes: portfolio website (Flask).

Run:  python PortfolioWebsite.py   then open http://127.0.0.1:5000
All text lives in content.py. Pictures go in static/images/ (see content.py).
"""
import json
import threading
import time
import urllib.request
from datetime import datetime
from pathlib import Path

from flask import Flask, jsonify, render_template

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
    return "/static/resume.pdf" if (BASE_DIR / "static" / "resume.pdf").is_file() else None


# ---------------------------------------------------------------- skills graph

SKILLS_BY_ID = {s["id"]: s for s in content.SKILLS}


def build_graph():
    """Nodes for projects and skills, links where a project used a skill."""
    nodes, links, used = [], [], set()
    for p in content.PROJECTS:
        nodes.append({"id": "p:" + p["slug"], "label": p["short"], "title": p["title"], "type": "project", "slug": p["slug"]})
        for sid in p["skills"]:
            if sid not in SKILLS_BY_ID:
                raise ValueError(f"Project {p['slug']!r} lists unknown skill {sid!r}. Add it to SKILLS in content.py.")
            links.append({"source": "p:" + p["slug"], "target": "s:" + sid})
            used.add(sid)
    for s in content.SKILLS:
        if s["id"] in used:
            nodes.append({"id": "s:" + s["id"], "label": s["name"], "type": "skill", "group": s["group"]})
    return {"nodes": nodes, "links": links}, used


GRAPH, USED_SKILLS = build_graph()
SKILL_GROUPS = [
    (g, [s for s in content.SKILLS if s["group"] == g and s["id"] in USED_SKILLS])
    for g in content.SKILL_GROUPS
]


# ---------------------------------------------------------------- live ISS elements

ISS_URL = "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=json"
ISS_FIELDS = ("EPOCH", "MEAN_MOTION", "ECCENTRICITY", "INCLINATION",
              "RA_OF_ASC_NODE", "ARG_OF_PERICENTER", "MEAN_ANOMALY")
ISS_TTL = 2 * 3600       # CelesTrak updates a few times a day, so don't ask more often
RETRY_AFTER = 10 * 60    # after a failure, wait before trying again
_iss = {"data": None, "fetched": 0.0, "failed": 0.0}
_iss_lock = threading.Lock()


def fetch_iss():
    req = urllib.request.Request(ISS_URL, headers={"User-Agent": "RobertLaes-portfolio/1.0"})
    with urllib.request.urlopen(req, timeout=6) as resp:
        payload = json.load(resp)
    rec = payload[0] if isinstance(payload, list) else payload
    data = {"EPOCH": str(rec["EPOCH"])}
    for key in ISS_FIELDS[1:]:
        data[key] = float(rec[key])
    if not 14.0 < data["MEAN_MOTION"] < 17.0:  # sanity check: ISS makes about 15.5 orbits a day
        raise ValueError("unexpected mean motion")
    return data


@app.get("/api/iss")
def api_iss():
    now = time.time()
    with _iss_lock:
        stale = _iss["data"] is None or now - _iss["fetched"] > ISS_TTL
        if stale and now - _iss["failed"] > RETRY_AFTER:
            try:
                _iss["data"], _iss["fetched"] = fetch_iss(), now
            except (OSError, ValueError, KeyError, IndexError, TypeError):
                _iss["failed"] = now
        if _iss["data"] is None:
            return jsonify(error="CelesTrak is unreachable right now."), 503
        return jsonify(_iss["data"])


# ---------------------------------------------------------------- pages

@app.context_processor
def inject_helpers():
    return {"img": image_url, "resume_url": resume_url(), "year": datetime.now().year}


@app.route("/")
def index():
    return render_template(
        "index.html",
        site=content.SITE,
        projects=content.PROJECTS,
        skills_by_id=SKILLS_BY_ID,
        skill_groups=SKILL_GROUPS,
        graph=GRAPH,
        experience=content.EXPERIENCE,
        education=content.EDUCATION,
        languages=content.LANGUAGES,
        reading=content.READING,
    )


@app.errorhandler(404)
def not_found(_error):
    return render_template("404.html", site=content.SITE), 404


if __name__ == "__main__":
    app.run(debug=True)
