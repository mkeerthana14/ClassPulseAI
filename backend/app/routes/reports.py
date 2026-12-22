from datetime import date, timedelta
from flask import Blueprint, request, jsonify, send_file
from app.models import ClassSession, Attendance, Student, Subject
from app.utils.auth import role_required
from app.utils.validators import safe_int
from app.ai.multimodal_agent import analyze_multimodal_overview
from app.services.report_service import generate_csv_bytes, generate_pdf_bytes

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")


@reports_bp.route("/attendance", methods=["GET"])
@role_required("admin", "teacher")
def attendance_report():
    period = (request.args.get("period") or "monthly").strip().lower()  # daily | weekly | monthly | all
    fmt = (request.args.get("format") or "json").strip().lower()        # json | csv | pdf
    classroom_id = safe_int(request.args.get("classroom_id"))
    subject_id = safe_int(request.args.get("subject_id"))

    q = ClassSession.query
    if classroom_id:
        q = q.filter_by(classroom_id=classroom_id)
    if subject_id:
        q = q.filter_by(subject_id=subject_id)

    today = date.today()
    if period == "daily":
        q = q.filter(ClassSession.session_date == today)
    elif period == "weekly":
        q = q.filter(ClassSession.session_date >= today - timedelta(days=7))
    elif period == "monthly":
        q = q.filter(ClassSession.session_date >= today - timedelta(days=30))

    sessions = q.order_by(ClassSession.session_date.desc(), ClassSession.id.desc()).all()
    session_rows = [s.to_dict(include_stats=True) for s in sessions]

    # Student-wise summary
    s_q = Student.query
    if classroom_id:
        s_q = s_q.filter_by(classroom_id=classroom_id)
    students = s_q.order_by(Student.roll_number.asc()).all()
    session_ids = [s["id"] for s in session_rows]
    student_summary = []
    for st in students:
        recs = Attendance.query.filter(
            Attendance.student_id == st.id,
            Attendance.session_id.in_(session_ids),
        ).all() if session_ids else []
        present = sum(1 for r in recs if r.status in ("present", "late"))
        total = len(recs)
        student_summary.append({
            "student_id": st.id,
            "roll_number": st.roll_number,
            "name": st.user.name if st.user else "",
            "classroom": st.classroom.name if st.classroom else "",
            "present": present,
            "absent": total - present,
            "total": total,
            "attendance_rate": round((present / total) * 100.0, 1) if total else 0.0,
        })

    # Subject-wise summary
    subj_map: dict[str, dict] = {}
    for row in session_rows:
        sn = row["subject_name"] or "General"
        item = subj_map.setdefault(sn, {"subject": sn, "sessions": 0, "present": 0, "total": 0})
        item["sessions"] += 1
        item["present"] += row["present_count"]
        item["total"] += row["total_students"]
    subject_summary = [
        {**v, "attendance_rate": round((v["present"] / v["total"]) * 100.0, 1) if v["total"] else 0.0}
        for v in subj_map.values()
    ]

    if fmt == "csv":
        headers = ["Date", "Classroom", "Subject", "Topic", "Mode", "Present", "Absent", "Total", "Rate (%)"]
        rows = [
            [
                r["session_date"],
                r["classroom_name"],
                r["subject_name"],
                r["topic"],
                r["mode"].upper(),
                r["present_count"],
                r["absent_count"],
                r["total_students"],
                r["attendance_rate"],
            ]
            for r in session_rows
        ]
        buf = generate_csv_bytes(headers, rows)
        return send_file(
            buf,
            mimetype="text/csv",
            as_attachment=True,
            download_name=f"classpulse-attendance-{period}.csv",
        )

    if fmt == "pdf":
        headers = ["Date", "Classroom", "Subject", "Topic", "Present", "Absent", "Rate (%)"]
        rows = [
            [
                r["session_date"],
                r["classroom_name"],
                r["subject_name"],
                r["topic"][:30],
                r["present_count"],
                r["absent_count"],
                f"{r['attendance_rate']}%",
            ]
            for r in session_rows
        ]
        buf = generate_pdf_bytes(
            "ClassPulse AI — Attendance Report",
            f"Period: {period.title()} | Sessions: {len(session_rows)}",
            headers,
            rows or [["No sessions found for selected filters", "-", "-", "-", "-", "-", "-"]],
        )
        return send_file(
            buf,
            mimetype="application/pdf",
            as_attachment=True,
            download_name=f"classpulse-attendance-{period}.pdf",
        )

    return jsonify({
        "period": period,
        "session_count": len(session_rows),
        "sessions": session_rows,
        "student_summary": student_summary,
        "subject_summary": subject_summary,
    }), 200


@reports_bp.route("/engagement", methods=["GET"])
@role_required("admin", "teacher")
def engagement_report():
    fmt = (request.args.get("format") or "json").strip().lower()
    classroom_id = safe_int(request.args.get("classroom_id"))

    overview = analyze_multimodal_overview(classroom_id=classroom_id)
    sessions = overview.get("sessions", [])

    if fmt == "csv":
        headers = [
            "Date", "Classroom", "Subject", "Topic", "Attendance (%)",
            "Quiz Part. (%)", "Poll Part. (%)", "Activity Part. (%)",
            "Engagement Score", "Data Status", "Audio Speech (%)",
        ]
        rows = [
            [
                s["session_date"],
                s["classroom_name"],
                s["subject_name"],
                s["topic"],
                s["attendance"]["rate_pct"],
                s["participation"]["quiz_participation_pct"],
                s["participation"]["poll_participation_pct"],
                s["participation"]["activity_participation_pct"],
                s["engagement"]["score"],
                s["engagement"]["status"],
                s["contextual_signals"]["audio"].get("speech_activity_pct") if s["contextual_signals"]["audio"].get("enabled") else "Disabled",
            ]
            for s in sessions
        ]
        buf = generate_csv_bytes(headers, rows)
        return send_file(
            buf,
            mimetype="text/csv",
            as_attachment=True,
            download_name="classpulse-engagement-report.csv",
        )

    if fmt == "pdf":
        headers = ["Date", "Subject", "Topic", "Att. (%)", "Quiz (%)", "Poll (%)", "Score", "Status"]
        rows = [
            [
                s["session_date"],
                s["subject_name"],
                s["topic"][:26],
                s["attendance"]["rate_pct"] if s["attendance"]["rate_pct"] is not None else "-",
                s["participation"]["quiz_participation_pct"] if s["participation"]["quiz_participation_pct"] is not None else "-",
                s["participation"]["poll_participation_pct"] if s["participation"]["poll_participation_pct"] is not None else "-",
                s["engagement"]["score"] if s["engagement"]["score"] is not None else "N/A",
                s["engagement"]["status"],
            ]
            for s in sessions
        ]
        buf = generate_pdf_bytes(
            "ClassPulse AI — Classroom Engagement Report",
            f"Scoring: 40% Quiz | 30% Poll | 30% Activity (Missing signals excluded without penalty)",
            headers,
            rows or [["No sessions recorded", "-", "-", "-", "-", "-", "-", "-"]],
        )
        return send_file(
            buf,
            mimetype="application/pdf",
            as_attachment=True,
            download_name="classpulse-engagement-report.pdf",
        )

    return jsonify(overview), 200
