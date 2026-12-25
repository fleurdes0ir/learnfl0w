"""Aggregates all v1 routers from a sorted module registry."""

import importlib
from typing import cast

from fastapi import APIRouter

# Sorted tuple of module paths exposing `router: APIRouter` (rule R4).
ROUTER_MODULES: tuple[str, ...] = (
    "app.modules.accounts.router",
    "app.modules.analytics.router",
    "app.modules.catalog.router",
    "app.modules.conversations.router",
    "app.modules.profile.router",
    "app.modules.roadmaps.router",
)

api_v1 = APIRouter(prefix="/api/v1")
for _module_path in ROUTER_MODULES:
    _router = cast(APIRouter, importlib.import_module(_module_path).router)
    api_v1.include_router(_router)
