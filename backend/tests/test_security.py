from app.core.security import create_access_token, decode_access_token, hash_password, verify_password


def test_password_hash_is_verified_without_storing_plaintext():
    encoded = hash_password("correct horse battery staple")

    assert encoded != "correct horse battery staple"
    assert verify_password("correct horse battery staple", encoded)
    assert not verify_password("wrong password", encoded)


def test_access_token_contains_user_scope():
    token = create_access_token("user-123", "employee", "default")
    claims = decode_access_token(token)

    assert claims["sub"] == "user-123"
    assert claims["role"] == "employee"
    assert claims["business_id"] == "default"

