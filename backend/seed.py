"""Standalone CLI script to initialize schema and load clearly labelled demo data."""
from app import create_app
from app.services.seed_service import seed_demo_data

app = create_app()
with app.app_context():
    seeded = seed_demo_data()
    if seeded:
        print("ClassPulse AI demo data seeded successfully.")
    else:
        print("Database already contains records; skipping demo seed.")
