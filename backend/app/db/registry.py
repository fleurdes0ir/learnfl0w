"""Auto-discover SQLAlchemy models across domain modules and legacy app.models."""

import importlib
import pkgutil
from types import ModuleType


def _import_submodules(package: ModuleType, suffix: str | None = None) -> list[str]:
    imported: list[str] = []
    if not hasattr(package, "__path__"):
        return imported
    for info in sorted(pkgutil.iter_modules(package.__path__), key=lambda item: item.name):
        if suffix is not None and not info.ispkg:
            continue
        target = (
            f"{package.__name__}.{info.name}.{suffix}"
            if suffix is not None
            else f"{package.__name__}.{info.name}"
        )
        try:
            importlib.import_module(target)
        except ModuleNotFoundError as exc:
            if exc.name == target:
                continue
            raise
        imported.append(target)
    return imported


def load_all_models() -> list[str]:
    """Import shared app.ai.models, legacy app.models.*, and app.modules.*.models."""
    loaded: list[str] = []
    try:
        importlib.import_module("app.ai.models")
    except ModuleNotFoundError as exc:
        if exc.name != "app.ai.models":
            raise
    else:
        loaded.append("app.ai.models")

    try:
        legacy_pkg = importlib.import_module("app.models")
    except ModuleNotFoundError as exc:
        if exc.name != "app.models":
            raise
    else:
        loaded.extend(_import_submodules(legacy_pkg))

    modules_pkg = importlib.import_module("app.modules")
    loaded.extend(_import_submodules(modules_pkg, suffix="models"))
    return loaded
