import os
from app import create_app
from app.services.seed_service import seed_demo_data

app = create_app()

# Auto-seed demo data once on startup when database is empty (can disable with SEED_DEMO_DATA=false)
if os.getenv("SEED_DEMO_DATA", "true").lower() == "true":
    with app.app_context():
        seed_demo_data()

if __name__ == "__main__":
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_ENV", "development") == "development"
    app.run(host=host, port=port, debug=debug)
