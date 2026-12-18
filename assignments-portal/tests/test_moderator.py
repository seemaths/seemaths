import secrets
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

import moderator as mod
from app import create_app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv('MODERATOR_SESSION_SECRET', secrets.token_urlsafe(48))
    monkeypatch.setenv('PORTAL_ORIGIN', mod.SITE)
    return TestClient(create_app(str(tmp_path / 'test.sqlite3')), base_url=mod.SITE,
                      follow_redirects=False, headers={'origin': mod.SITE})


def signin(client, monkeypatch, **overrides):
    login = client.get(mod.PREFIX + '/login')
    query = parse_qs(urlsplit(login.headers['location']).query)
    assert query['connection'] == ['google-oauth2']
    assert query['redirect_uri'] == [mod.CALLBACK]
    assert query['code_challenge_method'] == ['S256']
    identity = dict(email=mod.EMAIL, email_verified=True, sub='google-oauth2|test',
                    nonce=query['nonce'][0])
    identity.update(overrides)
    monkeypatch.setattr(mod, 'exchange', lambda code, verifier: identity)
    return client.get(mod.CALLBACK, params={'state':query['state'][0], 'code':'test'})


@pytest.mark.parametrize('invalid', [
    {'email':'other@gmail.com'}, {'email_verified':False}, {'sub':'auth0|other'}, {'nonce':'wrong'}
])
def test_reject_other_identities(client, monkeypatch, invalid):
    assert signin(client, monkeypatch, **invalid).headers['location'].endswith('login=failed')
    assert not client.get(mod.PREFIX + '/session').json()['moderator']


def test_delete_only(client, monkeypatch):
    item = client.post('/api/assignments', json={'count':3}).json()
    manage = '/api/assignments/' + item['id'] + '/manage'
    path = mod.PREFIX + '/' + item['id']
    body = dict(reference=item['reference'], confirm='delete')
    def remove(**changes):
        return client.request('DELETE', path, json={**body, **changes})
    assert remove().status_code == 403
    assert client.get(mod.CALLBACK + '?state=bad&code=bad').headers['location'].endswith('login=failed')
    assert signin(client, monkeypatch).headers['location'] == mod.SITE + '/exercises'
    assert client.get(mod.PREFIX + '/session').json()['moderator']
    assert client.patch(manage, json={'closed':True}).status_code == 403
    assert client.delete(manage).status_code == 403
    assert remove(confirm='DELETE').status_code == 422
    assert remove(reference='wrong').status_code == 409
    assert client.request('DELETE', path, headers={'origin':'https://arcade.seemaths.org'}, json=body).status_code == 403
    assert client.post(mod.PREFIX + '/logout').status_code == 204
    assert remove().status_code == 403
    signin(client, monkeypatch)
    assert remove().status_code == 204
    assert client.get(manage).status_code == 404
