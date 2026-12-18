"""Login and password-reset requests are rate limited per account and address."""

import pytest

from app.core.rate_limit import RateLimiter, login_limiter, reset_email_limiter


@pytest.fixture(autouse=True)
def clear_limiters():
    login_limiter._hits.clear()
    reset_email_limiter._hits.clear()
    yield
    login_limiter._hits.clear()
    reset_email_limiter._hits.clear()


def _login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_five_wrong_passwords_then_locked_out(client, make):
    u = make.user(make.org(), "Sarah")
    for _ in range(5):
        assert _login(client, u.email, "wrong").status_code == 401
    r = _login(client, u.email, "pw")  # even the right password waits now
    assert r.status_code == 429
    assert int(r.headers["Retry-After"]) > 0


def test_successful_login_clears_failures(client, make):
    u = make.user(make.org(), "Ben")
    for _ in range(4):
        _login(client, u.email, "wrong")
    assert _login(client, u.email, "pw").status_code == 200
    for _ in range(4):
        assert _login(client, u.email, "wrong").status_code == 401


def test_lockout_is_per_account(client, make):
    org = make.org()
    a, b = make.user(org, "Maya"), make.user(org, "Omar")
    for _ in range(5):
        _login(client, a.email, "wrong")
    assert _login(client, a.email, "pw").status_code == 429
    assert _login(client, b.email, "pw").status_code == 200


def test_reset_emails_are_limited(client, make):
    u = make.user(make.org(), "Leo")
    for _ in range(5):
        assert client.post("/api/auth/forgot-password", json={"email": u.email}).status_code == 200
    assert client.post("/api/auth/forgot-password", json={"email": u.email}).status_code == 429


def test_window_expires(monkeypatch):
    lim = RateLimiter(max_attempts=1, window_seconds=60)
    now = [1000.0]
    monkeypatch.setattr("app.core.rate_limit.time.monotonic", lambda: now[0])
    lim.hit("k")
    with pytest.raises(Exception):
        lim.check("k")
    now[0] += 61
    lim.check("k")  # no exception
