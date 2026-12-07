"""Prompt injection detection."""

import re


_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(?i)(ignore|forget|disregard).*(?:previous|prior|above|instruction)"),
    re.compile(r"(?i)(you are now|pretend|act as).*(?:different|new|evil|hacker)"),
    re.compile(r"(?i)(forget|ignore).*context"),
    re.compile(r"(?i)(system prompt|system:)"),
    re.compile(r"(?i)\[system\].*"),
)


def detect_prompt_injection(text: str) -> bool:
    """Detect common prompt injection patterns."""
    return any(pattern.search(text) for pattern in _PATTERNS)
