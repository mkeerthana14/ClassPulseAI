from datetime import date, timedelta
from flask import Blueprint, jsonify, g, request
from app.extensions import db
from app.models import (
    Student,
    ClassSession,
    Attendance,
    Quiz,
    QuizResponse,
    Poll,
    PollResponse,
    EngagementRecord,
    Notification,
    Classroom,
)
from app.utils.auth import auth_required
from app.ai.multimodal_agent import analyze_multimodal_overview, compute_weighted_engagement

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")


@dashboard_bp.route("/stats", methods=["GET"])
@auth_required
def stats():
    user = g.current_user
    today = date.today()

    # Student-specific personal dashboard stats
    if user.role == "student" and user.student_profile:
        student = user.student_profile
        att = Attendance.query.filter_by(student_id=student.id).all()
        total_att = len(att)
        present_att = sum(1 for a in att if a.status in ("present", "late"))
        att_pct = round((present_att / total_att) * 100.0, 1) if total_att else 0.0

        quiz_total = Quiz.query.join(ClassSession, Quiz.session_id == ClassSession.id).filter(
            ClassSession.classroom_id == student.classroom_id
        ).count()
        quiz_done = QuizResponse.query.filter_by(student_id=student.id).count()
        quiz_pct = round((quiz_done / quiz_total) * 100.0, 1) if quiz_total else None

        poll_total = Poll.query.join(ClassSession, Poll.session_id == ClassSession.id).filter(
            ClassSession.classroom_id == student.classroom_id
        ).count()
        poll_done = PollResponse.query.filter_by(student_id=student.id).count()
        poll_pct = round((poll_done / poll_total) * 100.0, 1) if poll_total else None

        act_done = EngagementRecord.query.filter_by(student_id=student.id, activity_type="activity").count()
        act_pct = min(100.0, act_done * 25.0) if act_done else None

        eng = compute_weighted_engagement(quiz_pct, poll_pct, act_pct)
        avg_quiz_score_rows = QuizResponse.query.filter_by(student_id=student.id).all()
        avg_quiz_score = (
            round(sum(r.score for r in avg_quiz_score_rows) / len(avg_quiz_score_rows), 1)
            if avg_quiz_score_rows else None
        )

        recent_att = (
            Attendance.query.filter_by(student_id=student.id)
            .order_by(Attendance.marked_at.desc())
            .limit(8)
            .all()
        )
        notifs = (
            Notification.query.filter(
                db.or_(Notification.user_id == user.id, Notification.user_id.is_(None))
            )
            .order_by(Notification.created_at.desc())
            .limit(8)
            .all()
        )
        return jsonify({
            "role": "student",
            "student": student.to_dict(),
            "stats": {
                "attendance_percentage": att_pct,
                "present_sessions": present_att,
                "absent_sessions": total_att - present_att,
                "total_sessions": total_att,
                "quiz_participated": quiz_done,
                "quiz_total": quiz_total,
                "average_quiz_score": avg_quiz_score,
                "poll_participated": poll_done,
                "poll_total": poll_total,
                "activity_count": act_done,
                "engagement_score": eng["score"],
                "engagement_status": eng["status"],
                "engagement_explanation": eng["explanation"],
            },
            "recent_attendance": [a.to_dict() for a in recent_att],
            "notifications": [n.to_dict() for n in notifs],
        }), 200

    # Teacher / Admin dashboard stats
    total_students = Student.query.count()
    today_sessions = ClassSession.query.filter_by(session_date=today).all()

    if today_sessions:
        today_ids = [s.id for s in today_sessions]
        today_att = Attendance.query.filter(Attendance.session_id.in_(today_ids)).all()
        present_students = len({a.student_id for a in today_att if a.status in ("present", "late")})
        absent_students = max(0, total_students - present_students)
    else:
        latest_session = ClassSession.query.order_by(ClassSession.session_date.desc(), ClassSession.id.desc()).first()
        if latest_session:
            l_att = Attendance.query.filter_by(session_id=latest_session.id).all()
            present_students = sum(1 for a in l_att if a.status in ("present", "late"))
            enrolled_latest = Student.query.filter_by(classroom_id=latest_session.classroom_id).count()
            absent_students = max(0, enrolled_latest - present_students)
        else:
            present_students = 0
            absent_students = 0

    all_att = Attendance.query.all()
    if all_att:
        total_present_all = sum(1 for a in all_att if a.status in ("present", "late"))
        attendance_pct = round((total_present_all / len(all_att)) * 100.0, 1)
    else:
        attendance_pct = 0.0

    overview = analyze_multimodal_overview()
    recent_att = Attendance.query.order_by(Attendance.marked_at.desc()).limit(8).all()
    notifs = (
        Notification.query.filter(
            db.or_(Notification.user_id == user.id, Notification.user_id.is_(None))
        )
        .order_by(Notification.created_at.desc())
        .limit(8)
        .all()
    )

    upcoming_today = today_sessions or ClassSession.query.order_by(
        ClassSession.session_date.desc(), ClassSession.id.desc()
    ).limit(4).all()

    return jsonify({
        "role": user.role,
        "stats": {
            "total_students": total_students,
            "present_students": present_students,
            "absent_students": absent_students,
            "attendance_percentage": attendance_pct,
            "participation_percentage": overview.get("average_engagement_score"),
            "active_sessions": ClassSession.query.filter_by(status="active").count(),
            "total_classrooms": Classroom.query.count(),
            "total_sessions": ClassSession.query.count(),
        },
        "today_classes": [s.to_dict(include_stats=True) for s in upcoming_today],
        "recent_attendance": [a.to_dict() for a in recent_att],
        "notifications": [n.to_dict() for n in notifs],
    }), 200


@dashboard_bp.route("/charts", methods=["GET"])
@auth_required
def charts():
    days = int(request.args.get("days", 14))
    days = max(7, min(60, days))
    cutoff = date.today() - timedelta(days=days)

    sessions = (
        ClassSession.query.filter(ClassSession.session_date >= cutoff)
        .order_by(ClassSession.session_date.asc(), ClassSession.id.asc())
        .all()
    )
    if not sessions:
        sessions = ClassSession.query.order_by(ClassSession.session_date.asc(), ClassSession.id.asc()).limit(14).all()

    # Weekly / session-wise attendance & engagement chart
    overview = analyze_multimodal_overview()
    session_score_map = {s["session_id"]: s["engagement"]["score"] for s in overview.get("sessions", [])}

    daily_map: dict[str, dict] = {}
    for s in sessions:
        dkey = s.session_date.isoformat()
        bucket = daily_map.setdefault(dkey, {"date": dkey, "present": 0, "absent": 0, "total": 0, "eng_scores": []})
        att = Attendance.query.filter_by(session_id=s.id).all()
        enrolled = Student.query.filter_by(classroom_id=s.classroom_id).count()
        present = sum(1 for a in att if a.status in ("present", "late"))
        bucket["present"] += present
        bucket["total"] += max(enrolled, len(att))
        bucket["absent"] += max(0, max(enrolled, len(att)) - present)
        sc = session_score_map.get(s.id)
        if sc is not None:
            bucket["eng_scores"].append(sc)

    weekly_attendance = []
    engagement_trend = []
    for dkey in sorted(daily_map.keys()):
        b = daily_map[dkey]
        rate = round((b["present"] / b["total"]) * 100.0, 1) if b["total"] else 0.0
        eng_avg = round(sum(b["eng_scores"]) / len(b["eng_scores"]), 1) if b["eng_scores"] else None
        short_label = date.fromisoformat(dkey).strftime("%b %d")
        weekly_attendance.append({
            "date": dkey,
            "label": short_label,
            "present": b["present"],
            "absent": b["absent"],
            "attendance_rate": rate,
        })
        engagement_trend.append({
            "date": dkey,
            "label": short_label,
            "engagement_score": eng_avg if eng_avg is not None else 0,
            "has_data": eng_avg is not None,
            "attendance_rate": rate,
        })

    # Subject-wise attendance breakdown
    subject_map: dict[str, dict] = {}
    for s in ClassSession.query.all():
        sname = s.subject.name if s.subject else "General"
        sb = subject_map.setdefault(sname, {"subject": sname, "present": 0, "total": 0})
        att = Attendance.query.filter_by(session_id=s.id).all()
        enrolled = Student.query.filter_by(classroom_id=s.classroom_id).count()
        present = sum(1 for a in att if a.status in ("present", "late"))
        sb["present"] += present
        sb["total"] += max(enrolled, len(att))

    subject_breakdown = [
        {
            "subject": v["subject"],
            "present": v["present"],
            "total": v["total"],
            "attendance_rate": round((v["present"] / v["total"]) * 100.0, 1) if v["total"] else 0.0,
        }
        for v in subject_map.values()
    ]

    return jsonify({
        "weekly_attendance": weekly_attendance,
        "engagement_trend": engagement_trend,
        "subject_breakdown": subject_breakdown,
    }), 200


@dashboard_bp.route("/notifications", methods=["GET"])
@auth_required
def notifications():
    notifs = (
        Notification.query.filter(
            db.or_(Notification.user_id == g.current_user.id, Notification.user_id.is_(None))
        )
        .order_by(Notification.created_at.desc())
        .limit(20)
        .all()
    )
    return jsonify({"notifications": [n.to_dict() for n in notifs]}), 200


@dashboard_bp.route("/notifications/<int:notif_id>/read", methods=["POST"])
@auth_required
def mark_notification_read(notif_id: int):
    notif = Notification.query.get(notif_id)
    if not notif:
        return jsonify({"error": "Notification not found."}), 404
    if notif.user_id is not None and notif.user_id != g.current_user.id:
        return jsonify({"error": "Access denied."}), 403
    notif.is_read = True
    db.session.commit()
    return jsonify({"message": "Marked as read.", "notification": notif.to_dict()}), 200
