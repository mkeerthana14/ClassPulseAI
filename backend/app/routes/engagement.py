from flask import Blueprint, request, jsonify, g, current_app
from app.extensions import db
from app.models import (
    ClassSession,
    Poll,
    PollResponse,
    Quiz,
    QuizResponse,
    EngagementRecord,
    Student,
)
from app.utils.auth import auth_required, role_required
from app.utils.validators import safe_int
from app.audio.activity_analyzer import analyze_audio_features
from app.ai.multimodal_agent import analyze_session, analyze_multimodal_overview

engagement_bp = Blueprint("engagement", __name__, url_prefix="/api/engagement")


@engagement_bp.route("/polls", methods=["GET"])
@auth_required
def list_polls():
    session_id = safe_int(request.args.get("session_id"))
    q = Poll.query
    if session_id:
        q = q.filter_by(session_id=session_id)
    elif g.current_user.role == "student" and g.current_user.student_profile:
        q = q.join(ClassSession, Poll.session_id == ClassSession.id).filter(
            ClassSession.classroom_id == g.current_user.student_profile.classroom_id
        )
    polls = q.order_by(Poll.created_at.desc()).all()

    student_votes = {}
    if g.current_user.role == "student" and g.current_user.student_profile:
        votes = PollResponse.query.filter_by(student_id=g.current_user.student_profile.id).all()
        student_votes = {v.poll_id: v.selected_option for v in votes}

    items = []
    for p in polls:
        d = p.to_dict(include_results=True)
        if g.current_user.role == "student":
            d["user_vote"] = student_votes.get(p.id)
        items.append(d)
    return jsonify({"polls": items}), 200


@engagement_bp.route("/poll", methods=["POST"])
@role_required("admin", "teacher")
def create_poll():
    data = request.get_json(silent=True) or {}
    session_id = safe_int(data.get("session_id"))
    question = (data.get("question") or "").strip()
    options = [str(o).strip() for o in (data.get("options") or []) if str(o).strip()]

    if not session_id or not ClassSession.query.get(session_id):
        return jsonify({"error": "A valid class session is required."}), 400
    if not question:
        return jsonify({"error": "Poll question is required."}), 400
    if len(options) < 2:
        return jsonify({"error": "Please provide at least 2 poll options."}), 400

    poll = Poll(
        session_id=session_id,
        created_by_id=g.current_user.id,
        question=question,
        options=options,
        is_active=True,
    )
    db.session.add(poll)
    db.session.commit()
    return jsonify({"message": "Poll created.", "poll": poll.to_dict(include_results=True)}), 201


@engagement_bp.route("/quizzes", methods=["GET"])
@auth_required
def list_quizzes():
    session_id = safe_int(request.args.get("session_id"))
    q = Quiz.query
    if session_id:
        q = q.filter_by(session_id=session_id)
    elif g.current_user.role == "student" and g.current_user.student_profile:
        q = q.join(ClassSession, Quiz.session_id == ClassSession.id).filter(
            ClassSession.classroom_id == g.current_user.student_profile.classroom_id
        )
    quizzes = q.order_by(Quiz.created_at.desc()).all()

    student_submissions = {}
    if g.current_user.role == "student" and g.current_user.student_profile:
        subs = QuizResponse.query.filter_by(student_id=g.current_user.student_profile.id).all()
        student_submissions = {s.quiz_id: s.to_dict() for s in subs}

    hide_answers = g.current_user.role == "student"
    items = []
    for qz in quizzes:
        d = qz.to_dict(hide_answers=hide_answers, include_stats=True)
        if g.current_user.role == "student":
            d["user_submission"] = student_submissions.get(qz.id)
        items.append(d)
    return jsonify({"quizzes": items}), 200


@engagement_bp.route("/quiz", methods=["POST"])
@role_required("admin", "teacher")
def create_quiz():
    data = request.get_json(silent=True) or {}
    session_id = safe_int(data.get("session_id"))
    title = (data.get("title") or "").strip()
    raw_questions = data.get("questions") or []

    if not session_id or not ClassSession.query.get(session_id):
        return jsonify({"error": "A valid class session is required."}), 400
    if not title:
        return jsonify({"error": "Quiz title is required."}), 400
    if not raw_questions:
        return jsonify({"error": "Quiz must include at least 1 question."}), 400

    cleaned = []
    for idx, q in enumerate(raw_questions):
        q_text = (q.get("question") or "").strip()
        opts = [str(o).strip() for o in (q.get("options") or []) if str(o).strip()]
        correct_idx = safe_int(q.get("correct_index"), 0)
        if not q_text or len(opts) < 2:
            return jsonify({"error": f"Question {idx + 1} needs text and at least 2 options."}), 400
        if correct_idx < 0 or correct_idx >= len(opts):
            return jsonify({"error": f"Question {idx + 1} has an invalid correct answer index."}), 400
        cleaned.append({
            "question": q_text,
            "options": opts,
            "correct_index": correct_idx,
        })

    quiz = Quiz(
        session_id=session_id,
        created_by_id=g.current_user.id,
        title=title,
        description=(data.get("description") or "").strip(),
        questions=cleaned,
        is_active=True,
    )
    db.session.add(quiz)
    db.session.commit()
    return jsonify({"message": "Quiz created.", "quiz": quiz.to_dict(include_stats=True)}), 201


@engagement_bp.route("/submit", methods=["POST"])
@auth_required
def submit_engagement():
    """
    Unified submission endpoint for:
    - type = "poll":     { type, poll_id, selected_option }
    - type = "quiz":     { type, quiz_id, answers: [idx, ...] }
    - type = "activity": { type, session_id, title, summary, score?, student_id? }
    """
    data = request.get_json(silent=True) or {}
    kind = (data.get("type") or "").strip().lower()
    user = g.current_user

    # Resolve student_id
    if user.role == "student":
        if not user.student_profile:
            return jsonify({"error": "Student profile not found."}), 404
        student_id = user.student_profile.id
    else:
        student_id = safe_int(data.get("student_id"))

    if kind == "poll":
        poll_id = safe_int(data.get("poll_id"))
        option = (data.get("selected_option") or "").strip()
        poll = Poll.query.get(poll_id)
        if not poll:
            return jsonify({"error": "Poll not found."}), 404
        if not student_id:
            return jsonify({"error": "A student must be specified for poll submission."}), 400
        if option not in (poll.options or []):
            return jsonify({"error": "Selected option is invalid for this poll."}), 400
        if PollResponse.query.filter_by(poll_id=poll.id, student_id=student_id).first():
            return jsonify({"error": "You have already voted in this poll."}), 409

        resp = PollResponse(poll_id=poll.id, student_id=student_id, selected_option=option)
        db.session.add(resp)
        db.session.add(EngagementRecord(
            session_id=poll.session_id,
            student_id=student_id,
            activity_type="poll",
            title=poll.question[:120],
            score=100.0,
            summary=f"Voluntary poll response submitted.",
        ))
        db.session.commit()
        return jsonify({
            "message": "Poll response submitted.",
            "poll": poll.to_dict(include_results=True),
        }), 201

    if kind == "quiz":
        quiz_id = safe_int(data.get("quiz_id"))
        answers = data.get("answers") or []
        quiz = Quiz.query.get(quiz_id)
        if not quiz:
            return jsonify({"error": "Quiz not found."}), 404
        if not student_id:
            return jsonify({"error": "A student must be specified for quiz submission."}), 400
        if QuizResponse.query.filter_by(quiz_id=quiz.id, student_id=student_id).first():
            return jsonify({"error": "You have already submitted this quiz."}), 409

        questions = quiz.questions or []
        if len(answers) != len(questions):
            return jsonify({"error": "Please answer all questions before submitting."}), 400

        correct = 0
        for i, q in enumerate(questions):
            if safe_int(answers[i], -1) == safe_int(q.get("correct_index"), -2):
                correct += 1
        total_q = len(questions)
        score = round((correct / total_q) * 100.0, 1) if total_q else 0.0

        resp = QuizResponse(
            quiz_id=quiz.id,
            student_id=student_id,
            answers=[safe_int(a, 0) for a in answers],
            score=score,
            correct_count=correct,
            total_questions=total_q,
        )
        db.session.add(resp)
        db.session.add(EngagementRecord(
            session_id=quiz.session_id,
            student_id=student_id,
            activity_type="quiz",
            title=quiz.title,
            score=score,
            summary=f"Scored {correct}/{total_q} ({score}%).",
        ))
        db.session.commit()
        return jsonify({
            "message": f"Quiz submitted! Score: {correct}/{total_q} ({score}%).",
            "submission": resp.to_dict(),
        }), 201

    if kind == "activity":
        session_id = safe_int(data.get("session_id"))
        session = ClassSession.query.get(session_id) if session_id else None
        if not session:
            return jsonify({"error": "A valid class session is required."}), 400
        title = (data.get("title") or "Classroom Participation Activity").strip()
        summary = (data.get("summary") or "Voluntary activity completed.").strip()
        score = data.get("score")
        score_val = float(score) if score is not None else 100.0
        score_val = max(0.0, min(100.0, score_val))

        record = EngagementRecord(
            session_id=session.id,
            student_id=student_id,
            activity_type="activity",
            title=title,
            score=score_val,
            summary=summary,
        )
        db.session.add(record)
        db.session.commit()
        return jsonify({
            "message": "Classroom activity recorded.",
            "record": record.to_dict(),
        }), 201

    return jsonify({"error": "Invalid submission type. Use 'poll', 'quiz', or 'activity'."}), 400


@engagement_bp.route("/audio-metrics", methods=["POST"])
@role_required("admin", "teacher")
def submit_audio_metrics():
    if not current_app.config.get("ALLOW_AUDIO_MODULE", True):
        return jsonify({"error": "Audio module is disabled by server policy."}), 403

    data = request.get_json(silent=True) or {}
    if not data.get("consent_confirmed"):
        return jsonify({
            "error": "Explicit consent is required before enabling aggregated audio analysis."
        }), 400

    session_id = safe_int(data.get("session_id"))
    session = ClassSession.query.get(session_id) if session_id else None
    if not session:
        return jsonify({"error": "A valid class session is required."}), 400

    analysis = analyze_audio_features(
        samples=data.get("samples"),
        rms_values=data.get("rms_values"),
        zcr_values=data.get("zcr_values"),
    )
    if not analysis.get("success"):
        return jsonify(analysis), 400

    session.audio_enabled = True
    session.audio_avg_level_db = analysis["avg_level_db"]
    session.audio_speech_ratio = analysis["speech_ratio"]
    session.audio_noise_ratio = analysis["noise_ratio"]

    db.session.add(EngagementRecord(
        session_id=session.id,
        student_id=None,  # Strictly classroom-level aggregate
        activity_type="audio_aggregate",
        title="Aggregated Acoustic Activity",
        score=None,
        summary=(
            f"{analysis['activity_label']} — Speech: {round(analysis['speech_ratio']*100,1)}%, "
            f"Noise: {round(analysis['noise_ratio']*100,1)}%, Avg: {analysis['avg_level_db']} dBFS"
        ),
        extra_data={
            "avg_level_db": analysis["avg_level_db"],
            "peak_level_db": analysis["peak_level_db"],
            "speech_ratio": analysis["speech_ratio"],
            "noise_ratio": analysis["noise_ratio"],
            "silence_ratio": analysis["silence_ratio"],
            "frames_analyzed": analysis["frames_analyzed"],
        },
    ))
    db.session.commit()
    return jsonify(analysis), 200


@engagement_bp.route("/activities", methods=["GET"])
@auth_required
def list_activities():
    session_id = safe_int(request.args.get("session_id"))
    activity_type = (request.args.get("activity_type") or "").strip().lower()
    q = EngagementRecord.query
    if g.current_user.role == "student" and g.current_user.student_profile:
        q = q.filter_by(student_id=g.current_user.student_profile.id)
    if session_id:
        q = q.filter_by(session_id=session_id)
    if activity_type:
        q = q.filter_by(activity_type=activity_type)
    records = q.order_by(EngagementRecord.recorded_at.desc()).limit(100).all()
    return jsonify({"records": [r.to_dict() for r in records]}), 200


@engagement_bp.route("/analytics", methods=["GET"])
@auth_required
def engagement_analytics():
    session_id = safe_int(request.args.get("session_id"))
    classroom_id = safe_int(request.args.get("classroom_id"))

    if session_id:
        session = ClassSession.query.get(session_id)
        if not session:
            return jsonify({"error": "Session not found."}), 404
        return jsonify(analyze_session(session)), 200

    overview = analyze_multimodal_overview(classroom_id=classroom_id)
    return jsonify(overview), 200
