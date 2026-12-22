from flask import Blueprint, request, jsonify, g
from app.extensions import db
from app.models import User, Student, Teacher, Classroom, Subject, Attendance, QuizResponse, PollResponse
from app.utils.auth import auth_required, role_required
from app.utils.validators import validate_email, safe_int

students_bp = Blueprint("students", __name__, url_prefix="/api")


@students_bp.route("/students", methods=["GET"])
@role_required("admin", "teacher")
def list_students():
    search = (request.args.get("search") or "").strip().lower()
    classroom_id = safe_int(request.args.get("classroom_id"))

    query = Student.query.join(User, Student.user_id == User.id)
    if classroom_id:
        query = query.filter(Student.classroom_id == classroom_id)
    if search:
        like = f"%{search}%"
        query = query.filter(
            db.or_(
                User.name.ilike(like),
                User.email.ilike(like),
                Student.roll_number.ilike(like),
                Student.department.ilike(like),
            )
        )

    students = query.order_by(Student.roll_number.asc()).all()
    results = []
    for s in students:
        item = s.to_dict()
        att_all = Attendance.query.filter_by(student_id=s.id).all()
        present = sum(1 for a in att_all if a.status in ("present", "late"))
        item["attendance_total"] = len(att_all)
        item["attendance_present"] = present
        item["attendance_pct"] = round((present / len(att_all)) * 100.0, 1) if att_all else None
        item["quiz_count"] = QuizResponse.query.filter_by(student_id=s.id).count()
        item["poll_count"] = PollResponse.query.filter_by(student_id=s.id).count()
        results.append(item)

    return jsonify({"students": results, "total": len(results)}), 200


@students_bp.route("/students", methods=["POST"])
@role_required("admin", "teacher")
def create_student():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    roll_number = (data.get("roll_number") or "").strip().upper()
    password = data.get("password") or "student123"

    if not name or not validate_email(email) or not roll_number:
        return jsonify({"error": "Name, valid email, and roll number are required."}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "A user with this email already exists."}), 409
    if Student.query.filter_by(roll_number=roll_number).first():
        return jsonify({"error": "A student with this roll number already exists."}), 409

    user = User(name=name, email=email, role="student")
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    classroom_id = safe_int(data.get("classroom_id"))
    if classroom_id and not Classroom.query.get(classroom_id):
        db.session.rollback()
        return jsonify({"error": "Selected classroom does not exist."}), 404

    student = Student(
        user_id=user.id,
        roll_number=roll_number,
        classroom_id=classroom_id,
        department=(data.get("department") or "Computer Science").strip(),
        year=safe_int(data.get("year"), 3),
        phone=(data.get("phone") or "").strip(),
    )
    db.session.add(student)
    db.session.commit()
    return jsonify({"message": "Student added successfully.", "student": student.to_dict()}), 201


@students_bp.route("/students/<int:student_id>", methods=["GET"])
@auth_required
def get_student(student_id: int):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404
    if g.current_user.role == "student" and student.user_id != g.current_user.id:
        return jsonify({"error": "Access denied."}), 403

    data = student.to_dict()
    att = Attendance.query.filter_by(student_id=student.id).all()
    present = sum(1 for a in att if a.status in ("present", "late"))
    data["attendance_total"] = len(att)
    data["attendance_present"] = present
    data["attendance_pct"] = round((present / len(att)) * 100.0, 1) if att else None
    data["recent_attendance"] = [a.to_dict() for a in sorted(att, key=lambda x: x.marked_at, reverse=True)[:10]]
    data["quiz_responses"] = [r.to_dict() for r in QuizResponse.query.filter_by(student_id=student.id).order_by(QuizResponse.submitted_at.desc()).limit(10).all()]
    return jsonify({"student": data}), 200


@students_bp.route("/students/<int:student_id>", methods=["PUT"])
@role_required("admin", "teacher")
def update_student(student_id: int):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404

    data = request.get_json(silent=True) or {}
    if "name" in data and data["name"].strip():
        student.user.name = data["name"].strip()
    if "email" in data and data["email"].strip():
        new_email = data["email"].strip().lower()
        if not validate_email(new_email):
            return jsonify({"error": "Invalid email address."}), 400
        existing = User.query.filter(User.email == new_email, User.id != student.user_id).first()
        if existing:
            return jsonify({"error": "Email already in use by another account."}), 409
        student.user.email = new_email
    if "roll_number" in data and data["roll_number"].strip():
        new_roll = data["roll_number"].strip().upper()
        existing = Student.query.filter(Student.roll_number == new_roll, Student.id != student.id).first()
        if existing:
            return jsonify({"error": "Roll number already in use."}), 409
        student.roll_number = new_roll
    if "classroom_id" in data:
        cid = safe_int(data.get("classroom_id"))
        if cid is not None and not Classroom.query.get(cid):
            return jsonify({"error": "Classroom not found."}), 404
        student.classroom_id = cid
    if "department" in data:
        student.department = (data.get("department") or student.department).strip()
    if "year" in data:
        student.year = safe_int(data.get("year"), student.year)
    if "phone" in data:
        student.phone = (data.get("phone") or "").strip()

    db.session.commit()
    return jsonify({"message": "Student updated successfully.", "student": student.to_dict()}), 200


@students_bp.route("/students/<int:student_id>", methods=["DELETE"])
@role_required("admin", "teacher")
def delete_student(student_id: int):
    student = Student.query.get(student_id)
    if not student:
        return jsonify({"error": "Student not found."}), 404
    user = student.user
    db.session.delete(user)
    db.session.commit()
    return jsonify({"message": "Student removed successfully."}), 200


# --- Classrooms & Subjects ---

@students_bp.route("/classrooms", methods=["GET"])
@auth_required
def list_classrooms():
    classrooms = Classroom.query.order_by(Classroom.name.asc()).all()
    return jsonify({"classrooms": [c.to_dict(include_counts=True) for c in classrooms]}), 200


@students_bp.route("/classrooms", methods=["POST"])
@role_required("admin", "teacher")
def create_classroom():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    code = (data.get("code") or "").strip().upper()
    if not name or not code:
        return jsonify({"error": "Classroom name and code are required."}), 400
    if Classroom.query.filter_by(code=code).first():
        return jsonify({"error": "Classroom code already exists."}), 409

    classroom = Classroom(
        name=name,
        code=code,
        department=(data.get("department") or "Computer Science").strip(),
        semester=(data.get("semester") or "Semester 5").strip(),
        capacity=safe_int(data.get("capacity"), 60),
    )
    db.session.add(classroom)
    db.session.commit()
    return jsonify({"message": "Classroom created.", "classroom": classroom.to_dict(include_counts=True)}), 201


@students_bp.route("/subjects", methods=["GET"])
@auth_required
def list_subjects():
    classroom_id = safe_int(request.args.get("classroom_id"))
    q = Subject.query
    if classroom_id:
        q = q.filter_by(classroom_id=classroom_id)
    subjects = q.order_by(Subject.name.asc()).all()
    return jsonify({"subjects": [s.to_dict() for s in subjects]}), 200


@students_bp.route("/subjects", methods=["POST"])
@role_required("admin", "teacher")
def create_subject():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    code = (data.get("code") or "").strip().upper()
    classroom_id = safe_int(data.get("classroom_id"))
    if not name or not code or not classroom_id:
        return jsonify({"error": "Subject name, code, and classroom are required."}), 400
    if Subject.query.filter_by(code=code).first():
        return jsonify({"error": "Subject code already exists."}), 409

    teacher_id = None
    if g.current_user.teacher_profile:
        teacher_id = g.current_user.teacher_profile.id
    elif data.get("teacher_id"):
        teacher_id = safe_int(data.get("teacher_id"))

    subject = Subject(
        name=name,
        code=code,
        classroom_id=classroom_id,
        teacher_id=teacher_id,
        credits=safe_int(data.get("credits"), 4),
    )
    db.session.add(subject)
    db.session.commit()
    return jsonify({"message": "Subject created.", "subject": subject.to_dict()}), 201


@students_bp.route("/teachers", methods=["GET"])
@role_required("admin", "teacher")
def list_teachers():
    teachers = Teacher.query.all()
    return jsonify({"teachers": [t.to_dict() for t in teachers]}), 200
