from datetime import datetime, timedelta, timezone
import string

import jwt
from pwdlib import PasswordHash

from app.core.config import get_settings

password_hash = PasswordHash.recommended()


def validate_password_strength(password: str) -> str:
    requirements = (
        (len(password) >= 10, "at least 10 characters"),
        (any(character.isupper() for character in password), "an uppercase letter"),
        (any(character.islower() for character in password), "a lowercase letter"),
        (any(character.isdigit() for character in password), "a number"),
        (any(character in string.punctuation for character in password), "a symbol"),
    )
    missing = [label for passed, label in requirements if not passed]
    if missing:
        raise ValueError("Password must contain " + ", ".join(missing) + ".")
    return password


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, encoded: str) -> bool:
    return password_hash.verify(password, encoded)


def create_access_token(subject: str, role: str, business_id: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "role": role,
        "business_id": business_id,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])

