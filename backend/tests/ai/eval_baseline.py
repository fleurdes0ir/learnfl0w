"""Baseline LLM evaluation without closed catalog candidates or retry (D6).

Calls the same Gemini model directly via AI Studio or Vertex AI REST API
without RAG/closed candidate filtering or validation retry, then scores
schema validity, grounding against data/seed/, and hallucinated ref_ids.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
from pydantic import ValidationError

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ai.schemas.roadmap import RoadmapContent  # noqa: E402
from tests.ai.eval_live import load_personas  # noqa: E402
from tests.ai.test_personas import _load_seed_catalog  # noqa: E402

_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)```", re.DOTALL | re.IGNORECASE)


def _git_commit() -> str:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], text=True, stderr=subprocess.DEVNULL
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def _extract_json(text: str) -> dict[str, Any]:
    match = _FENCE_RE.search(text)
    raw = match.group(1).strip() if match else text.strip()
    start, end = raw.find("{"), raw.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("No JSON object found in model output")
    parsed: Any = json.loads(raw[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Parsed JSON root is not an object")
    return parsed


def build_prompt(persona: dict[str, Any]) -> str:
    profile = persona["profile"]
    target_cp = persona["expected"]["candidate_paths_include"][0]
    transcript = persona.get("transcript", [])
    return (
        "Susun roadmap karir IT dalam format JSON schema_version='1.0' "
        f"untuk jalur {target_cp}. Sertakan field: schema_version, career_path_code, "
        "summary, assumptions (hours_per_week, internship_target, budget), stages, "
        "nodes (id, type: course|material|certification, stage_id, ref_id, label, "
        "reason, status untuk course, cost_type untuk material/certification), "
        "edges (from, to, relation), general_tips. Balas JSON saja.\n"
        f"Profil: {json.dumps(profile, ensure_ascii=False)}\n"
        f"Transkrip: {json.dumps(transcript, ensure_ascii=False)}"
    )


def score_output(
    raw_text: str,
    persona: dict[str, Any],
    catalog: tuple[Any, Any, Any, Any],
) -> dict[str, Any]:
    _, path_courses, all_certs, all_mats = catalog
    all_valid = {
        "course": {c.code for cs in path_courses.values() for c in cs},
        "material": {m.code for m in all_mats},
        "certification": {c.code for c in all_certs},
    }
    completed = {t["course_code"] for t in persona.get("transcript", [])}
    out: dict[str, Any] = {
        "schema_valid": False,
        "grounding_valid": False,
        "hallucinated_entities": [],
        "completed_course_ok": True,
        "error": None,
    }
    try:
        content = RoadmapContent.model_validate(_extract_json(raw_text))
        out["schema_valid"] = True
    except (ValueError, ValidationError) as exc:
        out["error"] = str(exc)[:300]
        return out

    hallucinated: list[str] = []
    for node in content.nodes:
        if node.ref_id not in all_valid.get(node.type, set()):
            hallucinated.append(f"{node.type}:{node.ref_id}")
        if node.type == "course" and node.ref_id in completed and node.status != "completed":
            out["completed_course_ok"] = False

    out["hallucinated_entities"] = hallucinated
    out["grounding_valid"] = len(hallucinated) == 0
    return out


def call_model(
    client: httpx.Client,
    provider: str,
    model_id: str,
    prompt: str,
) -> tuple[str, int]:
    body = {"contents": [{"role": "user", "parts": [{"text": prompt}]}]}
    if provider == "aistudio":
        api_key = os.environ.get("GOOGLE_API_KEY", "")
        if not api_key:
            raise RuntimeError("GOOGLE_API_KEY is not set")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent"
        resp = client.post(url, headers={"x-goog-api-key": api_key}, json=body)
    else:
        import google.auth
        from google.auth.transport.requests import Request

        project = os.environ.get("VERTEX_PROJECT", "")
        location = os.environ.get("VERTEX_LOCATION", "us-central1")
        if not project:
            raise RuntimeError("VERTEX_PROJECT is not set")
        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        creds.refresh(Request())
        url = (
            f"https://{location}-aiplatform.googleapis.com/v1/projects/{project}"
            f"/locations/{location}/publishers/google/models/{model_id}:generateContent"
        )
        resp = client.post(url, headers={"Authorization": f"Bearer {creds.token}"}, json=body)

    if resp.status_code == 429:
        return "", 429
    resp.raise_for_status()
    data = resp.json()
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    return str(text), resp.status_code


def _self_check() -> None:
    from app.services.roadmap import build_template_roadmap

    catalog = _load_seed_catalog()
    paths, path_courses, all_certs, all_mats = catalog
    p = load_personas(Path(__file__).resolve().parent / "personas", limit=1)[0]
    cp = p["expected"]["candidate_paths_include"][0]
    valid_rm = build_template_roadmap(
        career_path=paths[cp],
        courses=path_courses[cp],
        materials=[m for m in all_mats if cp in m.cp_codes],
        certifications=[c for c in all_certs if cp in c.cp_codes],
        completed_courses={t["course_code"]: t["grade"] for t in p["transcript"]},
        hours_per_week=p["profile"]["hours_per_week"],
        internship_target=p["profile"]["internship_target"],
        budget_pref=p["profile"]["budget_pref"],
    ).model_dump(by_alias=True)

    ok_score = score_output(json.dumps(valid_rm), p, catalog)
    assert ok_score["schema_valid"] and ok_score["grounding_valid"]
    assert ok_score["hallucinated_entities"] == []
    assert ok_score["completed_course_ok"]

    bad_rm = json.loads(json.dumps(valid_rm))
    bad_rm["nodes"][0]["ref_id"] = "FAKE-999"
    bad_rm["nodes"][0]["status"] = "not_taken"
    bad_score = score_output(f"```json\n{json.dumps(bad_rm)}\n```", p, catalog)
    assert bad_score["schema_valid"]
    assert not bad_score["grounding_valid"]
    assert len(bad_score["hallucinated_entities"]) == 1
    assert "FAKE-999" in bad_score["hallucinated_entities"][0]
    print("eval_baseline self-check: OK")


def main() -> int:
    parser = argparse.ArgumentParser(description="Baseline LLM eval without RAG/validation (D6).")
    parser.add_argument("--personas", type=Path, default=Path(__file__).parent / "personas")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--delay", type=float, default=2.0)
    parser.add_argument("--provider", choices=("vertex", "aistudio"), default="vertex")
    parser.add_argument("--model-id", default="gemini-2.5-flash")
    parser.add_argument("--out", type=Path, default=Path("docs/evidence/raw/eval_baseline.json"))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()

    if args.self_check:
        _self_check()
        return 0

    personas = load_personas(args.personas, args.limit)
    if args.dry_run:
        print(
            f"dry-run: {len(personas)} persona(s) from {args.personas}; "
            f"est. {len(personas)} LLM call(s) ({args.provider} / {args.model_id})"
        )
        return 0

    catalog = _load_seed_catalog()
    provider_label = (
        "Gemini via Vertex AI" if args.provider == "vertex" else "Gemini via Google AI Studio"
    )
    results: list[dict[str, Any]] = []
    http_429_count = 0

    with httpx.Client(timeout=90.0) as client:
        for idx, persona in enumerate(personas):
            prompt = build_prompt(persona)
            t0 = time.perf_counter()
            raw_text, status_code = call_model(client, args.provider, args.model_id, prompt)
            latency_ms = round((time.perf_counter() - t0) * 1000, 2)
            if status_code == 429:
                http_429_count += 1
                score: dict[str, Any] = {
                    "schema_valid": False,
                    "grounding_valid": False,
                    "hallucinated_entities": [],
                    "completed_course_ok": False,
                    "error": "http_429",
                }
            else:
                score = score_output(raw_text, persona, catalog)
            results.append(
                {
                    "persona_id": persona["id"],
                    "status_code": status_code,
                    "latency_ms": latency_ms,
                    "prompt": prompt,
                    "raw_output": raw_text,
                    **score,
                }
            )
            if idx < len(personas) - 1 and args.delay > 0:
                time.sleep(args.delay)

    summary = {
        "n": len(results),
        "schema_valid": sum(1 for r in results if r["schema_valid"]),
        "grounding_ok": sum(1 for r in results if r["grounding_valid"]),
        "total_hallucinated": sum(len(r["hallucinated_entities"]) for r in results),
        "http_429_count": http_429_count,
    }
    payload = {
        "metadata": {
            "provider": provider_label,
            "model_id": args.model_id,
            "commit": _git_commit(),
            "timestamp": datetime.now(UTC).isoformat(),
            "personas_source": str(args.personas),
        },
        "summary": summary,
        "results": results,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
