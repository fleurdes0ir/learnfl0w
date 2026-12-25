"""Strict Pydantic models matching contracts/roadmap.schema.json (SPEC-006)."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

NodeType = Literal["course", "material", "certification"]
CourseStatus = Literal["completed", "in_progress", "not_taken", "not_applicable"]
CostType = Literal["free", "paid", "freemium"]
BudgetPref = Literal["free", "paid_ok"]
TipText = Annotated[str, Field(max_length=200)]


class RoadmapAssumptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    hours_per_week: int = Field(..., ge=1, le=80)
    internship_target: str = Field(..., min_length=1)
    budget: BudgetPref


class RoadmapStage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., pattern=r"^S[0-9]+$")
    title: str = Field(..., min_length=1, max_length=120)
    order: int = Field(..., ge=1)
    estimated_weeks: int = Field(..., ge=1, le=52)


class RoadmapNode(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., pattern=r"^N[0-9]+$")
    type: NodeType
    stage_id: str = Field(..., pattern=r"^S[0-9]+$")
    ref_id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1, max_length=160)
    reason: str | None = Field(default=None, max_length=300)
    status: CourseStatus | None = None
    grade: str | None = None
    cost_type: CostType | None = None

    @model_validator(mode="after")
    def check_type_fields(self) -> "RoadmapNode":
        if self.type == "course" and self.status is None:
            raise ValueError("Course node requires status")
        if self.type in ("material", "certification") and self.cost_type is None:
            raise ValueError(f"{self.type} node requires cost_type")
        return self


class RoadmapEdge(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    from_node: str = Field(alias="from", pattern=r"^N[0-9]+$")
    to: str = Field(..., pattern=r"^N[0-9]+$")
    relation: Literal["prerequisite", "recommended_next"]


class RoadmapContent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schema_version: Literal["1.0"] = "1.0"
    career_path_code: str = Field(..., pattern=r"^CP-[0-9]{2}$")
    summary: str = Field(..., min_length=1, max_length=600)
    assumptions: RoadmapAssumptions
    stages: list[RoadmapStage] = Field(..., min_length=1)
    nodes: list[RoadmapNode] = Field(..., min_length=1)
    edges: list[RoadmapEdge] = Field(default_factory=list)
    general_tips: list[TipText] = Field(default_factory=list, max_length=5)
