from functools import wraps
from datetime import datetime, timezone
import jwt
from flask import request, jsonify, current_app, g
from app.models import User


def create_access_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "name": user.name,
        "iat": now,
        "exp": now + current_app.config["JWT_EXPIRES_DELTA"],
    }
    return jwt.encode(payload, current_app.config["JWT_SECRET_KEY"], algorithm="HS256")


def decode_access_token(token: str):
    return jwt.decode(token, current_app.config["JWT_SECRET_KEY"], algorithms=["HS256"])


def _extract_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header.split(" ", 1)[1].strip()
    token_param = request.args.get("token")
    if token_param:
        return token_param.strip()
    return None


def get_current_user() -> User | None:
    token = _extract_token()
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
        user = User.query.get(user_id)
        if user and user.is_active:
            return user
    except Exception:
        return None
    return None


def auth_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"error": "Authentication required. Please sign in."}), 401
        g.current_user = user
        return fn(*args, **kwargs)
    return wrapper


def role_required(*allowed_roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if not user:
                return jsonify({"error": "Authentication required. Please sign in."}), 401
            if user.role not in allowed_roles:
                return jsonify({"error": "You do not have permission to perform this action."}), 403
            g.current_user = user
            return fn(*args, **kwargs)
        return wrapper
    return decorator
