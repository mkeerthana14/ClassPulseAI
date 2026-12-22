from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(180), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(256), nullable=False)
    role = db.Column(db.String(20), nullable=False, index=True)  # admin | teacher | student
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    camera_consent = db.Column(db.Boolean, default=False, nullable=False)
    audio_consent = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    student_profile = db.relationship("Student", back_populates="user", uselist=False, cascade="all, delete-orphan")
    teacher_profile = db.relationship("Teacher", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = db.relationship("Notification", back_populates="user", cascade="all, delete-orphan")

    def set_password(self, password: str) -> None:
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        data = {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "is_active": self.is_active,
            "camera_consent": self.camera_consent,
            "audio_consent": self.audio_consent,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if self.role == "student" and self.student_profile:
            data["student_id"] = self.student_profile.id
            data["roll_number"] = self.student_profile.roll_number
            data["classroom_id"] = self.student_profile.classroom_id
        if self.role == "teacher" and self.teacher_profile:
            data["teacher_id"] = self.teacher_profile.id
            data["department"] = self.teacher_profile.department
        return data


class Classroom(db.Model):
    __tablename__ = "classrooms"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    code = db.Column(db.String(40), unique=True, nullable=False, index=True)
    department = db.Column(db.String(100), default="Computer Science", nullable=False)
    semester = db.Column(db.String(40), default="Semester 5", nullable=False)
    capacity = db.Column(db.Integer, default=60, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    students = db.relationship("Student", back_populates="classroom")
    subjects = db.relationship("Subject", back_populates="classroom")
    sessions = db.relationship("ClassSession", back_populates="classroom")

    def to_dict(self, include_counts=False):
        data = {
            "id": self.id,
            "name": self.name,
            "code": self.code,
            "department": self.department,
            "semester": self.semester,
            "capacity": self.capacity,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_counts:
            data["student_count"] = len(self.students)
            data["subject_count"] = len(self.subjects)
        return data


class Teacher(db.Model):
    __tablename__ = "teachers"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    employee_id = db.Column(db.String(50), unique=True, nullable=False)
    department = db.Column(db.String(100), default="Computer Science", nullable=False)
    title = db.Column(db.String(100), default="Assistant Professor", nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    user = db.relationship("User", back_populates="teacher_profile")
    subjects = db.relationship("Subject", back_populates="teacher")
    sessions = db.relationship("ClassSession", back_populates="teacher")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.user.name if self.user else None,
            "email": self.user.email if self.user else None,
            "employee_id": self.employee_id,
            "department": self.department,
            "title": self.title,
        }


class Student(db.Model):
    __tablename__ = "students"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    roll_number = db.Column(db.String(50), unique=True, nullable=False, index=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey("classrooms.id", ondelete="SET NULL"), nullable=True, index=True)
    department = db.Column(db.String(100), default="Computer Science", nullable=False)
    year = db.Column(db.Integer, default=3, nullable=False)
    phone = db.Column(db.String(30), default="", nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    user = db.relationship("User", back_populates="student_profile")
    classroom = db.relationship("Classroom", back_populates="students")
    attendance_records = db.relationship("Attendance", back_populates="student", cascade="all, delete-orphan")
    engagement_records = db.relationship("EngagementRecord", back_populates="student", cascade="all, delete-orphan")
    quiz_responses = db.relationship("QuizResponse", back_populates="student", cascade="all, delete-orphan")
    poll_responses = db.relationship("PollResponse", back_populates="student", cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "name": self.user.name if self.user else "",
            "email": self.user.email if self.user else "",
            "roll_number": self.roll_number,
            "classroom_id": self.classroom_id,
            "classroom_name": self.classroom.name if self.classroom else "Unassigned",
            "classroom_code": self.classroom.code if self.classroom else None,
            "department": self.department,
            "year": self.year,
            "phone": self.phone or "",
            "camera_consent": self.user.camera_consent if self.user else False,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Subject(db.Model):
    __tablename__ = "subjects"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    code = db.Column(db.String(40), unique=True, nullable=False, index=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False)
    teacher_id = db.Column(db.Integer, db.ForeignKey("teachers.id", ondelete="SET NULL"), nullable=True)
    credits = db.Column(db.Integer, default=4, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    classroom = db.relationship("Classroom", back_populates="subjects")
    teacher = db.relationship("Teacher", back_populates="subjects")
    sessions = db.relationship("ClassSession", back_populates="subject")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "code": self.code,
            "classroom_id": self.classroom_id,
            "classroom_name": self.classroom.name if self.classroom else None,
            "teacher_id": self.teacher_id,
            "teacher_name": self.teacher.user.name if self.teacher and self.teacher.user else None,
            "credits": self.credits,
        }


class ClassSession(db.Model):
    __tablename__ = "class_sessions"

    id = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey("classrooms.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_id = db.Column(db.Integer, db.ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id = db.Column(db.Integer, db.ForeignKey("teachers.id", ondelete="SET NULL"), nullable=True)
    topic = db.Column(db.String(200), default="General Lecture", nullable=False)
    session_date = db.Column(db.Date, nullable=False, index=True)
    start_time = db.Column(db.String(10), default="09:00", nullable=False)
    end_time = db.Column(db.String(10), default="10:00", nullable=False)
    status = db.Column(db.String(20), default="active", nullable=False)  # scheduled | active | completed
    mode = db.Column(db.String(20), default="qr", nullable=False)  # qr | vision | hybrid | manual
    qr_token = db.Column(db.String(120), unique=True, nullable=True, index=True)
    qr_expires_at = db.Column(db.DateTime(timezone=True), nullable=True)

    # Privacy-preserving aggregated signals (NO raw images, NO raw audio)
    vision_enabled = db.Column(db.Boolean, default=False, nullable=False)
    vision_presence_count = db.Column(db.Integer, nullable=True)
    audio_enabled = db.Column(db.Boolean, default=False, nullable=False)
    audio_avg_level_db = db.Column(db.Float, nullable=True)
    audio_speech_ratio = db.Column(db.Float, nullable=True)  # 0.0 to 1.0 aggregated classroom level
    audio_noise_ratio = db.Column(db.Float, nullable=True)   # 0.0 to 1.0 aggregated background noise

    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    classroom = db.relationship("Classroom", back_populates="sessions")
    subject = db.relationship("Subject", back_populates="sessions")
    teacher = db.relationship("Teacher", back_populates="sessions")
    attendance_records = db.relationship("Attendance", back_populates="session", cascade="all, delete-orphan")
    engagement_records = db.relationship("EngagementRecord", back_populates="session", cascade="all, delete-orphan")
    quizzes = db.relationship("Quiz", back_populates="session", cascade="all, delete-orphan")
    polls = db.relationship("Poll", back_populates="session", cascade="all, delete-orphan")

    def to_dict(self, include_stats=False):
        data = {
            "id": self.id,
            "classroom_id": self.classroom_id,
            "classroom_name": self.classroom.name if self.classroom else None,
            "subject_id": self.subject_id,
            "subject_name": self.subject.name if self.subject else None,
            "subject_code": self.subject.code if self.subject else None,
            "teacher_id": self.teacher_id,
            "teacher_name": self.teacher.user.name if self.teacher and self.teacher.user else None,
            "topic": self.topic,
            "session_date": self.session_date.isoformat() if self.session_date else None,
            "start_time": self.start_time,
            "end_time": self.end_time,
            "status": self.status,
            "mode": self.mode,
            "qr_token": self.qr_token,
            "qr_expires_at": self.qr_expires_at.isoformat() if self.qr_expires_at else None,
            "vision_enabled": self.vision_enabled,
            "vision_presence_count": self.vision_presence_count,
            "audio_enabled": self.audio_enabled,
            "audio_avg_level_db": round(self.audio_avg_level_db, 2) if self.audio_avg_level_db is not None else None,
            "audio_speech_ratio": round(self.audio_speech_ratio, 3) if self.audio_speech_ratio is not None else None,
            "audio_noise_ratio": round(self.audio_noise_ratio, 3) if self.audio_noise_ratio is not None else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_stats:
            present = sum(1 for a in self.attendance_records if a.status in ("present", "late"))
            total = len(self.classroom.students) if self.classroom else len(self.attendance_records)
            data["present_count"] = present
            data["total_students"] = total
            data["absent_count"] = max(0, total - present)
            data["attendance_rate"] = round((present / total) * 100, 1) if total else 0.0
        return data


class Attendance(db.Model):
    __tablename__ = "attendance"
    __table_args__ = (
        db.UniqueConstraint("session_id", "student_id", name="uq_attendance_session_student"),
    )

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    status = db.Column(db.String(20), nullable=False, default="present")  # present | absent | late | excused
    method = db.Column(db.String(30), nullable=False, default="qr")       # qr | vision_presence | manual
    verified_by_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = db.Column(db.String(255), default="", nullable=True)
    marked_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    session = db.relationship("ClassSession", back_populates="attendance_records")
    student = db.relationship("Student", back_populates="attendance_records")
    verified_by = db.relationship("User", foreign_keys=[verified_by_id])

    def to_dict(self):
        return {
            "id": self.id,
            "session_id": self.session_id,
            "student_id": self.student_id,
            "student_name": self.student.user.name if self.student and self.student.user else None,
            "roll_number": self.student.roll_number if self.student else None,
            "classroom_name": self.session.classroom.name if self.session and self.session.classroom else None,
            "subject_name": self.session.subject.name if self.session and self.session.subject else None,
            "subject_id": self.session.subject_id if self.session else None,
            "session_date": self.session.session_date.isoformat() if self.session and self.session.session_date else None,
            "status": self.status,
            "method": self.method,
            "notes": self.notes or "",
            "marked_at": self.marked_at.isoformat() if self.marked_at else None,
        }


class EngagementRecord(db.Model):
    __tablename__ = "engagement_records"

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=True, index=True)
    activity_type = db.Column(db.String(40), nullable=False)  # quiz | poll | activity | audio_aggregate | vision_presence
    title = db.Column(db.String(160), default="Classroom Activity", nullable=False)
    score = db.Column(db.Float, nullable=True)  # Normalized 0..100 when applicable
    summary = db.Column(db.String(300), default="", nullable=True)
    extra_data = db.Column(db.JSON, nullable=True)  # Aggregated non-biometric metadata only
    recorded_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    session = db.relationship("ClassSession", back_populates="engagement_records")
    student = db.relationship("Student", back_populates="engagement_records")

    def to_dict(self):
        return {
            "id": self.id,
            "session_id": self.session_id,
            "student_id": self.student_id,
            "student_name": self.student.user.name if self.student and self.student.user else "Classroom Aggregate",
            "subject_name": self.session.subject.name if self.session and self.session.subject else None,
            "classroom_name": self.session.classroom.name if self.session and self.session.classroom else None,
            "activity_type": self.activity_type,
            "title": self.title,
            "score": round(self.score, 2) if self.score is not None else None,
            "summary": self.summary or "",
            "extra_data": self.extra_data or {},
            "recorded_at": self.recorded_at.isoformat() if self.recorded_at else None,
        }


class Quiz(db.Model):
    __tablename__ = "quizzes"

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    title = db.Column(db.String(180), nullable=False)
    description = db.Column(db.String(400), default="", nullable=True)
    questions = db.Column(db.JSON, nullable=False)  # [{question, options: [...], correct_index}]
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    session = db.relationship("ClassSession", back_populates="quizzes")
    responses = db.relationship("QuizResponse", back_populates="quiz", cascade="all, delete-orphan")

    def to_dict(self, hide_answers=False, include_stats=False):
        qs = []
        for q in (self.questions or []):
            item = {"question": q.get("question", ""), "options": q.get("options", [])}
            if not hide_answers:
                item["correct_index"] = q.get("correct_index", 0)
            qs.append(item)

        data = {
            "id": self.id,
            "session_id": self.session_id,
            "classroom_name": self.session.classroom.name if self.session and self.session.classroom else None,
            "subject_name": self.session.subject.name if self.session and self.session.subject else None,
            "title": self.title,
            "description": self.description or "",
            "questions": qs,
            "question_count": len(qs),
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_stats:
            count = len(self.responses)
            avg = round(sum(r.score for r in self.responses) / count, 1) if count else 0.0
            data["response_count"] = count
            data["average_score"] = avg
        return data


class QuizResponse(db.Model):
    __tablename__ = "quiz_responses"
    __table_args__ = (
        db.UniqueConstraint("quiz_id", "student_id", name="uq_quiz_response_student"),
    )

    id = db.Column(db.Integer, primary_key=True)
    quiz_id = db.Column(db.Integer, db.ForeignKey("quizzes.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    answers = db.Column(db.JSON, nullable=False)  # [index, ...]
    score = db.Column(db.Float, nullable=False, default=0.0)  # 0..100
    correct_count = db.Column(db.Integer, nullable=False, default=0)
    total_questions = db.Column(db.Integer, nullable=False, default=0)
    submitted_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    quiz = db.relationship("Quiz", back_populates="responses")
    student = db.relationship("Student", back_populates="quiz_responses")

    def to_dict(self):
        return {
            "id": self.id,
            "quiz_id": self.quiz_id,
            "quiz_title": self.quiz.title if self.quiz else None,
            "student_id": self.student_id,
            "student_name": self.student.user.name if self.student and self.student.user else None,
            "answers": self.answers,
            "score": round(self.score, 1),
            "correct_count": self.correct_count,
            "total_questions": self.total_questions,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
        }


class Poll(db.Model):
    __tablename__ = "polls"

    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    question = db.Column(db.String(300), nullable=False)
    options = db.Column(db.JSON, nullable=False)  # ["Yes", "No", ...]
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    session = db.relationship("ClassSession", back_populates="polls")
    responses = db.relationship("PollResponse", back_populates="poll", cascade="all, delete-orphan")

    def to_dict(self, include_results=True):
        data = {
            "id": self.id,
            "session_id": self.session_id,
            "classroom_name": self.session.classroom.name if self.session and self.session.classroom else None,
            "subject_name": self.session.subject.name if self.session and self.session.subject else None,
            "question": self.question,
            "options": self.options or [],
            "is_active": self.is_active,
            "response_count": len(self.responses),
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_results:
            counts = {opt: 0 for opt in (self.options or [])}
            for r in self.responses:
                if r.selected_option in counts:
                    counts[r.selected_option] += 1
            data["results"] = [{"option": k, "votes": v} for k, v in counts.items()]
        return data


class PollResponse(db.Model):
    __tablename__ = "poll_responses"
    __table_args__ = (
        db.UniqueConstraint("poll_id", "student_id", name="uq_poll_response_student"),
    )

    id = db.Column(db.Integer, primary_key=True)
    poll_id = db.Column(db.Integer, db.ForeignKey("polls.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id = db.Column(db.Integer, db.ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    selected_option = db.Column(db.String(200), nullable=False)
    submitted_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    poll = db.relationship("Poll", back_populates="responses")
    student = db.relationship("Student", back_populates="poll_responses")

    def to_dict(self):
        return {
            "id": self.id,
            "poll_id": self.poll_id,
            "student_id": self.student_id,
            "selected_option": self.selected_option,
            "submitted_at": self.submitted_at.isoformat() if self.submitted_at else None,
        }


class Notification(db.Model):
    __tablename__ = "notifications"

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    title = db.Column(db.String(160), nullable=False)
    message = db.Column(db.String(400), nullable=False)
    category = db.Column(db.String(40), default="info", nullable=False)  # info | success | warning | alert
    is_read = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    user = db.relationship("User", back_populates="notifications")

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "title": self.title,
            "message": self.message,
            "category": self.category,
            "is_read": self.is_read,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Recommendation(db.Model):
    __tablename__ = "recommendations"

    id = db.Column(db.Integer, primary_key=True)
    classroom_id = db.Column(db.Integer, db.ForeignKey("classrooms.id", ondelete="SET NULL"), nullable=True)
    session_id = db.Column(db.Integer, db.ForeignKey("class_sessions.id", ondelete="SET NULL"), nullable=True)
    category = db.Column(db.String(60), nullable=False)   # attendance | quiz | participation | activity | audio | revision
    priority = db.Column(db.String(20), nullable=False, default="medium")  # high | medium | low
    title = db.Column(db.String(180), nullable=False)
    rationale = db.Column(db.String(500), nullable=False)  # Explainable evidence from recorded data
    suggested_action = db.Column(db.String(400), nullable=False)
    evidence = db.Column(db.JSON, nullable=True)
    is_resolved = db.Column(db.Boolean, default=False, nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow, nullable=False)

    classroom = db.relationship("Classroom")
    session = db.relationship("ClassSession")

    def to_dict(self):
        return {
            "id": self.id,
            "classroom_id": self.classroom_id,
            "classroom_name": self.classroom.name if self.classroom else "All Classrooms",
            "session_id": self.session_id,
            "category": self.category,
            "priority": self.priority,
            "title": self.title,
            "rationale": self.rationale,
            "suggested_action": self.suggested_action,
            "evidence": self.evidence or {},
            "is_resolved": self.is_resolved,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
