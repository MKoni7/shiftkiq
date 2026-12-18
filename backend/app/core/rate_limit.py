"""Small in-memory rate limiter for sensitive endpoints (login, password reset).

Keys are counted in a sliding time window. State lives in this process, so it
resets on restart and is per worker process; for several servers behind a load
balancer, move it to a shared store such as Redis.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict

from fastapi import HTTPException, status


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> Deque[float]:
        hits = self._hits[key]
        while hits and now - hits[0] >= self.window:
            hits.popleft()
        return hits

    def check(self, key: str) -> None:
        """Raise 429 if *key* has used up its attempts in the current window."""
        now = time.monotonic()
        with self._lock:
            hits = self._prune(key, now)
            if len(hits) >= self.max_attempts:
                retry_after = int(self.window - (now - hits[0])) + 1
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many attempts. Please wait a few minutes and try again.",
                    headers={"Retry-After": str(retry_after)},
                )

    def hit(self, key: str) -> None:
        with self._lock:
            self._prune(key, time.monotonic()).append(time.monotonic())

    def reset(self, key: str) -> None:
        with self._lock:
            self._hits.pop(key, None)


# 5 wrong passwords per account and address in 15 minutes.
login_limiter = RateLimiter(max_attempts=5, window_seconds=15 * 60)
# 5 reset emails per account and address per hour.
reset_email_limiter = RateLimiter(max_attempts=5, window_seconds=60 * 60)
