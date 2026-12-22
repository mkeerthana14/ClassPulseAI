from datetime import date, timedelta
from flask import Blueprint, jsonify, request, current_app, g
from app.extensions import db
from app.models import ClassSession, EngagementRecord, Attendance
from app.utils.auth import auth_required, role_required
from app.utils.validators import safe_int
from app.vision.face_detector import detector

privacy_bp = Blueprint("privacy", __name__, url_prefix="/api/privacy")


@privacy_bp.route("/settings", methods=["GET"])
@auth_required
def get_privacy_settings():
    return jsonify({
        "retention_days": current_app.config.get("DATA_RETENTION_DAYS", 90),
        "allow_vision_module": current_app.config.get("ALLOW_VISION_MODULE", True),
        "vision_engine_available": detector.available,
        "allow_audio_module": current_app.config.get("ALLOW_AUDIO_MODULE", True),
        "store_raw_media": False,
        "user_consent": {
            "camera_consent": g.current_user.camera_consent,
            "audio_consent": g.current_user.audio_consent,
        },
        "guarantees": [
            "QR-code attendance is the default non-biometric attendance method.",
            "Optional camera mode performs anonymous face presence detection in memory only.",
            "No face images, biometric embeddings, or raw audio recordings are stored.",
            "Engagement scoring uses only voluntary quiz, poll, and activity participation.",
            "Facial expressions and loudness are never used to infer student attention.",
        ],
    }), 200


@privacy_bp.route("/cleanup", methods=["POST"])
@role_required("admin")
def cleanup_old_data():
    data = request.get_json(silent=True) or {}
    days = safe_int(data.get("older_than_days"), current_app.config.get("DATA_RETENTION_DAYS", 90))
    days = max(7, min(3650, days))
    cutoff = date.today() - timedelta(days=days)

    old_sessions = ClassSession.query.filter(ClassSession.session_date < cutoff).all()
    deleted_sessions = len(old_sessions)
    for s in old_sessions:
        db.session.delete(s)
    db.session.commit()

    return jsonify({
        "message": f"Retention policy executed. Removed {deleted_sessions} session(s) older than {days} days.",
        "deleted_sessions": deleted_sessions,
        "cutoff_date": cutoff.isoformat(),
    }), 200
