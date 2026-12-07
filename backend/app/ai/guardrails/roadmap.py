"""Output guardrails for generated career roadmaps (SPEC-006)."""

import re
from collections import deque

from app.ai.schemas.roadmap import RoadmapContent

_URL_RE = re.compile(r"https?://\S+", re.IGNORECASE)
_CLAIM_RE = re.compile(
    r"(?i)\b("
    r"dijamin\s+(?:gaji|lulus|kerja|dapat\s+kerja)|"
    r"pasti\s+(?:gaji|lulus|dapat\s+kerja)|"
    r"jaminan\s+(?:gaji|kerja|lulus)|"
    r"guaranteed\s+(?:salary|job|hire|graduation)"
    r")\b"
)


def _has_forbidden_text(text: str | None) -> str | None:
    if not text:
        return None
    if _URL_RE.search(text):
        return "raw URL is not allowed in roadmap text"
    if _CLAIM_RE.search(text):
        return "salary, job, or graduation guarantee claim is not allowed"
    return None


def validate_roadmap(
    roadmap: RoadmapContent,
    allowed_refs: dict[str, set[str]],
    completed_courses: dict[str, str],
    budget_pref: str,
) -> list[str]:
    """Return list of validation error strings (empty means valid)."""
    errors: list[str] = []

    stage_ids = [s.id for s in roadmap.stages]
    if len(stage_ids) != len(set(stage_ids)):
        errors.append("Duplicate stage IDs found")
    stage_set = set(stage_ids)

    node_ids = [n.id for n in roadmap.nodes]
    if len(node_ids) != len(set(node_ids)):
        errors.append("Duplicate node IDs found")
    node_set = set(node_ids)

    for text_label, text_val in [("summary", roadmap.summary)] + [
        ("general_tips", tip) for tip in roadmap.general_tips
    ]:
        msg = _has_forbidden_text(text_val)
        if msg:
            errors.append(f"{text_label}: {msg}")

    for node in roadmap.nodes:
        if node.stage_id not in stage_set:
            errors.append(f"Node {node.id} references unknown stage {node.stage_id}")
        valid_type_refs = allowed_refs.get(node.type, set())
        if node.ref_id not in valid_type_refs:
            errors.append(f"Node {node.id} has ref_id '{node.ref_id}' outside catalog candidates")
        if node.type == "course" and node.ref_id in completed_courses:
            if node.status != "completed":
                errors.append(f"Completed course {node.ref_id} must have status='completed'")
        if (
            budget_pref == "free"
            and node.type == "certification"
            and node.cost_type == "paid"
            and "berbayar" not in (node.reason or "").lower()
            and "opsional" not in (node.reason or "").lower()
        ):
            errors.append(
                f"Paid certification {node.ref_id} with free budget "
                "must be marked berbayar/opsional"
            )
        for field_name, val in [("label", node.label), ("reason", node.reason)]:
            msg = _has_forbidden_text(val)
            if msg:
                errors.append(f"Node {node.id} {field_name}: {msg}")

    adj: dict[str, list[str]] = {nid: [] for nid in node_set}
    indegree: dict[str, int] = {nid: 0 for nid in node_set}
    connected: set[str] = set()

    for edge in roadmap.edges:
        if edge.from_node not in node_set or edge.to not in node_set:
            errors.append(f"Edge {edge.from_node}->{edge.to} references unknown node")
            continue
        if edge.from_node == edge.to:
            errors.append(f"Self-loop detected on node {edge.from_node}")
            continue
        adj[edge.from_node].append(edge.to)
        indegree[edge.to] += 1
        connected.add(edge.from_node)
        connected.add(edge.to)

    if len(roadmap.nodes) > 1:
        orphans = sorted(node_set - connected)
        if orphans:
            errors.append(f"Orphan nodes without edges: {', '.join(orphans)}")

    queue: deque[str] = deque(nid for nid, deg in indegree.items() if deg == 0)
    visited = 0
    while queue:
        curr = queue.popleft()
        visited += 1
        for nxt in adj[curr]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                queue.append(nxt)

    if visited != len(node_set):
        errors.append("Roadmap graph contains a cycle")

    return errors
