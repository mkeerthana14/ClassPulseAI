"""
Privacy-Preserving Multimodal AI Chat Agent with Selectable AI Modes.

Operates directly on live database records with strict role-based access control:
- Teachers / Admins: classroom attendance, engagement breakdown, quizzes, polls,
  session trends, recommendations, privacy policy, and per-student summaries.
- Students: strictly their OWN personal attendance, quiz/poll participation,
  personal engagement score explanation, and privacy controls (never other students).

Supported AI Modes:
- assistant : Balanced, concise answers with key live metrics.
- analyst   : Deep quantitative breakdown (40/30/30 weights, trends, coverage).
- coach     : Action-oriented teaching suggestions or supportive study guidance.
- privacy   : Privacy-first guardrails; anonymizes individual names & audits consent.
"""

from __future__ import annotations
from datetime import datetime, timezone

from app.models import (
    User,
    Student,
    ClassSession,
    Attendance,
    Quiz,
    QuizResponse,
    Poll,
    PollResponse,
    EngagementRecord,
    Recommendation,
)
from app.ai.multimodal_agent import (
    analyze_multimodal_overview,
    compute_weighted_engagement,
)

VALID_MODES = {
    "assistant": {
        "id": "assistant",
        "label": "Assistant",
        "short": "Balanced",
        "description": "Clear, concise answers grounded in live classroom data.",
    },
    "analyst": {
        "id": "analyst",
        "label": "Analyst",
        "short": "Deep Data",
        "description": "Quantitative metrics, 40/30/30 weight breakdowns, and trend slopes.",
    },
    "coach": {
        "id": "coach",
        "label": "Coach",
        "short": "Action Tips",
        "description": "Practical teaching strategies or supportive student study guidance.",
    },
    "privacy": {
        "id": "privacy",
        "label": "Privacy",
        "short": "Anonymized",
        "description": "Strict privacy-guard mode: anonymizes student names and audits consent.",
    },
}


def get_suggested_prompts(role: str, mode: str) -> list[str]:
    if role == "student":
        return [
            "What is my current attendance percentage?",
            "How is my engagement score calculated?",
            "Which quizzes or polls are still pending?",
            "What privacy protections apply to my data?",
        ]
    if mode == "analyst":
        return [
            "Give me a full 40/30/30 engagement breakdown",
            "Analyze the classroom attendance and trend slope",
            "Summarize quiz scores and poll response rates",
            "Which sessions have missing participation signals?",
        ]
    if mode == "coach":
        return [
            "Suggest interactive activities for my next class",
            "How can I improve quiz participation?",
            "Give me top priority recommendations",
            "How should I support low-attendance students?",
        ]
    if mode == "privacy":
        return [
            "Audit our current camera and audio consent status",
            "Summarize attendance anonymously without names",
            "What biometric or audio data does ClassPulse store?",
            "Show engagement summary under strict privacy rules",
        ]
    return [
        "Summarize today's attendance status",
        "Who has low attendance below 75%?",
        "What are the top AI recommendations right now?",
        "How is classroom engagement trending?",
    ]


def _student_chat_reply(user: User, message: str, mode: str) -> dict:
    """Strictly scoped chat handler for students — NEVER exposes peers' data."""
    msg = message.lower()
    student = user.student_profile
    if not student:
        return {
            "reply": "I couldn't find a student profile linked to your account yet. Please contact your instructor or admin.",
            "mode": mode,
            "mode_meta": VALID_MODES[mode],
            "metrics": [],
            "sources": ["profile"],
            "suggested_prompts": get_suggested_prompts("student", mode),
            "privacy_note": "Strictly scoped to your own account.",
        }

    # Block obvious cross-student fishing attempts politely
    other_keywords = ["other student", "all students", "class list", "who is absent", "who has low", "rohan", "ananya", "karthik", "meera", "diya", "vikram", "sneha", "siddharth", "pooja", "aditya", "nisha"]
    if any(k in msg for k in other_keywords if k not in user.name.lower()):
        return {
            "reply": (
                "For student privacy, I can only share **your own** personal attendance, quizzes, polls, "
                "and engagement summary. I cannot access or disclose records belonging to other students."
            ),
            "mode": mode,
            "mode_meta": VALID_MODES[mode],
            "metrics": [{"label": "Access Scope", "value": "Self Only"}],
            "sources": ["privacy_policy"],
            "suggested_prompts": get_suggested_prompts("student", mode),
            "privacy_note": "RBAC enforced: peer records are protected.",
        }

    att = Attendance.query.filter_by(student_id=student.id).all()
    total_att = len(att)
    present_att = sum(1 for a in att if a.status in ("present", "late"))
    att_pct = round((present_att / total_att) * 100.0, 1) if total_att else 0.0

    quizzes = Quiz.query.join(ClassSession, Quiz.session_id == ClassSession.id).filter(
        ClassSession.classroom_id == student.classroom_id
    ).all()
    q_res = QuizResponse.query.filter_by(student_id=student.id).all()
    q_done_ids = {r.quiz_id for r in q_res}
    pending_quizzes = [q.title for q in quizzes if q.id not in q_done_ids]
    q_pct = round((len(q_res) / len(quizzes)) * 100.0, 1) if quizzes else None
    avg_q_score = round(sum(r.score for r in q_res) / len(q_res), 1) if q_res else None

    polls = Poll.query.join(ClassSession, Poll.session_id == ClassSession.id).filter(
        ClassSession.classroom_id == student.classroom_id
    ).all()
    p_res = PollResponse.query.filter_by(student_id=student.id).all()
    p_done_ids = {r.poll_id for r in p_res}
    pending_polls = [p.question for p in polls if p.id not in p_done_ids]
    p_pct = round((len(p_res) / len(polls)) * 100.0, 1) if polls else None

    act_done = EngagementRecord.query.filter_by(student_id=student.id, activity_type="activity").count()
    act_pct = min(100.0, act_done * 25.0) if act_done else None
    eng = compute_weighted_engagement(q_pct, p_pct, act_pct)

    metrics = [
        {"label": "My Attendance", "value": f"{att_pct}%"},
        {"label": "Quizzes Done", "value": f"{len(q_res)}/{len(quizzes)}"},
        {"label": "Polls Done", "value": f"{len(p_res)}/{len(polls)}"},
        {"label": "Engagement", "value": f"{eng['score']}" if eng["score"] is not None else "N/A"},
    ]
    sources = ["attendance", "quizzes", "polls", "engagement"]

    if any(w in msg for w in ["privacy", "camera", "audio", "biometric", "store", "record"]):
        reply = (
            f"**Privacy Summary for Your Account**\n"
            f"- Camera presence consent: **{'Enabled' if user.camera_consent else 'Off (default)'}**\n"
            f"- Audio aggregation consent: **{'Enabled' if user.audio_consent else 'Off (default)'}**\n"
            f"- QR-code check-in is your non-biometric default.\n"
            f"- ClassPulse AI **never stores** face images, biometric templates, facial expression scores, or raw voice recordings.\n"
            f"- You can toggle consent anytime under **Privacy Controls**."
        )
        sources = ["privacy_settings"]
    elif any(w in msg for w in ["pending", "quiz", "poll", "todo", "task"]):
        q_list = "\n".join(f"  - {t}" for t in pending_quizzes[:4]) if pending_quizzes else "  - All quizzes completed!"
        p_list = "\n".join(f"  - {t[:70]}" for t in pending_polls[:4]) if pending_polls else "  - All polls answered!"
        reply = (
            f"**Your Pending Activities**\n"
            f"- **Quizzes ({len(pending_quizzes)} pending):**\n{q_list}\n"
            f"- **Polls ({len(pending_polls)} pending):**\n{p_list}\n"
            f"- Head to **Polls & Quizzes** in the sidebar to participate."
        )
    elif any(w in msg for w in ["score", "engagement", "calculat", "weight", "40"]):
        reply = (
            f"**Your Engagement Breakdown ({VALID_MODES[mode]['label']} Mode)**\n"
            f"- Current score: **{eng['score'] if eng['score'] is not None else 'Insufficient Data'}** (coverage: {eng['coverage_pct']}%)\n"
            f"- Formula: **40% Quiz · 30% Poll · 30% Classroom Activity**\n"
            f"- {eng['explanation']}\n"
            f"- Avg quiz score: **{f'{avg_q_score}%' if avg_q_score is not None else 'No graded quizzes yet'}**"
        )
    else:
        status_tip = (
            "Great job keeping your attendance above 75%!"
            if att_pct >= 75
            else "Tip: Your attendance is currently below 75%. Reach out to your teacher if you need catch-up notes."
        )
        reply = (
            f"**Personal Summary ({student.roll_number})**\n"
            f"- Attendance: **{att_pct}%** ({present_att} of {total_att} sessions present/late)\n"
            f"- Quizzes: **{len(q_res)}/{len(quizzes)}** completed"
            + (f" (avg **{avg_q_score}%**)" if avg_q_score is not None else "") + "\n"
            f"- Polls: **{len(p_res)}/{len(polls)}** answered\n"
            f"- Voluntary activities: **{act_done}** logged\n"
            f"- Participation score: **{eng['score'] if eng['score'] is not None else 'Insufficient Data'}**\n"
            + (f"\n**Coach Note:** {status_tip}" if mode == "coach" else f"\n{status_tip}")
        )

    return {
        "reply": reply,
        "mode": mode,
        "mode_meta": VALID_MODES[mode],
        "metrics": metrics,
        "sources": sources,
        "suggested_prompts": get_suggested_prompts("student", mode),
        "privacy_note": "Strictly scoped to your own student records. Attendance is read-only.",
    }


def _teacher_chat_reply(user: User, message: str, mode: str) -> dict:
    """Live database-grounded AI agent for teachers and administrators."""
    msg = message.lower()
    overview = analyze_multimodal_overview()
    sessions = overview.get("sessions", [])
    trend = overview.get("trend", {})
    students = Student.query.all()
    all_att = Attendance.query.all()
    recs = Recommendation.query.filter_by(is_resolved=False).order_by(Recommendation.created_at.desc()).all()

    total_students = len(students)
    present_all = sum(1 for a in all_att if a.status in ("present", "late"))
    overall_att_pct = round((present_all / len(all_att)) * 100.0, 1) if all_att else 0.0
    avg_eng = overview.get("average_engagement_score")

    # Compute low-attendance students (<75%)
    low_att = []
    for st in students:
        s_att = [a for a in all_att if a.student_id == st.id]
        if len(s_att) < 2:
            continue
        p = sum(1 for a in s_att if a.status in ("present", "late"))
        pct = round((p / len(s_att)) * 100.0, 1)
        if pct < 75.0:
            low_att.append({
                "name": st.user.name if st.user else st.roll_number,
                "roll": st.roll_number,
                "pct": pct,
                "present": p,
                "total": len(s_att),
            })

    # Quiz & Poll global stats
    quizzes = Quiz.query.all()
    q_res = QuizResponse.query.all()
    avg_quiz_score = round(sum(r.score for r in q_res) / len(q_res), 1) if q_res else None
    polls = Poll.query.all()
    p_res = PollResponse.query.all()

    # Check if teacher asked about a specific student by name or roll number (blocked in strict privacy mode)
    matched_student = None
    if mode != "privacy":
        for st in students:
            sname = (st.user.name if st.user else "").lower()
            first = sname.split()[0] if sname else ""
            if st.roll_number.lower() in msg or (len(first) >= 4 and first in msg):
                matched_student = st
                break

    metrics = [
        {"label": "Students", "value": str(total_students)},
        {"label": "Attendance", "value": f"{overall_att_pct}%"},
        {"label": "Engagement", "value": f"{avg_eng}" if avg_eng is not None else "N/A"},
        {"label": "Trend", "value": (trend.get("trend") or "stable").replace("_", " ").title()},
    ]
    sources = ["attendance", "engagement", "multimodal_ai"]

    # 1. Specific student lookup (Teacher/Admin, non-privacy mode)
    if matched_student:
        s_att = [a for a in all_att if a.student_id == matched_student.id]
        p = sum(1 for a in s_att if a.status in ("present", "late"))
        pct = round((p / len(s_att)) * 100.0, 1) if s_att else 0.0
        sq = QuizResponse.query.filter_by(student_id=matched_student.id).all()
        sp = PollResponse.query.filter_by(student_id=matched_student.id).count()
        sa = EngagementRecord.query.filter_by(student_id=matched_student.id, activity_type="activity").count()
        q_avg = round(sum(r.score for r in sq) / len(sq), 1) if sq else None
        reply = (
            f"**Student Snapshot: {matched_student.user.name} ({matched_student.roll_number})**\n"
            f"- Classroom: **{matched_student.classroom.name if matched_student.classroom else 'Unassigned'}**\n"
            f"- Attendance: **{pct}%** ({p}/{len(s_att)} sessions)\n"
            f"- Quizzes completed: **{len(sq)}**"
            + (f" (avg score **{q_avg}%**)" if q_avg is not None else "") + "\n"
            f"- Polls answered: **{sp}** · Activities logged: **{sa}**\n"
            f"- Note: This summary uses only recorded attendance and voluntary participation — never facial expressions or voice loudness."
        )
        metrics = [
            {"label": "Attendance", "value": f"{pct}%"},
            {"label": "Quizzes", "value": str(len(sq))},
            {"label": "Polls", "value": str(sp)},
            {"label": "Activities", "value": str(sa)},
        ]
        sources = ["students", "attendance", "quizzes", "polls"]

    # 2. Privacy / consent audit
    elif mode == "privacy" or any(w in msg for w in ["privacy", "biometric", "camera", "audio", "consent", "raw"]):
        vision_sessions = sum(1 for s in ClassSession.query.all() if s.vision_enabled)
        audio_sessions = sum(1 for s in ClassSession.query.all() if s.audio_enabled)
        cam_consents = sum(1 for u in User.query.all() if u.camera_consent)
        aud_consents = sum(1 for u in User.query.all() if u.audio_consent)
        anon_flag = f"{len(low_att)} anonymized student record(s) below 75% attendance" if low_att else "no students below 75%"
        reply = (
            f"**Privacy Guard Audit ({VALID_MODES[mode]['label']} Mode)**\n"
            f"- Raw image / video storage: **Disabled (enforced)**\n"
            f"- Raw audio / speaker ID storage: **Disabled (enforced)**\n"
            f"- Default attendance method: **QR Code (non-biometric)**\n"
            f"- Optional vision-enabled sessions: **{vision_sessions}** · Audio-enabled sessions: **{audio_sessions}**\n"
            f"- Users with camera opt-in: **{cam_consents}** · Audio opt-in: **{aud_consents}**\n"
            f"- Anonymized cohort status: **{overall_att_pct}%** attendance, **{avg_eng if avg_eng is not None else 'N/A'}** engagement, {anon_flag}."
        )
        sources = ["privacy_settings", "class_sessions"]

    # 3. Low attendance inquiry
    elif any(w in msg for w in ["low attendance", "below 75", "absent", "risk", "missing class", "who"]):
        if not low_att:
            reply = f"All tracked students with 2+ recorded sessions currently have attendance at or above **75%** (overall average: **{overall_att_pct}%**)."
        else:
            lines = "\n".join(
                f"  - **{s['name']}** ({s['roll']}): **{s['pct']}%** ({s['present']}/{s['total']} sessions)"
                for s in sorted(low_att, key=lambda x: x["pct"])[:8]
            )
            advice = (
                "\n\n**Coach Suggestion:** Reach out privately to confirm scheduling or workload barriers and share concise session recap notes."
                if mode == "coach"
                else "\n\nUse **Smart Attendance** or **Reports** to review session-by-session records."
            )
            reply = f"**Students Below 75% Attendance ({len(low_att)})**\n{lines}{advice}"
        sources = ["attendance", "students"]

    # 4. Recommendations / Coaching suggestions
    elif any(w in msg for w in ["recommend", "suggest", "tip", "activity", "improve", "boost", "next class", "coach"]):
        if not recs:
            reply = "No active recommendations are pending right now. Click **Re-Analyze** on the AI Recommendations page to refresh insights."
        else:
            lines = "\n".join(
                f"  - **[{r.priority.upper()}] {r.title}** — {r.suggested_action}"
                for r in recs[:5]
            )
            reply = f"**Top Actionable Recommendations ({len(recs)} active)**\n{lines}"
        sources = ["recommendations", "multimodal_ai"]

    # 5. Quiz / Poll inquiry
    elif any(w in msg for w in ["quiz", "poll", "response", "score"]):
        reply = (
            f"**Quiz & Poll Participation Summary**\n"
            f"- Quizzes published: **{len(quizzes)}** · Total submissions: **{len(q_res)}**"
            + (f" · Avg score: **{avg_quiz_score}%**" if avg_quiz_score is not None else "") + "\n"
            f"- Polls published: **{len(polls)}** · Total votes: **{len(p_res)}**\n"
            f"- Scoring weight: **40% Quiz · 30% Poll · 30% Classroom Activity**"
            + (
                "\n\n**Coach Tip:** Allocate 3 minutes inside lecture time for low-stakes check-in quizzes and display live poll bars immediately to spark discussion."
                if mode == "coach"
                else ""
            )
        )
        sources = ["quizzes", "polls"]

    # 6. Engagement / 40-30-30 / Missing signals / Analyst breakdown
    elif mode == "analyst" or any(w in msg for w in ["engagement", "trend", "missing", "40", "breakdown", "analy"]):
        missing_count = sum(1 for s in sessions if s["engagement"]["missing_signals"])
        recent_lines = "\n".join(
            f"  - {s['session_date']} · **{s['subject_name']}**: Att **{s['attendance']['rate_pct']}%**, "
            f"Eng **{s['engagement']['score'] if s['engagement']['score'] is not None else 'N/A'}** "
            f"(`{s['engagement']['status']}`)"
            for s in sessions[-5:]
        )
        reply = (
            f"**Multimodal Analytics Report ({VALID_MODES[mode]['label']} Mode)**\n"
            f"- Sessions analyzed: **{overview.get('total_sessions_analyzed', 0)}** "
            f"({overview.get('sessions_with_engagement_data', 0)} with participation data)\n"
            f"- Average attendance: **{overall_att_pct}%** · Average engagement: **{avg_eng if avg_eng is not None else 'N/A'}**\n"
            f"- Trend slope: **{trend.get('slope_per_session', 0):+.2f} pts/session** (`{trend.get('trend', 'stable')}`)\n"
            f"- Sessions with missing signals (excluded without penalty): **{missing_count}**\n"
            f"- **Recent Sessions:**\n{recent_lines}"
        )
        sources = ["multimodal_ai", "attendance", "quizzes", "polls", "engagement_records"]

    # 7. Default overview summary (handles greetings & today summary)
    else:
        latest = ClassSession.query.order_by(ClassSession.session_date.desc(), ClassSession.id.desc()).first()
        latest_line = ""
        if latest:
            l_att = Attendance.query.filter_by(session_id=latest.id).all()
            l_pres = sum(1 for a in l_att if a.status in ("present", "late"))
            latest_line = f"- Latest session: **{latest.subject.name}** — {latest.topic} ({latest.session_date.isoformat()}, **{l_pres}** marked present, status: `{latest.status}`)\n"
        reply = (
            f"**ClassPulse AI Overview ({VALID_MODES[mode]['label']} Mode)**\n"
            f"- Total students: **{total_students}** across **{len({s.classroom_id for s in students if s.classroom_id})}** classroom(s)\n"
            f"- Overall attendance: **{overall_att_pct}%** ({len(low_att)} student(s) below 75%)\n"
            f"- Avg engagement score: **{avg_eng if avg_eng is not None else 'N/A'}** (40/30/30 voluntary signals)\n"
            f"- Trend: {trend.get('summary', 'No trend yet.')}\n"
            f"{latest_line}"
            f"- Active AI recommendations: **{len(recs)}**"
            + (
                "\n\n**Coach Focus:** Ask me to suggest an interactive activity or prioritize your low-attendance follow-ups!"
                if mode == "coach"
                else ""
            )
        )

    return {
        "reply": reply,
        "mode": mode,
        "mode_meta": VALID_MODES[mode],
        "metrics": metrics,
        "sources": sources,
        "suggested_prompts": get_suggested_prompts(user.role, mode),
        "privacy_note": (
            "Privacy Mode active: individual names anonymized."
            if mode == "privacy"
            else "Powered by live database records. Zero biometric or raw audio data used."
        ),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def handle_chat_message(user: User, message: str, mode: str = "assistant") -> dict:
    clean_mode = (mode or "assistant").strip().lower()
    if clean_mode not in VALID_MODES:
        clean_mode = "assistant"
    clean_msg = (message or "").strip()
    if not clean_msg:
        return {
            "reply": "Ask me anything about attendance, engagement scores, quizzes, polls, recommendations, or privacy controls!",
            "mode": clean_mode,
            "mode_meta": VALID_MODES[clean_mode],
            "metrics": [],
            "sources": [],
            "suggested_prompts": get_suggested_prompts(user.role, clean_mode),
            "privacy_note": "Zero external data sharing — analyzed locally from your database.",
        }

    if user.role == "student":
        return _student_chat_reply(user, clean_msg, clean_mode)
    return _teacher_chat_reply(user, clean_msg, clean_mode)
