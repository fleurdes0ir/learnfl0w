"""Live end-to-end AI evaluation runner (D1/D2/D3).

Calls the running FastAPI backend using synthetic accounts, completes the
consultation (max 25 turns), generates a roadmap, validates it against the
seed catalog, and writes raw results to JSON. Never runs without explicit
flags; use --dry-run for call estimation or --self-check for offline test.
"""

from __future__ import annotations

import argparse
import json
import math
import subprocess
import sys
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx
from pydantic import ValidationError

BACKEND_DIR = Path(__file__).resolve().parents[2]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.ai.guardrails.roadmap import validate_roadmap  # noqa: E402
from app.ai.schemas.roadmap import RoadmapContent  # noqa: E402
from tests.ai.test_personas import _load_seed_catalog  # noqa: E402


def load_personas(path: Path, limit: int) -> list[dict[str, Any]]:
    if path.is_dir():
        files = sorted(path.glob("persona-*.json"))
        personas = [json.loads(f.read_text(encoding="utf-8")) for f in files]
    else:
        data = json.loads(path.read_text(encoding="utf-8"))
        personas = data if isinstance(data, list) else data["personas"]
    return personas[:limit] if limit > 0 else personas


def _git_commit() -> str:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"], text=True, stderr=subprocess.DEVNULL
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def _percentile(values: list[float], pct: float) -> float | None:
    if not values:
        return None
    s = sorted(values)
    idx = max(0, min(len(s) - 1, math.ceil((pct / 100.0) * len(s)) - 1))
    return round(s[idx], 2)


def _next_user_message(state: str, persona: dict[str, Any], turn: int) -> str:
    profile = persona["profile"]
    target_cp = persona["expected"]["candidate_paths_include"][0]
    if state == "summarizing":
        return "ya"
    if state == "choosing_path":
        return str(target_cp)
    # Collecting fallback replies cover missing slots deterministically.
    fallbacks = [
        str(profile.get("work_style") or "praktik langsung"),
        ", ".join(profile.get("interests", [])) or "backend",
        ", ".join(profile.get("current_skills", [])) or "Python",
        f"{profile.get('hours_per_week', 10)} jam",
        str(profile.get("internship_target", "Semester 6")),
        "berbayar" if profile.get("budget_pref") == "paid_ok" else "gratis",
    ]
    return fallbacks[turn % len(fallbacks)]


def _req(
    client: httpx.Client,
    method: str,
    url: str,
    counters: dict[str, int],
    delay: float,
    **kwargs: Any,
) -> httpx.Response:
    resp = client.request(method, url, **kwargs)
    if resp.status_code == 429:
        counters["http_429"] += 1
    if delay > 0:
        time.sleep(delay)
    return resp


def evaluate_persona(
    client: httpx.Client,
    persona: dict[str, Any],
    catalog: tuple[Any, Any, Any, Any],
    delay: float,
    max_turns: int = 25,
) -> dict[str, Any]:
    _, path_courses, all_certs, all_mats = catalog
    profile = persona["profile"]
    expected = persona["expected"]
    target_cp = expected["candidate_paths_include"][0]
    completed = {t["course_code"]: t["grade"] for t in persona.get("transcript", [])}
    counters = {"http_429": 0}
    turns_used = 0
    headers: dict[str, str] = {}
    conv_id: str | None = None
    registered = False
    email = f"eval-{persona['id']}-{uuid.uuid4().hex[:8]}@example.com"
    password = f"EvalPass-{uuid.uuid4().hex[:12]}"

    result: dict[str, Any] = {
        "persona_id": persona["id"],
        "career_path_code": target_cp,
        "turns_used": 0,
        "roadmap_source": None,
        "latency_ms": None,
        "schema_valid": False,
        "grounding_valid": False,
        "validation_errors": [],
        "http_429": 0,
        "node_titles": [],
        "error": None,
    }

    try:
        reg = _req(
            client,
            "POST",
            "/api/v1/auth/register",
            counters,
            0.0,
            json={"email": email, "password": password},
        )
        reg.raise_for_status()
        registered = True
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

        _req(
            client,
            "PUT",
            "/api/v1/profile",
            counters,
            0.0,
            headers=headers,
            json={
                "semester": profile["semester"],
                "interests": profile.get("interests", []),
                "current_skills": profile.get("current_skills", []),
                "hours_per_week": profile["hours_per_week"],
                "internship_target": profile["internship_target"],
                "budget_pref": profile["budget_pref"],
                "consent": True,
            },
        ).raise_for_status()

        courses_resp = _req(client, "GET", "/api/v1/courses", counters, 0.0, headers=headers)
        courses_resp.raise_for_status()
        code_to_id = {c["code"]: c["id"] for c in courses_resp.json()}
        entries = [
            {"course_id": code_to_id[t["course_code"]], "grade_letter": t["grade"]}
            for t in persona.get("transcript", [])
            if t["course_code"] in code_to_id
        ]
        if entries:
            _req(
                client,
                "PUT",
                "/api/v1/transcript",
                counters,
                0.0,
                headers=headers,
                json=entries,
            ).raise_for_status()

        conv_resp = _req(
            client, "POST", "/api/v1/conversations", counters, 0.0, headers=headers, json={}
        )
        conv_resp.raise_for_status()
        conv = conv_resp.json()
        conv_id = conv["id"]
        state = conv["state"]

        for turn in range(max_turns):
            if state == "done":
                break
            msg_text = _next_user_message(state, persona, turn)
            msg_resp = _req(
                client,
                "POST",
                f"/api/v1/conversations/{conv_id}/messages",
                counters,
                delay,
                headers=headers,
                json={"content": msg_text},
            )
            turns_used += 1
            if msg_resp.status_code == 429:
                result["error"] = "rate_limited_during_chat"
                break
            msg_resp.raise_for_status()
            detail = _req(
                client, "GET", f"/api/v1/conversations/{conv_id}", counters, 0.0, headers=headers
            )
            detail.raise_for_status()
            state = detail.json()["state"]

        t0 = time.perf_counter()
        rm_resp = _req(
            client,
            "POST",
            "/api/v1/roadmaps",
            counters,
            0.0,
            headers=headers,
            json={"career_path_code": target_cp, "conversation_id": conv_id},
        )
        result["latency_ms"] = round((time.perf_counter() - t0) * 1000, 2)
        rm_resp.raise_for_status()
        rm = rm_resp.json()
        result["roadmap_source"] = rm["source"]

        try:
            content = RoadmapContent.model_validate(rm["content"])
            result["schema_valid"] = True
            result["node_titles"] = [n.label for n in content.nodes]
            courses = path_courses[target_cp]
            mats = [m for m in all_mats if target_cp in m.cp_codes]
            certs = [c for c in all_certs if target_cp in c.cp_codes]
            allowed_refs = {
                "course": {c.code for c in courses},
                "material": {m.code for m in mats},
                "certification": {c.code for c in certs},
            }
            errors = validate_roadmap(content, allowed_refs, completed, expected["budget"])
            result["validation_errors"] = errors
            result["grounding_valid"] = len(errors) == 0
        except ValidationError as exc:
            result["validation_errors"] = [str(exc)]
    except httpx.HTTPError as exc:
        result["error"] = f"{type(exc).__name__}: {exc}"
    finally:
        result["turns_used"] = turns_used
        result["http_429"] = counters["http_429"]
        if registered and headers:
            # shortcut: skips cleanup only if --no-cleanup is passed by caller
            if getattr(client, "_eval_cleanup", True):
                try:
                    client.delete("/api/v1/auth/me", headers=headers)
                except httpx.HTTPError:
                    pass
    return result


def summarize(results: list[dict[str, Any]]) -> dict[str, Any]:
    latencies = [r["latency_ms"] for r in results if isinstance(r["latency_ms"], (int, float))]
    return {
        "n": len(results),
        "p50_ms": _percentile(latencies, 50),
        "p95_ms": _percentile(latencies, 95),
        "source_ai": sum(1 for r in results if r["roadmap_source"] == "ai"),
        "source_template": sum(1 for r in results if r["roadmap_source"] == "template"),
        "schema_valid": sum(1 for r in results if r["schema_valid"]),
        "grounding_ok": sum(1 for r in results if r["grounding_valid"]),
        "http_429_count": sum(r["http_429"] for r in results),
        "errors": sum(1 for r in results if r["error"]),
    }


def _self_check() -> None:
    from app.services.roadmap import build_template_roadmap

    catalog = _load_seed_catalog()
    paths, path_courses, all_certs, all_mats = catalog
    personas = load_personas(Path(__file__).resolve().parent / "personas", limit=1)
    p = personas[0]
    cp_code = p["expected"]["candidate_paths_include"][0]
    courses = path_courses[cp_code]
    mats = [m for m in all_mats if cp_code in m.cp_codes]
    certs = [c for c in all_certs if cp_code in c.cp_codes]
    sample_rm = build_template_roadmap(
        career_path=paths[cp_code],
        courses=courses,
        materials=mats,
        certifications=certs,
        completed_courses={t["course_code"]: t["grade"] for t in p["transcript"]},
        hours_per_week=p["profile"]["hours_per_week"],
        internship_target=p["profile"]["internship_target"],
        budget_pref=p["profile"]["budget_pref"],
    ).model_dump(by_alias=True)
    state_box = {"state": "collecting", "deleted": False}

    def handler(request: httpx.Request) -> httpx.Response:
        path = request.url.path
        if path == "/api/v1/auth/register":
            return httpx.Response(201, json={"access_token": "tok"})
        if path == "/api/v1/auth/me" and request.method == "DELETE":
            state_box["deleted"] = True
            return httpx.Response(204)
        if path == "/api/v1/profile":
            return httpx.Response(200, json={})
        if path == "/api/v1/courses":
            return httpx.Response(
                200, json=[{"id": str(uuid.uuid4()), "code": c.code} for c in courses]
            )
        if path == "/api/v1/transcript":
            return httpx.Response(200, json=[])
        if path == "/api/v1/conversations" and request.method == "POST":
            return httpx.Response(201, json={"id": "c1", "state": "collecting"})
        if path == "/api/v1/conversations/c1/messages":
            next_state = "done" if state_box["state"] == "choosing_path" else "choosing_path"
            state_box["state"] = next_state
            return httpx.Response(201, json={"id": "m1", "content": "ok"})
        if path == "/api/v1/conversations/c1":
            return httpx.Response(200, json={"id": "c1", "state": state_box["state"]})
        if path == "/api/v1/roadmaps":
            return httpx.Response(201, json={"id": "r1", "source": "ai", "content": sample_rm})
        return httpx.Response(404, json={"detail": path})

    transport = httpx.MockTransport(handler)
    with httpx.Client(base_url="http://mock.local", transport=transport) as client:
        res = evaluate_persona(client, p, catalog, delay=0.0)
    summary = summarize([res])
    assert res["schema_valid"], res["validation_errors"]
    assert res["grounding_valid"], res["validation_errors"]
    assert res["turns_used"] == 2
    assert summary["source_ai"] == 1
    assert summary["http_429_count"] == 0
    assert state_box["deleted"]
    print("eval_live self-check: OK", json.dumps(summary))


def main() -> int:
    parser = argparse.ArgumentParser(description="Live AI evaluation runner (D1-D3).")
    parser.add_argument("--base-url", default="http://localhost:8080")
    parser.add_argument("--personas", type=Path, default=Path(__file__).parent / "personas")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--delay", type=float, default=2.0)
    parser.add_argument("--provider-label", default="")
    parser.add_argument("--model-id", default="")
    parser.add_argument("--out", type=Path, default=Path("docs/evidence/raw/eval_live.json"))
    parser.add_argument("--no-cleanup", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--self-check", action="store_true")
    args = parser.parse_args()

    if args.self_check:
        _self_check()
        return 0

    personas = load_personas(args.personas, args.limit)
    if args.dry_run:
        est_turns = 8
        est_calls = len(personas) * (est_turns * 2 + 1)
        print(
            f"dry-run: {len(personas)} persona(s) from {args.personas}; "
            f"est. ~{est_calls} LLM calls (assuming ~{est_turns} chat turns "
            "x 2 flows + 1 roadmap)"
        )
        return 0

    if not args.provider_label:
        parser.error("--provider-label is required for live runs (Rule 8).")

    catalog = _load_seed_catalog()
    with httpx.Client(base_url=args.base_url, timeout=90.0) as client:
        client._eval_cleanup = not args.no_cleanup  # type: ignore[attr-defined]
        results = [evaluate_persona(client, p, catalog, delay=args.delay) for p in personas]

    payload = {
        "metadata": {
            "provider": args.provider_label,
            "model_id": args.model_id or "unspecified",
            "commit": _git_commit(),
            "timestamp": datetime.now(UTC).isoformat(),
            "personas_source": str(args.personas),
            "limit": args.limit,
        },
        "summary": summarize(results),
        "results": results,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(payload["summary"], indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
