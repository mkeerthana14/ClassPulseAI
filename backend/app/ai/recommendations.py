"""
Explainable Teaching Recommendation Engine (Milestone 5).

Generates actionable, evidence-backed teaching suggestions purely from
recorded classroom data (attendance, quiz/poll participation, quiz scores,
activity submissions, and optional aggregated audio noise levels).
Does not make unsupported predictions about individual students.
"""

from __future__ import annotations
from app.extensions import db
from app.models import (
    Classroom,
    ClassSession,
    Student,
    Attendance,
    Quiz,
    QuizResponse,
    Poll,
    PollResponse,
    EngagementRecord,
    Recommendation,
)
from app.ai.multimodal_agent import analyze_multimodal_overview


def generate_recommendations(classroom_id: int | None = None, persist: bool = True) -> list[dict]:
    """
    Inspect recorded classroom metrics and emit explainable recommendations.
    Optionally saves newly generated recommendations to the database (replacing
    unresolved auto-generated items for the same scope).
    """
    suggestions: list[dict] = []

    classrooms = (
        [Classroom.query.get(classroom_id)]
        if classroom_id
        else Classroom.query.all()
    )
    classrooms = [c for c in classrooms if c is not None]

    for classroom in classrooms:
        students = Student.query.filter_by(classroom_id=classroom.id).all()
        sessions = (
            ClassSession.query.filter_by(classroom_id=classroom.id)
            .order_by(ClassSession.session_date.asc(), ClassSession.id.asc())
            .all()
        )
        if not students or not sessions:
            continue

        session_ids = [s.id for s in sessions]
        att_records = Attendance.query.filter(Attendance.session_id.in_(session_ids)).all()

        # 1. Identify students with low attendance (< 75% across recorded sessions)
        low_attendance_students = []
        for student in students:
            s_att = [a for a in att_records if a.student_id == student.id]
            if len(s_att) < 2:
                continue
            present = sum(1 for a in s_att if a.status in ("present", "late"))
            pct = round((present / len(s_att)) * 100.0, 1)
            if pct < 75.0:
                low_attendance_students.append({
                    "student_id": student.id,
                    "name": student.user.name if student.user else student.roll_number,
                    "roll_number": student.roll_number,
                    "attendance_pct": pct,
                    "sessions_recorded": len(s_att),
                })

        if low_attendance_students:
            names = ", ".join(s["name"] for s in low_attendance_students[:4])
            extra = f" (+{len(low_attendance_students) - 4} more)" if len(low_attendance_students) > 4 else ""
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": sessions[-1].id,
                "category": "attendance",
                "priority": "high",
                "title": f"Follow up on low attendance in {classroom.name}",
                "rationale": (
                    f"{len(low_attendance_students)} student(s) ({names}{extra}) recorded attendance "
                    f"below 75% across {len(sessions)} tracked session(s)."
                ),
                "suggested_action": (
                    "Schedule a supportive check-in, confirm if students faced scheduling barriers, "
                    "and share concise lecture notes or recap tasks."
                ),
                "evidence": {
                    "threshold_pct": 75,
                    "flagged_students": low_attendance_students,
                },
            })

        # 2. Quiz participation & performance
        quizzes = Quiz.query.filter(Quiz.session_id.in_(session_ids)).all()
        if not quizzes:
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": sessions[-1].id,
                "category": "quiz",
                "priority": "medium",
                "title": f"Launch a short check-in quiz for {classroom.name}",
                "rationale": (
                    f"No quizzes have been recorded across {len(sessions)} session(s) in {classroom.name}. "
                    "Missing quiz data reduces engagement score coverage (40% base weight)."
                ),
                "suggested_action": (
                    "Add a 3-question voluntary warm-up or exit quiz to check concept clarity "
                    "and encourage active recall."
                ),
                "evidence": {"quiz_count": 0, "session_count": len(sessions)},
            })
        else:
            q_ids = [q.id for q in quizzes]
            q_res = QuizResponse.query.filter(QuizResponse.quiz_id.in_(q_ids)).all()
            expected_total = len(quizzes) * len(students)
            part_pct = round((len(q_res) / expected_total) * 100.0, 1) if expected_total else 0.0
            avg_score = round(sum(r.score for r in q_res) / len(q_res), 1) if q_res else None

            if part_pct < 60.0:
                # Identify students with lower quiz participation
                low_q_students = []
                for student in students:
                    submitted = sum(1 for r in q_res if r.student_id == student.id)
                    if (submitted / len(quizzes)) < 0.5:
                        low_q_students.append({
                            "student_id": student.id,
                            "name": student.user.name if student.user else student.roll_number,
                            "submitted": submitted,
                            "total_quizzes": len(quizzes),
                        })
                suggestions.append({
                    "classroom_id": classroom.id,
                    "session_id": sessions[-1].id,
                    "category": "quiz",
                    "priority": "medium",
                    "title": f"Boost voluntary quiz participation in {classroom.name}",
                    "rationale": (
                        f"Quiz participation is {part_pct}% ({len(q_res)} of {expected_total} possible submissions). "
                        f"{len(low_q_students)} student(s) completed fewer than half of the quizzes."
                    ),
                    "suggested_action": (
                        "Allocate 3–5 minutes inside class time for the quiz, keep quizzes low-stakes, "
                        "and review answers together immediately afterward."
                    ),
                    "evidence": {
                        "participation_pct": part_pct,
                        "total_responses": len(q_res),
                        "low_participation_students": low_q_students[:6],
                    },
                })

            if avg_score is not None and avg_score < 65.0:
                suggestions.append({
                    "classroom_id": classroom.id,
                    "session_id": sessions[-1].id,
                    "category": "revision",
                    "priority": "high",
                    "title": f"Schedule a concept revision activity for {classroom.name}",
                    "rationale": (
                        f"Average quiz score across {len(q_res)} submission(s) is {avg_score}%, "
                        "which is below the 65% mastery benchmark."
                    ),
                    "suggested_action": (
                        "Revisit the most missed questions with worked examples and a peer-teaching "
                        "revision exercise before advancing to the next module."
                    ),
                    "evidence": {"average_quiz_score_pct": avg_score, "responses": len(q_res)},
                })

        # 3. Poll participation
        polls = Poll.query.filter(Poll.session_id.in_(session_ids)).all()
        if polls:
            p_ids = [p.id for p in polls]
            p_res = PollResponse.query.filter(PollResponse.poll_id.in_(p_ids)).all()
            expected_p = len(polls) * len(students)
            poll_part_pct = round((len(p_res) / expected_p) * 100.0, 1) if expected_p else 0.0
            if poll_part_pct < 55.0:
                suggestions.append({
                    "classroom_id": classroom.id,
                    "session_id": sessions[-1].id,
                    "category": "participation",
                    "priority": "medium",
                    "title": f"Increase quick poll interaction in {classroom.name}",
                    "rationale": (
                        f"Poll response rate is {poll_part_pct}% across {len(polls)} poll(s), "
                        "indicating fewer than half of enrolled students responded."
                    ),
                    "suggested_action": (
                        "Use brief mid-lecture opinion or confidence-check polls and share the "
                        "live bar chart to stimulate discussion."
                    ),
                    "evidence": {"poll_participation_pct": poll_part_pct, "poll_count": len(polls)},
                })

        # 4. Trend-based group activity suggestion using multimodal agent
        overview = analyze_multimodal_overview(classroom_id=classroom.id)
        trend = overview.get("trend", {})
        if trend.get("trend") == "declining":
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": sessions[-1].id,
                "category": "activity",
                "priority": "high",
                "title": f"Introduce collaborative group work in {classroom.name}",
                "rationale": trend.get("summary", "Participation trend is declining across recent sessions."),
                "suggested_action": (
                    "Break the next lecture into two 15-minute segments separated by a think-pair-share "
                    "or small-group problem-solving activity."
                ),
                "evidence": trend,
            })
        elif trend.get("trend") == "improving":
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": sessions[-1].id,
                "category": "activity",
                "priority": "low",
                "title": f"Maintain momentum in {classroom.name}",
                "rationale": trend.get("summary", "Participation is trending upward."),
                "suggested_action": (
                    "Continue combining interactive polls and short quizzes; consider inviting "
                    "student groups to briefly present solutions."
                ),
                "evidence": trend,
            })

        # 5. Optional aggregated audio environment insight (classroom-level only)
        noisy_sessions = [
            s for s in sessions
            if s.audio_enabled and s.audio_noise_ratio is not None and s.audio_noise_ratio >= 0.45
        ]
        if noisy_sessions:
            avg_noise = round(
                sum(s.audio_noise_ratio for s in noisy_sessions) / len(noisy_sessions) * 100.0, 1
            )
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": noisy_sessions[-1].id,
                "category": "audio",
                "priority": "low",
                "title": f"Check classroom acoustics in {classroom.name}",
                "rationale": (
                    f"{len(noisy_sessions)} audio-enabled session(s) recorded elevated background noise "
                    f"(average {avg_noise}% non-speech ambient ratio). This is an environmental note, "
                    "not a measure of student attention."
                ),
                "suggested_action": (
                    "Consider seating adjustments, reducing corridor/fan noise, or enabling captions "
                    "to improve audibility."
                ),
                "evidence": {"noisy_sessions": len(noisy_sessions), "avg_background_noise_pct": avg_noise},
            })

        # 6. Check missing classroom activity records
        act_count = EngagementRecord.query.filter(
            EngagementRecord.session_id.in_(session_ids),
            EngagementRecord.activity_type == "activity",
        ).count()
        if act_count == 0:
            suggestions.append({
                "classroom_id": classroom.id,
                "session_id": sessions[-1].id,
                "category": "activity",
                "priority": "low",
                "title": f"Log voluntary classroom activities in {classroom.name}",
                "rationale": (
                    "No voluntary classroom activity submissions are recorded yet. Adding activity "
                    "check-ins completes the 40/30/30 multimodal engagement framework."
                ),
                "suggested_action": (
                    "Use a short worksheet, coding sprint, or group reflection prompt and log "
                    "voluntary completions in the Engagement Monitor."
                ),
                "evidence": {"activity_records": 0},
            })

    if persist:
        del_q = Recommendation.query.filter_by(is_resolved=False)
        if classroom_id:
            del_q = del_q.filter_by(classroom_id=classroom_id)
        del_q.delete(synchronize_session=False)

        saved = []
        for s in suggestions:
            rec = Recommendation(
                classroom_id=s["classroom_id"],
                session_id=s["session_id"],
                category=s["category"],
                priority=s["priority"],
                title=s["title"],
                rationale=s["rationale"],
                suggested_action=s["suggested_action"],
                evidence=s["evidence"],
            )
            db.session.add(rec)
            saved.append(rec)
        db.session.commit()
        return [r.to_dict() for r in saved]

    return suggestions
