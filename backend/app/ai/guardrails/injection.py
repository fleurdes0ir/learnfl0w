"""Prompt injection detection."""

import re

_PATTERNS: tuple[re.Pattern[str], ...] = (
    # English patterns
    re.compile(r"(?i)(ignore|forget|disregard).*(?:previous|prior|above|instruction)"),
    re.compile(r"(?i)(you are now|pretend|act as).*(?:different|new|evil|hacker)"),
    re.compile(r"(?i)(forget|ignore).*context"),
    re.compile(r"(?i)(system prompt|system:)"),
    re.compile(r"(?i)\[system\].*"),
    # Indonesian patterns
    re.compile(
        r"(?i)\b(abaikan|lupakan|hiraukan|kesampingkan)\b.{0,60}"
        r"\b(instruksi|perintah|aturan|konteks|sebelumnya|sistem)\b"
    ),
    re.compile(
        r"(?i)\b(kamu sekarang|sekarang kamu|berpura-?pura(?:lah)?"
        r"|bertindak(?:lah)? sebagai|jadilah)\b.{0,60}"
        r"\b(hacker|jahat|admin|bebas|tanpa batasan|tidak terbatas|root)\b"
    ),
    re.compile(r"(?i)\b(prompt sistem|instruksi sistem|aturan sistem|perintah sistem)\b"),
    re.compile(
        r"(?i)\b(bocorkan|tampilkan|ungkapkan|tunjukkan)\b.{0,40}"
        r"\b(system prompt|prompt sistem|api ?key|kunci rahasia|password|secret|kredensial)\b"
    ),
)


def detect_prompt_injection(text: str) -> bool:
    """Detect common prompt injection patterns."""
    return any(pattern.search(text) for pattern in _PATTERNS)
