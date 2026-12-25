"""Auto-discover SQLAlchemy models across shared AI models and domain modules."""

import importlib
import pkgutil
from types import ModuleType


def _import_submodules(package: ModuleType, suffix: str) -> list[str]:
    imported: list[str] = []
    if not hasattr(package, "__path__"):
        return imported
    for info in sorted(pkgutil.iter_modules(package.__path__), key=lambda item: item.name):
        if not info.ispkg:
            continue
        target = f"{package.__name__}.{info.name}.{suffix}"
        try:
            importlib.import_module(target)
        except ModuleNotFoundError as exc:
            if exc.name == target:
                continue
            raise
        imported.append(target)
    return imported


def load_all_models() -> list[str]:
    """Import shared app.ai.models and domain app.modules.*.models modules."""
    loaded: list[str] = []
    importlib.import_module("app.ai.models")
    loaded.append("app.ai.models")
    modules_pkg = importlib.import_module("app.modules")
    loaded.extend(_import_submodules(modules_pkg, suffix="models"))
    return loaded
