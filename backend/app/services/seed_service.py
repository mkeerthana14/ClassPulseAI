"""
Demo data seeder (CLEARLY LABELLED as sample/demo data for initial testing).
Creates realistic accounts, classrooms, subjects, sessions, attendance, quizzes,
polls, engagement records, notifications, and explainable recommendations.
"""

from datetime import date, timedelta
from app.extensions import db
from app.models import (
    User,
    Classroom,
    Teacher,
    Student,
    Subject,
    ClassSession,
    Attendance,
    EngagementRecord,
    Quiz,
    QuizResponse,
    Poll,
    PollResponse,
    Notification,
)
from app.ai.recommendations import generate_recommendations


def seed_demo_data() -> bool:
    """Seed initial demo dataset if database is empty. Returns True if seeded."""
    if User.query.first() is not None:
        return False

    # 1. Admin & Teachers
    admin = User(name="Dr. Priya Nair", email="admin@classpulse.ai", role="admin")
    admin.set_password("admin123")
    db.session.add(admin)

    teacher_user = User(name="Prof. Arjun Mehta", email="teacher@classpulse.ai", role="teacher")
    teacher_user.set_password("teacher123")
    db.session.add(teacher_user)

    teacher_user2 = User(name="Dr. Kavya Rao", email="kavya@classpulse.ai", role="teacher")
    teacher_user2.set_password("teacher123")
    db.session.add(teacher_user2)
    db.session.flush()

    teacher1 = Teacher(user_id=teacher_user.id, employee_id="FAC-1001", department="Computer Science", title="Associate Professor")
    teacher2 = Teacher(user_id=teacher_user2.id, employee_id="FAC-1002", department="AI & Data Science", title="Assistant Professor")
    db.session.add_all([teacher1, teacher2])
    db.session.flush()

    # 2. Classrooms
    c1 = Classroom(name="CSE-A (AI Track)", code="CSE-5A", department="Computer Science", semester="Semester 5", capacity=60)
    c2 = Classroom(name="CSE-B (Systems)", code="CSE-5B", department="Computer Science", semester="Semester 5", capacity=60)
    db.session.add_all([c1, c2])
    db.session.flush()

    # 3. Subjects
    s1 = Subject(name="Machine Learning", code="CS501", classroom_id=c1.id, teacher_id=teacher1.id, credits=4)
    s2 = Subject(name="Database Systems", code="CS502", classroom_id=c1.id, teacher_id=teacher2.id, credits=4)
    s3 = Subject(name="Computer Networks", code="CS503", classroom_id=c2.id, teacher_id=teacher1.id, credits=3)
    db.session.add_all([s1, s2, s3])
    db.session.flush()

    # 4. Demo Students (12 students across 2 classrooms)
    demo_students = [
        ("Aarav Sharma", "student@classpulse.ai", "CS2501", c1.id),
        ("Ananya Verma", "ananya.verma@classpulse.ai", "CS2502", c1.id),
        ("Rohan Patel", "rohan.patel@classpulse.ai", "CS2503", c1.id),
        ("Diya Kulkarni", "diya.kulkarni@classpulse.ai", "CS2504", c1.id),
        ("Vikram Reddy", "vikram.reddy@classpulse.ai", "CS2505", c1.id),
        ("Sneha Iyer", "sneha.iyer@classpulse.ai", "CS2506", c1.id),
        ("Karthik Nair", "karthik.nair@classpulse.ai", "CS2507", c1.id),
        ("Meera Joshi", "meera.joshi@classpulse.ai", "CS2508", c1.id),
        ("Siddharth Das", "siddharth.das@classpulse.ai", "CS2509", c2.id),
        ("Pooja Menon", "pooja.menon@classpulse.ai", "CS2510", c2.id),
        ("Aditya Gupta", "aditya.gupta@classpulse.ai", "CS2511", c2.id),
        ("Nisha Kapoor", "nisha.kapoor@classpulse.ai", "CS2512", c2.id),
    ]
    students_c1 = []
    students_c2 = []
    for name, email, roll, cid in demo_students:
        u = User(name=name, email=email, role="student")
        u.set_password("student123")
        db.session.add(u)
        db.session.flush()
        st = Student(user_id=u.id, roll_number=roll, classroom_id=cid, department="Computer Science", year=3)
        db.session.add(st)
        db.session.flush()
        if cid == c1.id:
            students_c1.append(st)
        else:
            students_c2.append(st)

    # 5. Historical Class Sessions (past 10 days)
    today = date.today()
    session_specs = [
        (c1, s1, teacher1, "Supervised Learning Basics", today - timedelta(days=9), "completed", "qr", True, 0.42, 0.18, -32.4),
        (c1, s2, teacher2, "Relational Normalization", today - timedelta(days=7), "completed", "qr", False, None, None, None),
        (c1, s1, teacher1, "Decision Trees & Pruning", today - timedelta(days=5), "completed", "hybrid", True, 0.48, 0.22, -29.8),
        (c1, s2, teacher2, "Indexing & B-Trees", today - timedelta(days=3), "completed", "qr", True, 0.24, 0.49, -27.2),
        (c1, s1, teacher1, "Model Evaluation Metrics", today - timedelta(days=1), "completed", "qr", True, 0.51, 0.15, -30.5),
        (c2, s3, teacher1, "TCP Congestion Control", today - timedelta(days=2), "completed", "qr", False, None, None, None),
        (c1, s1, teacher1, "Cross-Validation & Regularization", today, "active", "qr", False, None, None, None),
    ]

    sessions = []
    for cls, subj, tch, topic, sdate, status, mode, audio_on, sp_r, ns_r, avg_db in session_specs:
        cs = ClassSession(
            classroom_id=cls.id,
            subject_id=subj.id,
            teacher_id=tch.id,
            topic=topic,
            session_date=sdate,
            start_time="09:30",
            end_time="10:30",
            status=status,
            mode=mode,
            qr_token=f"DEMO-{subj.code}-{sdate.strftime('%m%d')}",
            vision_enabled=(mode == "hybrid"),
            vision_presence_count=7 if mode == "hybrid" else None,
            audio_enabled=audio_on,
            audio_speech_ratio=sp_r,
            audio_noise_ratio=ns_r,
            audio_avg_level_db=avg_db,
        )
        db.session.add(cs)
        db.session.flush()
        sessions.append(cs)

    # 6. Attendance patterns (give Rohan & Karthik intentionally lower attendance so AI flags them)
    for s_idx, cs in enumerate(sessions):
        roster = students_c1 if cs.classroom_id == c1.id else students_c2
        if cs.status == "active":
            # Partial live check-ins for today's active session
            for st in roster[:5]:
                db.session.add(Attendance(
                    session_id=cs.id, student_id=st.id, status="present", method="qr", verified_by_id=teacher_user.id
                ))
            continue
        for idx, st in enumerate(roster):
            status = "present"
            if st.roll_number == "CS2503" and s_idx in (0, 2, 3):
                status = "absent"
            elif st.roll_number == "CS2507" and s_idx in (1, 2, 4):
                status = "absent"
            elif idx == 4 and s_idx == 2:
                status = "absent"
            elif idx == 5 and s_idx == 3:
                status = "late"
            db.session.add(Attendance(
                session_id=cs.id,
                student_id=st.id,
                status=status,
                method="qr" if s_idx % 2 == 0 else "manual",
                verified_by_id=teacher_user.id,
            ))

    # 7. Quizzes & Responses
    q1 = Quiz(
        session_id=sessions[0].id,
        created_by_id=teacher_user.id,
        title="Supervised Learning Quick Check",
        description="3-question concept check on regression vs classification.",
        questions=[
            {
                "question": "Which task predicts a continuous numeric value?",
                "options": ["Classification", "Regression", "Clustering", "Association"],
                "correct_index": 1,
            },
            {
                "question": "What helps prevent overfitting in linear models?",
                "options": ["Increasing noise", "L2 Regularization", "Dropping test set", "Removing labels"],
                "correct_index": 1,
            },
            {
                "question": "Which split evaluates generalization to unseen data?",
                "options": ["Training set", "Validation/Test set", "Feature matrix", "Bias vector"],
                "correct_index": 1,
            },
        ],
    )
    q2 = Quiz(
        session_id=sessions[2].id,
        created_by_id=teacher_user.id,
        title="Decision Trees Mini Quiz",
        description="Check understanding of entropy and pruning.",
        questions=[
            {
                "question": "Which metric measures node impurity in decision trees?",
                "options": ["Gini Impurity", "Cosine Distance", "Batch Size", "Learning Rate"],
                "correct_index": 0,
            },
            {
                "question": "Why do we prune deep decision trees?",
                "options": ["To increase variance", "To reduce overfitting", "To slow inference", "To add features"],
                "correct_index": 1,
            },
        ],
    )
    q3 = Quiz(
        session_id=sessions[6].id,
        created_by_id=teacher_user.id,
        title="Cross-Validation Live Quiz",
        description="Active voluntary quiz for today's lecture.",
        questions=[
            {
                "question": "In 5-fold cross-validation, each fold serves as validation how many times?",
                "options": ["Zero", "Once", "Twice", "Five times"],
                "correct_index": 1,
            },
            {
                "question": "Which metric balances precision and recall?",
                "options": ["F1 Score", "MSE", "MAE", "Entropy"],
                "correct_index": 0,
            },
        ],
    )
    db.session.add_all([q1, q2, q3])
    db.session.flush()

    for idx, st in enumerate(students_c1[:6]):
        ans = [1, 1, 1] if idx % 3 != 2 else [1, 0, 1]
        corr = sum(1 for i, a in enumerate(ans) if a == q1.questions[i]["correct_index"])
        sc = round((corr / 3) * 100, 1)
        db.session.add(QuizResponse(quiz_id=q1.id, student_id=st.id, answers=ans, score=sc, correct_count=corr, total_questions=3))
        db.session.add(EngagementRecord(session_id=sessions[0].id, student_id=st.id, activity_type="quiz", title=q1.title, score=sc, summary=f"Scored {corr}/3"))

    for idx, st in enumerate(students_c1[:4]):
        ans = [0, 1] if idx < 2 else [0, 0]
        corr = sum(1 for i, a in enumerate(ans) if a == q2.questions[i]["correct_index"])
        sc = round((corr / 2) * 100, 1)
        db.session.add(QuizResponse(quiz_id=q2.id, student_id=st.id, answers=ans, score=sc, correct_count=corr, total_questions=2))
        db.session.add(EngagementRecord(session_id=sessions[2].id, student_id=st.id, activity_type="quiz", title=q2.title, score=sc, summary=f"Scored {corr}/2"))

    # 8. Polls & Responses
    p1 = Poll(
        session_id=sessions[0].id,
        created_by_id=teacher_user.id,
        question="How confident do you feel distinguishing bias vs variance?",
        options=["Very confident", "Somewhat confident", "Need more examples"],
    )
    p2 = Poll(
        session_id=sessions[4].id,
        created_by_id=teacher_user.id,
        question="Would you like a live notebook walkthrough of ROC curves?",
        options=["Yes, please", "Maybe later", "Already clear"],
    )
    p3 = Poll(
        session_id=sessions[6].id,
        created_by_id=teacher_user.id,
        question="Today's active check-in: Which topic should we recap first?",
        options=["K-Fold CV", "Ridge vs Lasso", "Confusion Matrix"],
    )
    db.session.add_all([p1, p2, p3])
    db.session.flush()

    for idx, st in enumerate(students_c1[:7]):
        opt = p1.options[idx % 3]
        db.session.add(PollResponse(poll_id=p1.id, student_id=st.id, selected_option=opt))
        db.session.add(EngagementRecord(session_id=sessions[0].id, student_id=st.id, activity_type="poll", title=p1.question[:80], score=100.0, summary="Voluntary poll vote"))

    for idx, st in enumerate(students_c1[:5]):
        opt = p2.options[idx % 2]
        db.session.add(PollResponse(poll_id=p2.id, student_id=st.id, selected_option=opt))
        db.session.add(EngagementRecord(session_id=sessions[4].id, student_id=st.id, activity_type="poll", title=p2.question[:80], score=100.0, summary="Voluntary poll vote"))

    # 9. Voluntary Classroom Activity Records
    for st in students_c1[:6]:
        db.session.add(EngagementRecord(
            session_id=sessions[0].id, student_id=st.id, activity_type="activity",
            title="Pair Discussion: Real-World ML Use Cases", score=100.0,
            summary="Shared 1 classification and 1 regression example.",
        ))
    for st in students_c1[:4]:
        db.session.add(EngagementRecord(
            session_id=sessions[4].id, student_id=st.id, activity_type="activity",
            title="Confusion Matrix Worksheet", score=90.0,
            summary="Completed voluntary precision/recall calculation.",
        ))

    # 10. System Notifications
    db.session.add_all([
        Notification(
            user_id=None,
            title="Demo Data Loaded",
            message="Sample classrooms, students, sessions, and participation metrics are loaded for testing.",
            category="info",
        ),
        Notification(
            user_id=teacher_user.id,
            title="Privacy Safeguards Active",
            message="QR attendance is active by default. No raw video or audio is stored.",
            category="success",
        ),
        Notification(
            user_id=teacher_user.id,
            title="Elevated Ambient Noise Noted",
            message="Session 'Indexing & B-Trees' recorded 49% background noise (environmental note only).",
            category="warning",
        ),
    ])

    db.session.commit()

    # Generate initial explainable AI recommendations from the real seeded records
    generate_recommendations(persist=True)
    return True
