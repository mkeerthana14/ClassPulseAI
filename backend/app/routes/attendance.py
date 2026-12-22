import base64
import io
import secrets
from datetime import datetime, timedelta, timezone
import qrcode
from flask import Blueprint, request, jsonify, g, current_app
from app.extensions import db
from app.models import ClassSession, Attendance, Student, Classroom, Subject, Notification
from app.utils.auth import auth_required, role_required
from app.utils.validators import parse_iso_date, safe_int
from app.vision.face_detector import detector

attendance_bp = Blueprint("attendance", __name__, url_prefix="/api/attendance")


def _generate_qr_data_url(payload: str) -> str:
    img = qrcode.make(payload)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


@attendance_bp.route("/sessions", methods=["GET"])
@auth_required
def list_sessions():
    classroom_id = safe_int(request.args.get("classroom_id"))
    subject_id = safe_int(request.args.get("subject_id"))
    status = (request.args.get("status") or "").strip().lower()

    q = ClassSession.query
    if g.current_user.role == "student" and g.current_user.student_profile:
        q = q.filter_by(classroom_id=g.current_user.student_profile.classroom_id)
    elif classroom_id:
        q = q.filter_by(classroom_id=classroom_id)
    if subject_id:
        q = q.filter_by(subject_id=subject_id)
    if status in ("scheduled", "active", "completed"):
        q = q.filter_by(status=status)

    sessions = q.order_by(ClassSession.session_date.desc(), ClassSession.id.desc()).all()
    return jsonify({"sessions": [s.to_dict(include_stats=True) for s in sessions]}), 200


@attendance_bp.route("/sessions/<int:session_id>", methods=["GET"])
@auth_required
def get_session_detail(session_id: int):
    session = ClassSession.query.get(session_id)
    if not session:
        return jsonify({"error": "Session not found."}), 404

    students = Student.query.filter_by(classroom_id=session.classroom_id).order_by(Student.roll_number.asc()).all()
    att_map = {a.student_id: a for a in Attendance.query.filter_by(session_id=session.id).all()}

    present_list = []
    absent_list = []
    for s in students:
        rec = att_map.get(s.id)
        if rec and rec.status in ("present", "late", "excused"):
            present_list.append({
                "student_id": s.id,
                "name": s.user.name if s.user else "",
                "roll_number": s.roll_number,
                "attendance_id": rec.id,
                "status": rec.status,
                "method": rec.method,
                "notes": rec.notes or "",
                "marked_at": rec.marked_at.isoformat() if rec.marked_at else None,
            })
        else:
            absent_list.append({
                "student_id": s.id,
                "name": s.user.name if s.user else "",
                "roll_number": s.roll_number,
                "attendance_id": rec.id if rec else None,
                "status": rec.status if rec else "absent",
                "method": rec.method if rec else None,
            })

    return jsonify({
        "session": session.to_dict(include_stats=True),
        "present_students": present_list,
        "absent_students": absent_list,
    }), 200


@attendance_bp.route("/start", methods=["POST"])
@role_required("admin", "teacher")
def start_session():
    data = request.get_json(silent=True) or {}
    classroom_id = safe_int(data.get("classroom_id"))
    subject_id = safe_int(data.get("subject_id"))
    if not classroom_id or not subject_id:
        return jsonify({"error": "Classroom and subject are required."}), 400

    classroom = Classroom.query.get(classroom_id)
    subject = Subject.query.get(subject_id)
    if not classroom or not subject:
        return jsonify({"error": "Classroom or subject not found."}), 404

    try:
        session_date = parse_iso_date(data.get("session_date"))
    except ValueError:
        return jsonify({"error": "Invalid session_date format. Use YYYY-MM-DD."}), 400

    mode = (data.get("mode") or "qr").strip().lower()
    if mode not in ("qr", "vision", "hybrid", "manual"):
        mode = "qr"

    ttl_minutes = safe_int(data.get("qr_ttl_minutes"), 30)
    token = f"CP-{secrets.token_urlsafe(8).upper()}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=max(5, min(180, ttl_minutes)))

    teacher_id = g.current_user.teacher_profile.id if g.current_user.teacher_profile else subject.teacher_id

    session = ClassSession(
        classroom_id=classroom_id,
        subject_id=subject_id,
        teacher_id=teacher_id,
        topic=(data.get("topic") or f"{subject.name} Lecture").strip(),
        session_date=session_date,
        start_time=(data.get("start_time") or "09:00").strip(),
        end_time=(data.get("end_time") or "10:00").strip(),
        status="active",
        mode=mode,
        qr_token=token,
        qr_expires_at=expires_at,
        vision_enabled=(mode in ("vision", "hybrid") and bool(data.get("camera_consent", False))),
        audio_enabled=bool(data.get("audio_enabled", False) and data.get("audio_consent", False)),
    )
    db.session.add(session)
    db.session.commit()

    qr_payload = f"CLASSPULSE:{session.id}:{token}"
    qr_image = _generate_qr_data_url(qr_payload)

    return jsonify({
        "message": "Attendance session started.",
        "session": session.to_dict(include_stats=True),
        "qr_payload": qr_payload,
        "qr_image": qr_image,
    }), 201


@attendance_bp.route("/sessions/<int:session_id>/qr", methods=["GET"])
@role_required("admin", "teacher")
def get_session_qr(session_id: int):
    session = ClassSession.query.get(session_id)
    if not session:
        return jsonify({"error": "Session not found."}), 404
    if not session.qr_token:
        session.qr_token = f"CP-{secrets.token_urlsafe(8).upper()}"
        session.qr_expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
        db.session.commit()

    qr_payload = f"CLASSPULSE:{session.id}:{session.qr_token}"
    return jsonify({
        "session_id": session.id,
        "qr_token": session.qr_token,
        "qr_payload": qr_payload,
        "qr_expires_at": session.qr_expires_at.isoformat() if session.qr_expires_at else None,
        "qr_image": _generate_qr_data_url(qr_payload),
    }), 200


@attendance_bp.route("/sessions/<int:session_id>/close", methods=["POST"])
@role_required("admin", "teacher")
def close_session(session_id: int):
    session = ClassSession.query.get(session_id)
    if not session:
        return jsonify({"error": "Session not found."}), 404

    session.status = "completed"
    # Fill absent records for enrolled students not yet marked so analytics stay exact
    students = Student.query.filter_by(classroom_id=session.classroom_id).all()
    existing_ids = {
        a.student_id for a in Attendance.query.filter_by(session_id=session.id).all()
    }
    added_absent = 0
    for s in students:
        if s.id not in existing_ids:
            db.session.add(Attendance(
                session_id=session.id,
                student_id=s.id,
                status="absent",
                method="manual",
                verified_by_id=g.current_user.id,
                notes="Auto-finalized when session closed",
            ))
            added_absent += 1

    db.session.commit()
    return jsonify({
        "message": f"Session closed. {added_absent} unmarked student(s) finalized as absent.",
        "session": session.to_dict(include_stats=True),
    }), 200


@attendance_bp.route("/mark", methods=["POST"])
@auth_required
def mark_attendance():
    data = request.get_json(silent=True) or {}
    session_id = safe_int(data.get("session_id"))
    qr_token = (data.get("qr_token") or "").strip()
    qr_payload = (data.get("qr_payload") or "").strip()

    # Allow scanning full CLASSPULSE:<id>:<token> payload
    if qr_payload and qr_payload.startswith("CLASSPULSE:"):
        parts = qr_payload.split(":")
        if len(parts) == 3:
            session_id = safe_int(parts[1])
            qr_token = parts[2].strip()

    session = None
    if session_id:
        session = ClassSession.query.get(session_id)
    elif qr_token:
        session = ClassSession.query.filter_by(qr_token=qr_token).first()

    if not session:
        return jsonify({"error": "Attendance session not found."}), 404

    user = g.current_user
    method = (data.get("method") or "qr").strip().lower()
    if method not in ("qr", "vision_presence", "manual"):
        method = "qr"

    # Student self check-in: ONLY allowed via valid QR token!
    if user.role == "student":
        student = user.student_profile
        if not student:
            return jsonify({"error": "Student profile not found."}), 404
        if student.classroom_id != session.classroom_id:
            return jsonify({"error": "You are not enrolled in this classroom."}), 403
        if session.status != "active":
            return jsonify({"error": "This attendance session is no longer active."}), 400
        if not qr_token or qr_token.upper() != (session.qr_token or "").upper():
            return jsonify({"error": "Invalid QR attendance token."}), 400
        if session.qr_expires_at:
            exp = session.qr_expires_at
            if exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) > exp:
                return jsonify({"error": "QR code has expired. Ask your teacher for a fresh code."}), 400

        student_id = student.id
        status = "present"
        method = "qr"
    else:
        # Teacher or Admin manual/verified marking
        student_id = safe_int(data.get("student_id"))
        if not student_id:
            return jsonify({"error": "student_id is required."}), 400
        student = Student.query.get(student_id)
        if not student:
            return jsonify({"error": "Student not found."}), 404
        status = (data.get("status") or "present").strip().lower()
        if status not in ("present", "absent", "late", "excused"):
            return jsonify({"error": "Status must be present, absent, late, or excused."}), 400

    existing = Attendance.query.filter_by(session_id=session.id, student_id=student_id).first()
    if existing:
        if user.role == "student":
            return jsonify({
                "error": "Duplicate attendance prevented. You are already marked for this session.",
                "attendance": existing.to_dict(),
            }), 409
        # Teacher/admin can explicitly override existing status
        existing.status = status
        existing.method = method
        existing.verified_by_id = user.id
        if "notes" in data:
            existing.notes = (data.get("notes") or "").strip()[:255]
        db.session.commit()
        return jsonify({
            "message": f"Attendance updated to '{status}'.",
            "attendance": existing.to_dict(),
        }), 200

    record = Attendance(
        session_id=session.id,
        student_id=student_id,
        status=status,
        method=method,
        verified_by_id=user.id,
        notes=(data.get("notes") or "").strip()[:255],
    )
    db.session.add(record)
    db.session.add(Notification(
        user_id=student.user_id,
        title="Attendance Recorded",
        message=f"Marked {status.upper()} for {session.subject.name} ({session.session_date.isoformat()}) via {method.upper()}.",
        category="success" if status in ("present", "late") else "warning",
    ))
    db.session.commit()

    return jsonify({
        "message": "Attendance marked successfully.",
        "attendance": record.to_dict(),
    }), 201


@attendance_bp.route("/<int:attendance_id>", methods=["PUT"])
@role_required("admin", "teacher")
def update_attendance(attendance_id: int):
    record = Attendance.query.get(attendance_id)
    if not record:
        return jsonify({"error": "Attendance record not found."}), 404
    data = request.get_json(silent=True) or {}
    status = (data.get("status") or record.status).strip().lower()
    if status not in ("present", "absent", "late", "excused"):
        return jsonify({"error": "Invalid attendance status."}), 400
    record.status = status
    record.method = "manual"
    record.verified_by_id = g.current_user.id
    if "notes" in data:
        record.notes = (data.get("notes") or "").strip()[:255]
    db.session.commit()
    return jsonify({"message": "Attendance updated.", "attendance": record.to_dict()}), 200


@attendance_bp.route("/vision-detect", methods=["POST"])
@role_required("admin", "teacher")
def vision_detect():
    if not current_app.config.get("ALLOW_VISION_MODULE", True):
        return jsonify({"error": "Vision module is disabled by server policy."}), 403

    data = request.get_json(silent=True) or {}
    if not data.get("consent_confirmed"):
        return jsonify({
            "error": "Explicit classroom consent is required before enabling camera presence detection."
        }), 400

    image_b64 = data.get("image")
    if not image_b64:
        return jsonify({"error": "Camera frame image data is required."}), 400

    result = detector.detect_from_base64(image_b64)
    if not result.get("success"):
        return jsonify(result), 422

    # Optionally update session's anonymous presence count (NO raw frames saved)
    session_id = safe_int(data.get("session_id"))
    if session_id:
        session = ClassSession.query.get(session_id)
        if session:
            session.vision_enabled = True
            prev = session.vision_presence_count or 0
            session.vision_presence_count = max(prev, int(result["face_count"]))
            db.session.commit()
            result["session_peak_presence"] = session.vision_presence_count

    return jsonify(result), 200


@attendance_bp.route("", methods=["GET"])
@auth_required
def list_attendance():
    session_id = safe_int(request.args.get("session_id"))
    classroom_id = safe_int(request.args.get("classroom_id"))
    subject_id = safe_int(request.args.get("subject_id"))
    date_str = (request.args.get("date") or "").strip()

    q = Attendance.query.join(ClassSession, Attendance.session_id == ClassSession.id)
    if g.current_user.role == "student":
        if not g.current_user.student_profile:
            return jsonify({"records": []}), 200
        q = q.filter(Attendance.student_id == g.current_user.student_profile.id)

    if session_id:
        q = q.filter(Attendance.session_id == session_id)
    if classroom_id:
        q = q.filter(ClassSession.classroom_id == classroom_id)
    if subject_id:
        q = q.filter(ClassSession.subject_id == subject_id)
    if date_str:
        try:
            q = q.filter(ClassSession.session_date == parse_iso_date(date_str))
        except ValueError:
            return jsonify({"error": "Invalid date format. Use YYYY-MM-DD."}), 400

    records = q.order_by(Attendance.marked_at.desc()).limit(250).all()
    return jsonify({"records": [r.to_dict() for r in records], "total": len(records)}), 200


@attendance_bp.route("/student/<int:student_id>", methods=["GET"])
@auth_required
def student_attendance(student_id: int):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404
    if g.current_user.role == "student" and student.user_id != g.current_user.id:
        return jsonify({"error": "Access denied."}), 403

    records = (
        Attendance.query.filter_by(student_id=student_id)
        .join(ClassSession, Attendance.session_id == ClassSession.id)
        .order_by(ClassSession.session_date.desc(), Attendance.marked_at.desc())
        .all()
    )
    total = len(records)
    present = sum(1 for r in records if r.status in ("present", "late"))
    absent = sum(1 for r in records if r.status == "absent")
    pct = round((present / total) * 100.0, 1) if total else 0.0

    # Subject-wise breakdown
    by_subject: dict[str, dict] = {}
    for r in records:
        subj = r.session.subject.name if r.session and r.session.subject else "General"
        entry = by_subject.setdefault(subj, {"subject": subj, "present": 0, "total": 0})
        entry["total"] += 1
        if r.status in ("present", "late"):
            entry["present"] += 1
    subject_summary = [
        {**v, "percentage": round((v["present"] / v["total"]) * 100.0, 1) if v["total"] else 0.0}
        for v in by_subject.values()
    ]

    return jsonify({
        "student": student.to_dict(),
        "summary": {
            "total_sessions": total,
            "present": present,
            "absent": absent,
            "percentage": pct,
        },
        "by_subject": subject_summary,
        "records": [r.to_dict() for r in records],
    }), 200


@attendance_bp.route("/report", methods=["GET"])
@role_required("admin", "teacher")
def attendance_report():
    classroom_id = safe_int(request.args.get("classroom_id"))
    q = ClassSession.query
    if classroom_id:
        q = q.filter_by(classroom_id=classroom_id)
    sessions = q.order_by(ClassSession.session_date.desc()).all()
    summary = [s.to_dict(include_stats=True) for s in sessions]
    avg_rate = round(sum(s["attendance_rate"] for s in summary) / len(summary), 1) if summary else 0.0
    return jsonify({
        "average_attendance_rate": avg_rate,
        "session_count": len(summary),
        "sessions": summary,
    }), 200
