from flask import Blueprint, request, jsonify, g
from app.extensions import db
from app.models import User, Student, Teacher, Classroom, Notification
from app.utils.auth import create_access_token, auth_required
from app.utils.validators import validate_email, validate_password, safe_int

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role = (data.get("role") or "student").strip().lower()

    if not name or len(name) < 2:
        return jsonify({"error": "Full name must be at least 2 characters."}), 400
    if not validate_email(email):
        return jsonify({"error": "Please provide a valid email address."}), 400
    ok, err = validate_password(password)
    if not ok:
        return jsonify({"error": err}), 400
    if role not in ("student", "teacher", "admin"):
        return jsonify({"error": "Role must be student, teacher, or admin."}), 400
    if User.query.filter_by(email=email).first():
        return jsonify({"error": "An account with this email already exists."}), 409

    user = User(
        name=name,
        email=email,
        role=role,
        camera_consent=bool(data.get("camera_consent", False)),
        audio_consent=bool(data.get("audio_consent", False)),
    )
    user.set_password(password)
    db.session.add(user)
    db.session.flush()

    if role == "student":
        roll_number = (data.get("roll_number") or f"CP-{user.id:04d}").strip().upper()
        if Student.query.filter_by(roll_number=roll_number).first():
            roll_number = f"CP-{user.id:04d}-{int(user.id)}"
        classroom_id = safe_int(data.get("classroom_id"))
        if not classroom_id:
            first_class = Classroom.query.order_by(Classroom.id.asc()).first()
            classroom_id = first_class.id if first_class else None
        student = Student(
            user_id=user.id,
            roll_number=roll_number,
            classroom_id=classroom_id,
            department=(data.get("department") or "Computer Science").strip(),
            year=safe_int(data.get("year"), 3),
            phone=(data.get("phone") or "").strip(),
        )
        db.session.add(student)
    elif role == "teacher":
        emp_id = (data.get("employee_id") or f"FAC-{user.id:04d}").strip().upper()
        teacher = Teacher(
            user_id=user.id,
            employee_id=emp_id,
            department=(data.get("department") or "Computer Science").strip(),
            title=(data.get("title") or "Assistant Professor").strip(),
        )
        db.session.add(teacher)

    db.session.add(Notification(
        user_id=user.id,
        title="Welcome to ClassPulse AI",
        message="Your account is ready. Camera and audio features remain opt-in and privacy-first.",
        category="success",
    ))
    db.session.commit()

    token = create_access_token(user)
    return jsonify({
        "message": "Registration successful.",
        "token": token,
        "user": user.to_dict(),
    }), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    role_filter = (data.get("role") or "").strip().lower()

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = User.query.filter_by(email=email).first()
    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password."}), 401
    if not user.is_active:
        return jsonify({"error": "This account is deactivated."}), 403
    if role_filter and user.role != role_filter:
        return jsonify({
            "error": f"This account is registered as '{user.role}', not '{role_filter}'."
        }), 403

    token = create_access_token(user)
    return jsonify({
        "message": "Login successful.",
        "token": token,
        "user": user.to_dict(),
    }), 200


@auth_bp.route("/logout", methods=["POST"])
def logout():
    # Stateless JWT logout; client clears token.
    return jsonify({"message": "Logged out successfully."}), 200


@auth_bp.route("/me", methods=["GET"])
@auth_required
def me():
    return jsonify({"user": g.current_user.to_dict()}), 200


@auth_bp.route("/consent", methods=["PUT"])
@auth_required
def update_consent():
    data = request.get_json(silent=True) or {}
    if "camera_consent" in data:
        g.current_user.camera_consent = bool(data["camera_consent"])
    if "audio_consent" in data:
        g.current_user.audio_consent = bool(data["audio_consent"])
    db.session.commit()
    return jsonify({
        "message": "Privacy consent preferences updated.",
        "user": g.current_user.to_dict(),
    }), 200
