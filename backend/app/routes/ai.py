from flask import Blueprint, request, jsonify, g
from app.extensions import db
from app.models import ClassSession, Recommendation
from app.utils.auth import auth_required, role_required
from app.utils.validators import safe_int
from app.ai.multimodal_agent import analyze_session, analyze_multimodal_overview
from app.ai.recommendations import generate_recommendations
from app.ai.chat_agent import handle_chat_message, VALID_MODES, get_suggested_prompts

ai_bp = Blueprint("ai", __name__, url_prefix="/api/ai")


@ai_bp.route("/modes", methods=["GET"])
@auth_required
def list_modes():
    return jsonify({
        "modes": list(VALID_MODES.values()),
        "default_mode": "assistant",
        "suggested_prompts": get_suggested_prompts(g.current_user.role, "assistant"),
    }), 200


@ai_bp.route("/chat", methods=["POST"])
@auth_required
def chat():
    data = request.get_json(silent=True) or {}
    message = (data.get("message") or "").strip()
    mode = (data.get("mode") or "assistant").strip().lower()
    if not message:
        return jsonify({"error": "Please enter a message."}), 400
    if len(message) > 1000:
        return jsonify({"error": "Message must be 1000 characters or fewer."}), 400

    response = handle_chat_message(g.current_user, message, mode)
    return jsonify(response), 200


@ai_bp.route("/analyze", methods=["POST"])
@role_required("admin", "teacher")
def analyze():
    data = request.get_json(silent=True) or {}
    session_id = safe_int(data.get("session_id"))
    classroom_id = safe_int(data.get("classroom_id"))

    if session_id:
        session = ClassSession.query.get(session_id)
        if not session:
            return jsonify({"error": "Session not found."}), 404
        result = analyze_session(session)
        return jsonify({"scope": "session", "analysis": result}), 200

    overview = analyze_multimodal_overview(classroom_id=classroom_id)
    recommendations = generate_recommendations(classroom_id=classroom_id, persist=True)
    return jsonify({
        "scope": "overview",
        "analysis": overview,
        "recommendations": recommendations,
    }), 200


@ai_bp.route("/recommendations", methods=["GET"])
@auth_required
def list_recommendations():
    classroom_id = safe_int(request.args.get("classroom_id"))
    include_resolved = request.args.get("include_resolved", "false").lower() == "true"

    q = Recommendation.query
    if classroom_id:
        q = q.filter_by(classroom_id=classroom_id)
    if not include_resolved:
        q = q.filter_by(is_resolved=False)

    items = q.order_by(Recommendation.created_at.desc()).all()
    if not items and not include_resolved:
        generated = generate_recommendations(classroom_id=classroom_id, persist=True)
        return jsonify({"recommendations": generated}), 200

    return jsonify({"recommendations": [r.to_dict() for r in items]}), 200


@ai_bp.route("/recommendations/<int:rec_id>/resolve", methods=["POST"])
@role_required("admin", "teacher")
def resolve_recommendation(rec_id: int):
    rec = Recommendation.query.get(rec_id)
    if not rec:
        return jsonify({"error": "Recommendation not found."}), 404
    rec.is_resolved = True
    db.session.commit()
    return jsonify({"message": "Recommendation marked as resolved.", "recommendation": rec.to_dict()}), 200
