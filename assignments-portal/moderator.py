"""Google-only moderator session. Creator credentials remain separate."""
import base64
import hashlib
import json
import os
import secrets
import time
from urllib.parse import urlencode
from urllib.request import Request as TokenRequest, urlopen

from typing import Literal
from uuid import UUID

import jwt
from pydantic import BaseModel
from fastapi import HTTPException, Request, Response
from fastapi.responses import RedirectResponse

ISSUER = 'https://sitnstudy.au.auth0.com/'
CLIENT = 'hZsiYMi7hBhIdjsYTjivj8i8tQB31j38'
EMAIL = 'adm.sitnstudy@gmail.com'
SITE = 'https://seemaths.org'
PREFIX = '/api/assignments/moderator'
CALLBACK = SITE + PREFIX + '/callback'
SESSION = '__Host-sm-moderator'
FLOW = '__Host-sm-login'
TTL = 3600
keys = jwt.PyJWKClient(ISSUER + '.well-known/jwks.json', timeout=6)


def exchange(code, verifier):
    payload = urlencode(dict(grant_type='authorization_code', client_id=CLIENT, code=code,
                             redirect_uri=CALLBACK, code_verifier=verifier)).encode()
    with urlopen(TokenRequest(ISSUER + 'oauth/token', data=payload), timeout=8) as response:
        token = json.load(response)['id_token']
    key = keys.get_signing_key_from_jwt(token)
    return jwt.decode(token, key.key, algorithms=['RS256'], audience=CLIENT, issuer=ISSUER,
                      options={'require': ['exp', 'iat', 'sub', 'nonce']})


class Confirmation(BaseModel):
    confirm: Literal['delete']
    reference: str


def register(app, db, assignment):
    secret = os.getenv('MODERATOR_SESSION_SECRET', '').strip()

    def signed(kind, **fields):
        if len(secret) < 32:
            raise HTTPException(503, 'Sign-in unavailable.')
        return jwt.encode(dict(aud=kind, exp=int(time.time()) + (600 if kind == 'login' else TTL),
                               **fields), secret, algorithm='HS256')

    def read(request, name, kind):
        value = request.cookies.get(name)
        if not value or len(secret) < 32:
            return {}
        try:
            return jwt.decode(value, secret, algorithms=['HS256'], audience=kind,
                              options={'require': ['exp']})
        except jwt.PyJWTError:
            return {}

    def active(request):
        return read(request, SESSION, 'moderator').get('sub') == EMAIL

    def same_site(request):
        if request.headers.get('origin') != SITE:
            raise HTTPException(403, 'Invalid origin.')

    @app.get(PREFIX + '/login')
    def login():
        verifier, state, nonce = (secrets.token_urlsafe(40) for _ in range(3))
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
        params = dict(client_id=CLIENT, response_type='code', redirect_uri=CALLBACK,
                      scope='openid email', connection='google-oauth2', prompt='select_account',
                      state=state, nonce=nonce, code_challenge=challenge, code_challenge_method='S256')
        response = RedirectResponse(ISSUER + 'authorize?' + urlencode(params), 303)
        response.set_cookie(FLOW, signed('login', verifier=verifier, state=state, nonce=nonce),
                            max_age=600, secure=True, httponly=True, samesite='lax')
        return response

    @app.get(PREFIX + '/callback')
    def callback(request: Request, state: str = '', code: str = ''):
        flow = read(request, FLOW, 'login')
        response = RedirectResponse(SITE + '/exercises?login=failed', 303)
        response.delete_cookie(FLOW, secure=True, httponly=True)
        if not code or state != flow.get('state'):
            return response
        try:
            profile = exchange(code, flow['verifier'])
            if not (profile.get('nonce') == flow['nonce'] and profile['sub'].startswith('google-oauth2|')
                    and profile.get('email_verified') is True and profile.get('email', '').lower() == EMAIL):
                return response
        except (OSError, ValueError, KeyError, TypeError, AttributeError, jwt.PyJWTError):
            return response
        response.headers['location'] = SITE + '/exercises'
        response.set_cookie(SESSION, signed('moderator', sub=EMAIL), max_age=TTL,
                            secure=True, httponly=True, samesite='strict')
        return response

    @app.get(PREFIX + '/session')
    def session(request: Request):
        return {'moderator': active(request)}

    @app.post(PREFIX + '/logout', status_code=204)
    def logout(request: Request, response: Response):
        same_site(request)
        response.delete_cookie(SESSION, secure=True, httponly=True, samesite='strict')

    @app.delete(PREFIX + '/{assignment_id}', status_code=204)
    def delete(request: Request, assignment_id: UUID, body: Confirmation):
        same_site(request)
        if not active(request):
            raise HTTPException(403, 'Sign in as moderator.')
        with db.connect() as tx:
            row = assignment(tx, assignment_id, lock=True)
            if row['reference'] != body.reference:
                raise HTTPException(409, 'Refresh the exercise.')
            tx.execute('DELETE FROM assignments WHERE id=?', (str(assignment_id),))
