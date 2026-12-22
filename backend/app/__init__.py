from flask import Flask, jsonify
from flask_cors import CORS
from config import Config
from app.extensions import db


def create_app(config_class=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    CORS(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )
    db.init_app(app)

    # Register blueprints
    from app.routes.auth import auth_bp
    from app.routes.students import students_bp
    from app.routes.attendance import attendance_bp
    from app.routes.engagement import engagement_bp
    from app.routes.ai import ai_bp
    from app.routes.dashboard import dashboard_bp
    from app.routes.reports import reports_bp
    from app.routes.privacy import privacy_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(students_bp)
    app.register_blueprint(attendance_bp)
    app.register_blueprint(engagement_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(privacy_bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "ok",
            "service": "ClassPulse AI API",
            "privacy_mode": "strict-no-raw-media",
        }), 200

    # Global error handlers
    @app.errorhandler(400)
    def bad_request(err):
        return jsonify({"error": "Bad request."}), 400

    @app.errorhandler(404)
    def not_found(err):
        return jsonify({"error": "Resource not found."}), 404

    @app.errorhandler(405)
    def method_not_allowed(err):
        return jsonify({"error": "Method not allowed."}), 405

    @app.errorhandler(500)
    def server_error(err):
        db.session.rollback()
        return jsonify({"error": "An internal server error occurred."}), 500

    with app.app_context():
        from app import models as _models  # noqa: F401
        db.create_all()

    return app
