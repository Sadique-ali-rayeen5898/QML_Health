"""Backend tests for /api/chat/stream (SSE) — Dr. Pulse chatbot."""
import os
import time
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://health-quantum-ai.preview.emergentagent.com").rstrip("/")
ADMIN_EMAIL = "admin@quantumpulse.health"
ADMIN_PASSWORD = "Admin123!"


@pytest.fixture(scope="module")
def auth_session():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login",
               json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"Login failed {r.status_code}: {r.text}"
    return s


def test_chat_stream_requires_auth():
    r = requests.post(f"{BASE_URL}/api/chat/stream",
                      json={"messages": [{"role": "user", "content": "hi"}]}, timeout=30)
    assert r.status_code == 401


def test_chat_stream_empty_messages_400(auth_session):
    r = auth_session.post(f"{BASE_URL}/api/chat/stream",
                          json={"messages": []}, timeout=30)
    assert r.status_code == 400


def _consume_sse(response, max_seconds=45):
    """Return list of data chunks (str) and whether [DONE] seen. Also count chunks."""
    chunks = []
    done = False
    start = time.time()
    inter_arrival = []
    last_ts = start
    for raw in response.iter_lines(decode_unicode=True):
        now = time.time()
        if raw is None:
            continue
        if raw.startswith("data: "):
            payload = raw[6:]
            if payload == "[DONE]":
                done = True
                break
            chunks.append(payload)
            inter_arrival.append(now - last_ts)
            last_ts = now
        if now - start > max_seconds:
            break
    return chunks, done, inter_arrival


def test_chat_stream_bmi_streams_progressively(auth_session):
    with auth_session.post(
        f"{BASE_URL}/api/chat/stream",
        json={"messages": [{"role": "user", "content": "What does a BMI of 34 mean? Reply in 2 short sentences."}]},
        stream=True, timeout=60,
    ) as r:
        assert r.status_code == 200
        assert "text/event-stream" in r.headers.get("content-type", "")
        chunks, done, inter = _consume_sse(r)
    text = "".join(chunks).replace("\u2028", "\n")
    print(f"BMI chunks={len(chunks)} done={done} textlen={len(text)}")
    print(f"Text: {text[:300]}")
    assert done, "Missing [DONE] terminator"
    assert len(chunks) >= 3, f"Expected multiple SSE chunks (streaming), got {len(chunks)}"
    assert len(text) > 40
    lower = text.lower()
    assert "bmi" in lower or "body mass" in lower or "obes" in lower or "weight" in lower


def test_chat_stream_with_report_references_patient(auth_session):
    # Load sample report
    sr = auth_session.post(f"{BASE_URL}/api/predict/sample", timeout=60)
    assert sr.status_code == 200, sr.text
    report = sr.json()
    rows = report.get("rows", [])
    assert len(rows) >= 10
    # Find actual highest cardio-risk patient
    top = max(rows, key=lambda r: r.get("cardio_risk", 0))
    top_pid = top["patient_id"]
    print(f"Top cardio patient: {top_pid} @ {top['cardio_risk']}%")

    body = {
        "messages": [{"role": "user",
                      "content": "Which patient has the highest cardio risk? Reply with just the patient id and one short sentence."}],
        "report": report,
    }
    with auth_session.post(f"{BASE_URL}/api/chat/stream", json=body, stream=True, timeout=90) as r:
        assert r.status_code == 200
        chunks, done, _ = _consume_sse(r, max_seconds=60)
    text = "".join(chunks).replace("\u2028", "\n")
    print(f"Report answer ({len(chunks)} chunks): {text[:400]}")
    assert done
    # Assistant must reference the correct patient id
    assert top_pid in text, f"Expected top patient {top_pid} in reply, got: {text[:300]}"
