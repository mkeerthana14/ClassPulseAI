"""
Multimodal AI Agent & Signal Fusion Engine (Milestone 4).

Design Principles:
- Transparent, explainable engagement scoring using ONLY voluntary participation data:
    * Quiz participation:      40%
    * Poll participation:      30%
    * Classroom activities:    30%
- Handles missing signals gracefully: if a modality has no recorded activity
  (e.g., no poll was launched), its weight is redistributed across available
  signals and the confidence/coverage flag explicitly indicates missing data.
- Missing data is NEVER penalized as negative engagement.
- Attendance, optional camera presence count, and optional aggregated audio
  activity are reported as contextual classroom signals — NEVER used to judge
  individual student attentiveness or facial expressions.
"""

from __future__ import annotations
import numpy as np

try:
    from sklearn.linear_model import LinearRegression
    SKLEARN_AVAILABLE = True
except (ImportError, OSError):
    LinearRegression = None
    SKLEARN_AVAILABLE = False

from app.models import (
    ClassSession,
    Attendance,
    Quiz,
    QuizResponse,
    Poll,
    PollResponse,
    EngagementRecord,
    Student,
)

BASE_WEIGHTS = {
    "quiz": 0.40,
    "poll": 0.30,
    "activity": 0.30,
}


def compute_weighted_engagement(
    quiz_pct: float | None,
    poll_pct: float | None,
    activity_pct: float | None,
) -> dict:
    """
    Fuse available voluntary participation signals using base weights (40/30/30).
    Re-normalizes weights over available signals so missing signals are not
    treated as zero engagement.
    """
    signals = {
        "quiz": quiz_pct,
        "poll": poll_pct,
        "activity": activity_pct,
    }
    available = {k: float(np.clip(v, 0.0, 100.0)) for k, v in signals.items() if v is not None}
    missing = [k for k, v in signals.items() if v is None]

    if not available:
        return {
            "score": None,
            "status": "insufficient_data",
            "effective_weights": {},
            "available_signals": [],
            "missing_signals": missing,
            "coverage_pct": 0.0,
            "explanation": (
                "No voluntary participation signals (quizzes, polls, or classroom activities) "
                "have been recorded yet. Missing signals are not treated as negative engagement."
            ),
        }

    total_weight = sum(BASE_WEIGHTS[k] for k in available)
    effective_weights = {k: round(BASE_WEIGHTS[k] / total_weight, 3) for k in available}
    weighted_score = sum(available[k] * (BASE_WEIGHTS[k] / total_weight) for k in available)
    coverage_pct = round(total_weight * 100.0, 1)

    if len(available) == 3:
        status = "complete"
    elif len(available) == 2:
        status = "partial"
    else:
        status = "limited"

    parts = [
        f"{k.title()} participation ({round(available[k], 1)}%, weight {int(round(effective_weights[k]*100))}%)"
        for k in available
    ]
    missing_note = (
        f" Missing signals excluded without penalty: {', '.join(missing)}."
        if missing
        else ""
    )

    return {
        "score": round(weighted_score, 1),
        "status": status,
        "effective_weights": effective_weights,
        "available_signals": list(available.keys()),
        "missing_signals": missing,
        "coverage_pct": coverage_pct,
        "explanation": "Engagement computed from " + "; ".join(parts) + "." + missing_note,
    }


def analyze_session(session: ClassSession) -> dict:
    """Run full privacy-preserving multimodal analysis for a single class session."""
    enrolled_students = Student.query.filter_by(classroom_id=session.classroom_id).all()
    enrolled_count = len(enrolled_students)

    # 1. Attendance context
    att_records = Attendance.query.filter_by(session_id=session.id).all()
    present_count = sum(1 for a in att_records if a.status in ("present", "late"))
    absent_count = max(0, enrolled_count - present_count)
    attendance_rate = round((present_count / enrolled_count) * 100.0, 1) if enrolled_count else None

    # 2. Quiz participation & performance
    quizzes = Quiz.query.filter_by(session_id=session.id).all()
    quiz_pct = None
    quiz_avg_score = None
    if quizzes and enrolled_count:
        quiz_ids = [q.id for q in quizzes]
        responses = QuizResponse.query.filter(QuizResponse.quiz_id.in_(quiz_ids)).all()
        unique_participants = len({r.student_id for r in responses})
        expected_base = max(1, present_count or enrolled_count)
        quiz_pct = round(min(100.0, (unique_participants / expected_base) * 100.0), 1)
        if responses:
            quiz_avg_score = round(sum(r.score for r in responses) / len(responses), 1)

    # 3. Poll participation
    polls = Poll.query.filter_by(session_id=session.id).all()
    poll_pct = None
    if polls and enrolled_count:
        poll_ids = [p.id for p in polls]
        p_responses = PollResponse.query.filter(PollResponse.poll_id.in_(poll_ids)).all()
        unique_voters = len({r.student_id for r in p_responses})
        expected_base = max(1, present_count or enrolled_count)
        poll_pct = round(min(100.0, (unique_voters / expected_base) * 100.0), 1)

    # 4. Voluntary classroom activities
    activities = EngagementRecord.query.filter_by(
        session_id=session.id, activity_type="activity"
    ).all()
    activity_pct = None
    if activities and enrolled_count:
        unique_act = len({a.student_id for a in activities if a.student_id is not None})
        expected_base = max(1, present_count or enrolled_count)
        activity_pct = round(min(100.0, (unique_act / expected_base) * 100.0), 1)

    fusion = compute_weighted_engagement(quiz_pct, poll_pct, activity_pct)

    # 5. Optional contextual signals (NOT included in student attention score)
    vision_context = None
    if session.vision_enabled and session.vision_presence_count is not None:
        vision_context = {
            "enabled": True,
            "anonymous_face_count": session.vision_presence_count,
            "identity_used": False,
            "note": "Anonymous room presence count only; no facial expression analysis.",
        }

    audio_context = None
    if session.audio_enabled and session.audio_speech_ratio is not None:
        audio_context = {
            "enabled": True,
            "avg_level_db": round(session.audio_avg_level_db, 2) if session.audio_avg_level_db is not None else None,
            "speech_activity_pct": round(session.audio_speech_ratio * 100.0, 1),
            "background_noise_pct": round((session.audio_noise_ratio or 0.0) * 100.0, 1),
            "note": "Classroom-level aggregate only; never treated as proof of individual attention.",
        }

    return {
        "session_id": session.id,
        "topic": session.topic,
        "classroom_name": session.classroom.name if session.classroom else None,
        "subject_name": session.subject.name if session.subject else None,
        "session_date": session.session_date.isoformat() if session.session_date else None,
        "attendance": {
            "enrolled": enrolled_count,
            "present": present_count,
            "absent": absent_count,
            "rate_pct": attendance_rate,
        },
        "participation": {
            "quiz_participation_pct": quiz_pct,
            "quiz_average_score_pct": quiz_avg_score,
            "poll_participation_pct": poll_pct,
            "activity_participation_pct": activity_pct,
        },
        "engagement": fusion,
        "contextual_signals": {
            "vision": vision_context or {"enabled": False, "note": "Optional vision module disabled."},
            "audio": audio_context or {"enabled": False, "note": "Optional audio module disabled."},
        },
        "privacy_guarantee": (
            "Scoring uses only voluntary quiz, poll, and activity participation. "
            "No facial expressions, biometric IDs, or voice recordings are used."
        ),
    }


def analyze_trend(session_analyses: list[dict]) -> dict:
    """Fit a simple explainable linear trend over sessions with valid engagement scores."""
    valid = [
        (idx, item["engagement"]["score"])
        for idx, item in enumerate(session_analyses)
        if item["engagement"]["score"] is not None
    ]
    if len(valid) < 2:
        return {
            "trend": "insufficient_data",
            "slope_per_session": 0.0,
            "summary": "At least two sessions with recorded participation are needed to compute a trend.",
        }

    if SKLEARN_AVAILABLE:
        x = np.array([[v[0]] for v in valid], dtype=np.float64)
        y = np.array([v[1] for v in valid], dtype=np.float64)
        model = LinearRegression().fit(x, y)
        slope = float(model.coef_[0])
    else:
        x = np.array([v[0] for v in valid], dtype=np.float64)
        y = np.array([v[1] for v in valid], dtype=np.float64)
        slope = float(np.polyfit(x, y, 1)[0])

    if slope > 1.5:
        trend = "improving"
        summary = f"Classroom participation shows an upward trend (+{slope:.1f} pts/session across {len(valid)} sessions)."
    elif slope < -1.5:
        trend = "declining"
        summary = f"Classroom participation shows a downward trend ({slope:.1f} pts/session across {len(valid)} sessions)."
    else:
        trend = "stable"
        summary = f"Classroom participation has remained steady ({slope:+.1f} pts/session across {len(valid)} sessions)."

    return {
        "trend": trend,
        "slope_per_session": round(slope, 2),
        "sessions_evaluated": len(valid),
        "summary": summary,
    }


def analyze_multimodal_overview(classroom_id: int | None = None) -> dict:
    """Run multimodal agent analysis across sessions for a classroom or the whole school."""
    query = ClassSession.query.order_by(ClassSession.session_date.asc(), ClassSession.id.asc())
    if classroom_id:
        query = query.filter_by(classroom_id=classroom_id)
    sessions = query.all()

    analyses = [analyze_session(s) for s in sessions]
    valid_scores = [a["engagement"]["score"] for a in analyses if a["engagement"]["score"] is not None]
    valid_att = [a["attendance"]["rate_pct"] for a in analyses if a["attendance"]["rate_pct"] is not None]

    avg_engagement = round(float(np.mean(valid_scores)), 1) if valid_scores else None
    avg_attendance = round(float(np.mean(valid_att)), 1) if valid_att else None
    trend_info = analyze_trend(analyses)

    return {
        "classroom_id": classroom_id,
        "total_sessions_analyzed": len(analyses),
        "sessions_with_engagement_data": len(valid_scores),
        "average_attendance_pct": avg_attendance,
        "average_engagement_score": avg_engagement,
        "trend": trend_info,
        "scoring_weights": BASE_WEIGHTS,
        "sessions": analyses[-12:],  # latest 12 sessions for clarity
        "privacy_statement": (
            "ClassPulse AI fuses voluntary participation signals with transparent 40/30/30 weights. "
            "Missing signals are excluded rather than penalized. Facial expressions and individual "
            "speech recordings are never analyzed."
        ),
    }
