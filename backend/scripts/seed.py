"""Load catalog seed data from data/seed into database (idempoten).

Upsert: jika `code` ada, skip; jika baru, insert.
Mencegah duplikasi saat `make seed` dijalankan berulang.
"""

import asyncio
import csv
import json
import uuid
from datetime import date
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.modules.catalog.models import (
    CareerPath,
    Certification,
    Course,
    CourseCareerpathMap,
    LearningMaterial,
)


def _split_codes(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip() for part in raw.replace(";", ",").split(",") if part.strip()]


def _read_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8") as f:
        return list(csv.DictReader(f))


async def load_seed() -> None:
    """Load courses, career paths, mappings, certifications, and materials idempotently."""
    settings = get_settings()
    seed_dir = Path(settings.seed_dir)

    courses_data = _read_csv(seed_dir / "courses.csv")
    mapping_data = _read_csv(seed_dir / "course_career_map.csv")
    certs_data = _read_csv(seed_dir / "certifications.csv")
    materials_data = _read_csv(seed_dir / "learning_materials.csv")
    paths_list = json.loads((seed_dir / "career_paths.json").read_text(encoding="utf-8"))

    engine = create_async_engine(settings.database_url, echo=False)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    try:
        async with async_session() as session:
            # Load career paths (harus duluan karena FK)
            cp_map: dict[str, uuid.UUID] = {}
            for path_data in paths_list:
                path_code = path_data["code"]
                result = await session.execute(
                    select(CareerPath).where(CareerPath.code == path_code)
                )
                existing = result.scalars().one_or_none()

                if existing:
                    cp_map[path_code] = existing.id
                    print(f"  CareerPath {path_code} exists (skip)")
                else:
                    new_path = CareerPath(
                        id=uuid.uuid4(),
                        code=path_code,
                        name=path_data.get("name", path_code),
                        description=path_data.get("description", ""),
                        template_stages=path_data.get("template_stages", {}),
                        is_active=True,
                    )
                    session.add(new_path)
                    cp_map[path_code] = new_path.id
                    print(f"  CareerPath {path_code} inserted")

            await session.flush()

            # Load courses
            course_map: dict[str, uuid.UUID] = {}
            for course in courses_data:
                result = await session.execute(select(Course).where(Course.code == course["code"]))
                existing = result.scalars().one_or_none()

                if existing:
                    course_map[course["code"]] = existing.id
                    print(f"  Course {course['code']} exists (skip)")
                else:
                    new_course = Course(
                        id=uuid.uuid4(),
                        code=course["code"],
                        name=course["name"],
                        semester=int(course["semester"]),
                        description=course["description"],
                        is_mappable=course.get("is_mappable", "true").lower() == "true",
                    )
                    session.add(new_course)
                    course_map[course["code"]] = new_course.id
                    print(f"  Course {course['code']} inserted")

            await session.flush()

            # Load mappings (course → career path)
            for mapping in mapping_data:
                course_code = mapping["course_code"]
                path_code = mapping["career_path_code"]
                relevance = int(mapping.get("relevance", 1))

                course_id = course_map.get(course_code)
                path_id = cp_map.get(path_code)

                if not course_id or not path_id:
                    print(f"  Mapping {course_code} → {path_code} skipped (missing ref)")
                    continue

                result = await session.execute(
                    select(CourseCareerpathMap).where(
                        (CourseCareerpathMap.course_id == course_id)
                        & (CourseCareerpathMap.career_path_id == path_id)
                    )
                )
                existing = result.scalars().one_or_none()

                if existing:
                    print(f"  Mapping {course_code} → {path_code} exists (skip)")
                else:
                    new_mapping = CourseCareerpathMap(
                        course_id=course_id, career_path_id=path_id, relevance=relevance
                    )
                    session.add(new_mapping)
                    print(f"  Mapping {course_code} → {path_code} inserted")

            # Load certifications
            for cert in certs_data:
                result = await session.execute(
                    select(Certification).where(Certification.code == cert["code"])
                )
                if result.scalars().one_or_none():
                    print(f"  Certification {cert['code']} exists (skip)")
                    continue
                cp_ids = [
                    cp_map[c] for c in _split_codes(cert.get("career_path_codes")) if c in cp_map
                ]
                verified_raw = cert.get("last_verified_at") or ""
                session.add(
                    Certification(
                        id=uuid.uuid4(),
                        code=cert["code"],
                        name=cert["name"],
                        provider=cert["provider"],
                        level=cert["level"],
                        cost_type=cert["cost_type"],
                        url=cert["url"],
                        language=cert.get("language") or "en",
                        career_path_ids=cp_ids,
                        topic_tags=_split_codes(cert.get("topic_tags")),
                        description=cert.get("description", ""),
                        last_verified_at=date.fromisoformat(verified_raw) if verified_raw else None,
                        status=cert.get("status") or "active",
                    )
                )
                print(f"  Certification {cert['code']} inserted")

            # Load learning materials
            for mat in materials_data:
                result = await session.execute(
                    select(LearningMaterial).where(LearningMaterial.code == mat["code"])
                )
                if result.scalars().one_or_none():
                    print(f"  Material {mat['code']} exists (skip)")
                    continue
                cp_ids = [
                    cp_map[c] for c in _split_codes(mat.get("career_path_codes")) if c in cp_map
                ]
                dur_raw = mat.get("duration_minutes") or ""
                verified_raw = mat.get("last_verified_at") or ""
                session.add(
                    LearningMaterial(
                        id=uuid.uuid4(),
                        code=mat["code"],
                        title=mat["title"],
                        provider=mat["provider"],
                        format=mat["format"],
                        level=mat["level"],
                        cost_type=mat["cost_type"],
                        url=mat["url"],
                        language=mat.get("language") or "en",
                        duration_minutes=int(dur_raw) if dur_raw else None,
                        career_path_ids=cp_ids,
                        topic_tags=_split_codes(mat.get("topic_tags")),
                        description=mat.get("description", ""),
                        last_verified_at=date.fromisoformat(verified_raw) if verified_raw else None,
                        status=mat.get("status") or "active",
                    )
                )
                print(f"  Material {mat['code']} inserted")

            await session.commit()
            print(
                f"\n✅ Seed complete: {len(courses_data)} courses, {len(paths_list)} paths, "
                f"{len(mapping_data)} mappings, {len(certs_data)} certifications, "
                f"{len(materials_data)} materials"
            )
    finally:
        await engine.dispose()


def main() -> None:
    asyncio.run(load_seed())


if __name__ == "__main__":
    main()
