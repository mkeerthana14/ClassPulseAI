import os
from datetime import timedelta
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.dirname(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))

# Load .env from project root or backend folder if present
load_dotenv(os.path.join(PROJECT_ROOT, ".env"))
load_dotenv(os.path.join(BASE_DIR, ".env"))


def _normalize_database_url(url: str) -> str:
    """Support Heroku/Render-style postgres:// URLs and relative SQLite paths."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+psycopg2://", 1)
    if url.startswith("sqlite:///") and not url.startswith("sqlite:////"):
        db_name = url.replace("sqlite:///", "", 1)
        if not os.path.isabs(db_name):
            db_path = os.path.join(BASE_DIR, "instance", db_name)
            os.makedirs(os.path.dirname(db_path), exist_ok=True)
            return f"sqlite:///{db_path}"
    return url


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-change-in-production")
    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "dev-jwt-secret-change-in-production")
    JWT_EXPIRES_HOURS = int(os.getenv("JWT_EXPIRES_HOURS", "24"))
    JWT_EXPIRES_DELTA = timedelta(hours=JWT_EXPIRES_HOURS)

    SQLALCHEMY_DATABASE_URI = _normalize_database_url(
        os.getenv("DATABASE_URL", "sqlite:///classpulse.db")
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {"pool_pre_ping": True}

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
        ).split(",")
        if origin.strip()
    ]

    # Privacy controls
    DATA_RETENTION_DAYS = int(os.getenv("DATA_RETENTION_DAYS", "90"))
    ALLOW_VISION_MODULE = os.getenv("ALLOW_VISION_MODULE", "true").lower() == "true"
    ALLOW_AUDIO_MODULE = os.getenv("ALLOW_AUDIO_MODULE", "true").lower() == "true"
    STORE_RAW_MEDIA = False  # Enforced privacy invariant: never persist raw frames/audio


class TestingConfig(Config):
    TESTING = True
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    JWT_SECRET_KEY = "test-jwt-secret-key-for-automated-testing-only"
    SECRET_KEY = "test-secret-key-for-automated-testing-only"
