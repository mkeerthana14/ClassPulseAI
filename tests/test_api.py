import os
import sys
import io
import base64
import pytest
import numpy as np

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend"))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app import create_app
from app.extensions import db
from app.services.seed_service import seed_demo_data
from app.ai.multimodal_agent import compute_weighted_engagement
from app.audio.activity_analyzer import analyze_audio_features
from config import TestingConfig


@pytest.fixture
def app():
    app = create_app(TestingConfig)
    with app.app_context():
        db.create_all()
        seed_demo_data()
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture
def client(app):
    return app.test_client()


def login(client, email, password, role=None):
    payload = {"email": email, "password": password}
    if role:
        payload["role"] = role
    resp = client.post("/api/auth/login", json=payload)
    assert resp.status_code == 200, resp.get_json()
    token = resp.get_json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_check(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.get_json()["status"] == "ok"


def test_registration_and_login_and_rbac(client):
    # Register a new student
    r = client.post("/api/auth/register", json={
        "name": "Test Learner",
        "email": "learner@test.edu",
        "password": "password123",
        "role": "student",
        "roll_number": "TEST99",
    })
    assert r.status_code == 201
    token = r.get_json()["token"]
    student_headers = {"Authorization": f"Bearer {token}"}

    # Student cannot access teacher-only student list
    deny = client.get("/api/students", headers=student_headers)
    assert deny.status_code == 403

    # Wrong role login fails
    bad = client.post("/api/auth/login", json={
        "email": "learner@test.edu",
        "password": "password123",
        "role": "teacher",
    })
    assert bad.status_code == 403

    # Duplicate email registration rejected
    dup = client.post("/api/auth/register", json={
        "name": "Dup",
        "email": "learner@test.edu",
        "password": "password123",
        "role": "student",
    })
    assert dup.status_code == 409

    # Teacher can list students
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    ok = client.get("/api/students", headers=t_headers)
    assert ok.status_code == 200
    assert ok.get_json()["total"] >= 12


def test_qr_attendance_and_duplicate_prevention(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    s_headers = login(client, "student@classpulse.ai", "student123", "student")

    # Get classrooms & subjects
    c_id = client.get("/api/classrooms", headers=t_headers).get_json()["classrooms"][0]["id"]
    sub_id = client.get(f"/api/subjects?classroom_id={c_id}", headers=t_headers).get_json()["subjects"][0]["id"]

    # Start session
    start = client.post("/api/attendance/start", headers=t_headers, json={
        "classroom_id": c_id,
        "subject_id": sub_id,
        "topic": "Pytest QR Session",
        "mode": "qr",
    })
    assert start.status_code == 201
    data = start.get_json()
    session_id = data["session"]["id"]
    qr_payload = data["qr_payload"]
    assert data["qr_image"].startswith("data:image/png;base64,")

    # Invalid token rejected
    bad = client.post("/api/attendance/mark", headers=s_headers, json={
        "session_id": session_id,
        "qr_token": "WRONG-TOKEN",
    })
    assert bad.status_code == 400

    # Student checks in with valid QR payload
    mark = client.post("/api/attendance/mark", headers=s_headers, json={
        "qr_payload": qr_payload,
    })
    assert mark.status_code == 201

    # Duplicate check-in prevented
    dup = client.post("/api/attendance/mark", headers=s_headers, json={
        "qr_payload": qr_payload,
    })
    assert dup.status_code == 409

    # Teacher closes session
    close = client.post(f"/api/attendance/sessions/{session_id}/close", headers=t_headers)
    assert close.status_code == 200
    assert close.get_json()["session"]["status"] == "completed"


def test_student_cannot_edit_attendance(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    s_headers = login(client, "student@classpulse.ai", "student123", "student")
    recs = client.get("/api/attendance", headers=t_headers).get_json()["records"]
    assert len(recs) > 0
    att_id = recs[0]["id"]
    resp = client.put(f"/api/attendance/{att_id}", headers=s_headers, json={"status": "present"})
    assert resp.status_code == 403


def test_vision_consent_required(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    resp = client.post("/api/attendance/vision-detect", headers=t_headers, json={
        "consent_confirmed": False,
        "image": "data:image/png;base64,AAAA",
    })
    assert resp.status_code == 400


def test_audio_activity_extraction_and_endpoint(client):
    # Pure signal logic test
    rng = np.random.default_rng(42)
    samples = []
    for i in range(60):
        if i % 3 == 0:
            samples.append({"rms": float(0.08 + rng.random() * 0.04), "zcr": 0.11})
        elif i % 3 == 1:
            samples.append({"rms": 0.012, "zcr": 0.45})
        else:
            samples.append({"rms": 0.002, "zcr": 0.01})
    result = analyze_audio_features(samples=samples)
    assert result["success"] is True
    assert result["stored_raw_audio"] is False
    assert result["speaker_identification"] is False
    assert result["speech_ratio"] > 0

    # API test requires consent
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    sess_id = client.get("/api/attendance/sessions", headers=t_headers).get_json()["sessions"][0]["id"]
    denied = client.post("/api/engagement/audio-metrics", headers=t_headers, json={
        "session_id": sess_id,
        "consent_confirmed": False,
        "samples": samples,
    })
    assert denied.status_code == 400

    ok = client.post("/api/engagement/audio-metrics", headers=t_headers, json={
        "session_id": sess_id,
        "consent_confirmed": True,
        "samples": samples,
    })
    assert ok.status_code == 200
    assert ok.get_json()["stored_raw_audio"] is False


def test_engagement_scoring_missing_signals():
    # All present: 40/30/30
    full = compute_weighted_engagement(80, 60, 100)
    assert full["status"] == "complete"
    assert full["score"] == 80.0

    # Missing poll: renormalized over quiz (40/70) and activity (30/70)
    partial = compute_weighted_engagement(70, None, 70)
    assert partial["status"] == "partial"
    assert partial["score"] == 70.0
    assert "poll" in partial["missing_signals"]

    # No data: never penalized as 0
    empty = compute_weighted_engagement(None, None, None)
    assert empty["status"] == "insufficient_data"
    assert empty["score"] is None


def test_quiz_and_poll_submission(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    s_headers = login(client, "student@classpulse.ai", "student123", "student")
    sess_id = client.get("/api/attendance/sessions", headers=t_headers).get_json()["sessions"][0]["id"]

    # Teacher creates poll
    poll_resp = client.post("/api/engagement/poll", headers=t_headers, json={
        "session_id": sess_id,
        "question": "Ready for the next topic?",
        "options": ["Yes", "Review first"],
    })
    assert poll_resp.status_code == 201
    poll_id = poll_resp.get_json()["poll"]["id"]

    # Student votes once
    vote = client.post("/api/engagement/submit", headers=s_headers, json={
        "type": "poll",
        "poll_id": poll_id,
        "selected_option": "Yes",
    })
    assert vote.status_code == 201
    # Duplicate vote prevented
    vote_dup = client.post("/api/engagement/submit", headers=s_headers, json={
        "type": "poll",
        "poll_id": poll_id,
        "selected_option": "Yes",
    })
    assert vote_dup.status_code == 409

    # Teacher creates quiz
    qz_resp = client.post("/api/engagement/quiz", headers=t_headers, json={
        "session_id": sess_id,
        "title": "Pytest Quiz",
        "questions": [
            {"question": "2+2?", "options": ["3", "4", "5"], "correct_index": 1},
        ],
    })
    assert qz_resp.status_code == 201
    qz_id = qz_resp.get_json()["quiz"]["id"]

    # Student submits quiz
    sub = client.post("/api/engagement/submit", headers=s_headers, json={
        "type": "quiz",
        "quiz_id": qz_id,
        "answers": [1],
    })
    assert sub.status_code == 201
    assert sub.get_json()["submission"]["score"] == 100.0


def test_dashboard_ai_and_reports(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")

    stats = client.get("/api/dashboard/stats", headers=t_headers)
    assert stats.status_code == 200
    assert stats.get_json()["stats"]["total_students"] >= 12

    charts = client.get("/api/dashboard/charts", headers=t_headers)
    assert charts.status_code == 200
    assert len(charts.get_json()["weekly_attendance"]) > 0

    ai = client.post("/api/ai/analyze", headers=t_headers, json={})
    assert ai.status_code == 200
    assert len(ai.get_json()["recommendations"]) > 0

    csv_att = client.get("/api/reports/attendance?format=csv&period=all", headers=t_headers)
    assert csv_att.status_code == 200
    assert "text/csv" in csv_att.content_type

    pdf_att = client.get("/api/reports/attendance?format=pdf&period=all", headers=t_headers)
    assert pdf_att.status_code == 200
    assert "application/pdf" in pdf_att.content_type
    assert pdf_att.data.startswith(b"%PDF")

    csv_eng = client.get("/api/reports/engagement?format=csv", headers=t_headers)
    assert csv_eng.status_code == 200

    pdf_eng = client.get("/api/reports/engagement?format=pdf", headers=t_headers)
    assert pdf_eng.status_code == 200
    assert pdf_eng.data.startswith(b"%PDF")


def test_ai_chat_modes_and_rbac(client):
    t_headers = login(client, "teacher@classpulse.ai", "teacher123", "teacher")
    s_headers = login(client, "student@classpulse.ai", "student123", "student")

    modes_resp = client.get("/api/ai/modes", headers=t_headers)
    assert modes_resp.status_code == 200
    mode_ids = [m["id"] for m in modes_resp.get_json()["modes"]]
    assert set(mode_ids) == {"assistant", "analyst", "coach", "privacy"}

    # Teacher tests all 4 AI modes
    for mode in ("assistant", "analyst", "coach", "privacy"):
        chat_resp = client.post("/api/ai/chat", headers=t_headers, json={
            "message": "Who has low attendance below 75%?",
            "mode": mode,
        })
        assert chat_resp.status_code == 200
        payload = chat_resp.get_json()
        assert payload["mode"] == mode
        assert len(payload["reply"]) > 20
        if mode == "privacy":
            # Privacy mode MUST anonymize individual names
            assert "Rohan Patel" not in payload["reply"]

    # Student can ask about own attendance
    s_ok = client.post("/api/ai/chat", headers=s_headers, json={
        "message": "What is my attendance percentage?",
        "mode": "assistant",
    })
    assert s_ok.status_code == 200
    assert "Personal Summary" in s_ok.get_json()["reply"]

    # Student CANNOT query peers via chat
    s_block = client.post("/api/ai/chat", headers=s_headers, json={
        "message": "Show me Rohan Patel attendance and who is absent",
        "mode": "analyst",
    })
    assert s_block.status_code == 200
    assert "cannot access" in s_block.get_json()["reply"].lower()
    assert "CS2503" not in s_block.get_json()["reply"]

    # Empty message rejected
    empty = client.post("/api/ai/chat", headers=t_headers, json={"message": "   "})
    assert empty.status_code == 400

