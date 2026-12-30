import jwt

from . import config
from .errors import ApiError

_jwks = None


def verify_token(token: str, key=None) -> dict:
    """Checks signature, expiry, audience and issuer. `key` is for tests."""
    global _jwks
    try:
        if key is None:
            if config.JWT_SECRET and jwt.get_unverified_header(token).get('alg') == 'HS256':
                key, algorithms = config.JWT_SECRET, ['HS256']
            else:
                _jwks = _jwks or jwt.PyJWKClient(f'{config.SUPABASE_URL}/auth/v1/.well-known/jwks.json')
                key, algorithms = _jwks.get_signing_key_from_jwt(token).key, ['ES256', 'RS256']
        else:
            algorithms = ['ES256', 'RS256']
        return jwt.decode(token, key, algorithms=algorithms, audience='authenticated',
                          issuer=f'{config.SUPABASE_URL}/auth/v1', options={'require': ['exp', 'sub']})
    except jwt.PyJWTError:
        raise ApiError(401, 'Your session is not valid. Log in again.')
