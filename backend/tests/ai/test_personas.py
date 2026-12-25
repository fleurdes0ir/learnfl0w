"""Offline persona evaluation suite against the real seed catalog (SPEC-006/011)."""

import csv
import json
from pathlib import Path
from types import SimpleNamespace

from app.ai.guardrails.roadmap import validate_roadmap
from app.modules.roadmaps.service import build_template_roadmap

REPO_ROOT = Path(__file__).resolve().parents[3]
SEED_DIR = REPO_ROOT / "data" / "seed"
PERSONAS_DIR = Path(__file__).resolve().parent / "personas"


def _load_seed_catalog() -> tuple[
    dict[str, SimpleNamespace],
    dict[str, list[SimpleNamespace]],
    list[SimpleNamespace],
    list[SimpleNamespace],
]:
    paths = {
        p["code"]: SimpleNamespace(code=p["code"], name=p["name"])
        for p in json.loads((SEED_DIR / "career_paths.json").read_text(encoding="utf-8"))
    }
    courses: dict[str, SimpleNamespace] = {}
    with (SEED_DIR / "courses.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            courses[row["code"]] = SimpleNamespace(
                code=row["code"],
                name=row["name"],
                semester=int(row["semester"]),
                is_mappable=row["is_mappable"].lower() == "true",
            )
    path_courses: dict[str, list[SimpleNamespace]] = {cp: [] for cp in paths}
    with (SEED_DIR / "course_career_map.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            course = courses.get(row["course_code"])
            if course and course.is_mappable and row["career_path_code"] in path_courses:
                path_courses[row["career_path_code"]].append(course)

    certs: list[SimpleNamespace] = []
    with (SEED_DIR / "certifications.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            certs.append(
                SimpleNamespace(
                    code=row["code"],
                    name=row["name"],
                    cost_type=row["cost_type"],
                    cp_codes=set(row["career_path_codes"].split(";")),
                )
            )
    mats: list[SimpleNamespace] = []
    with (SEED_DIR / "learning_materials.csv").open(encoding="utf-8") as f:
        for row in csv.DictReader(f):
            mats.append(
                SimpleNamespace(
                    code=row["code"],
                    title=row["title"],
                    cost_type=row["cost_type"],
                    cp_codes=set(row["career_path_codes"].split(";")),
                )
            )
    return paths, path_courses, certs, mats


def test_personas_generate_valid_grounded_roadmaps() -> None:
    paths, path_courses, all_certs, all_mats = _load_seed_catalog()
    persona_files = sorted(PERSONAS_DIR.glob("persona-*.json"))
    assert len(persona_files) >= 5

    for pfile in persona_files:
        persona = json.loads(pfile.read_text(encoding="utf-8"))
        profile = persona["profile"]
        expected = persona["expected"]
        completed = {t["course_code"]: t["grade"] for t in persona["transcript"]}

        for cp_code in expected["candidate_paths_include"]:
            cp = paths[cp_code]
            courses = path_courses[cp_code]
            mats = [m for m in all_mats if cp_code in m.cp_codes]
            certs = [c for c in all_certs if cp_code in c.cp_codes]

            roadmap = build_template_roadmap(
                career_path=cp,
                courses=courses,
                materials=mats,
                certifications=certs,
                completed_courses=completed,
                hours_per_week=profile["hours_per_week"],
                internship_target=profile["internship_target"],
                budget_pref=profile["budget_pref"],
            )
            allowed_refs = {
                "course": {c.code for c in courses},
                "material": {m.code for m in mats},
                "certification": {c.code for c in certs},
            }
            errors = validate_roadmap(roadmap, allowed_refs, completed, expected["budget"])
            assert errors == [], f"{pfile.name} ({cp_code}) failed: {errors}"
            assert roadmap.assumptions.budget == expected["budget"]

            must_not = set(expected["must_not_recommend_as_new"])
            for node in roadmap.nodes:
                if node.type == "course" and node.ref_id in must_not:
                    assert node.status == "completed"
