import json
from urllib.error import HTTPError

import pytest
from test_web import PASSWORD, _admin, _call, _client
from test_web import api as api_fixture

from aegis.demo import process

api = api_fixture


def test_password_change_revokes_existing_sessions_and_rotates_current(api):
    admin, csrf = _admin(api)
    second = _client(api)
    with _call(api, '/api/auth/login', opener=second,
               payload={'username': 'admin', 'password': PASSWORD}) as response:
        json.load(response)
    with _call(api, '/api/auth/password', opener=admin, csrf=csrf,
               payload={'current_password': PASSWORD, 'new_password': 'new correct horse battery'}) as response:
        updated = json.load(response)
    assert updated['csrf_token'] != csrf
    with pytest.raises(HTTPError) as error:
        _call(api, '/api/history', opener=second)
    assert error.value.code == 401
    with _call(api, '/api/security', opener=admin) as response:
        state = json.load(response)
    assert len(state['sessions']) == 1
    assert state['sessions'][0]['current']
    with pytest.raises(HTTPError) as error:
        _call(api, '/api/auth/login', payload={'username': 'admin', 'password': PASSWORD})
    assert error.value.code == 401


def test_wrong_password_and_csrf_cannot_change_credentials(api):
    admin, csrf = _admin(api)
    payload = {'current_password': 'incorrect', 'new_password': 'new correct horse battery'}
    for token in (csrf, 'wrong-csrf'):
        with pytest.raises(HTTPError) as error:
            _call(api, '/api/auth/password', opener=admin, csrf=token, payload=payload)
        assert error.value.code == 403
    with _call(api, '/api/history', opener=admin) as response:
        assert response.status == 200


def test_revoke_other_sessions_preserves_current_session(api):
    admin, csrf = _admin(api)
    second = _client(api)
    with _call(api, '/api/auth/login', opener=second,
               payload={'username': 'admin', 'password': PASSWORD}):
        pass
    with _call(api, '/api/auth/revoke-others', opener=admin, csrf=csrf, payload={}) as response:
        assert json.load(response)['revoked'] == 1
    with _call(api, '/api/security', opener=admin) as response:
        assert json.load(response)['sessions'][0]['current']
        assert "frame-ancestors 'none'" in response.headers['Content-Security-Policy']
        assert response.headers['Referrer-Policy'] == 'no-referrer'
    with pytest.raises(HTTPError) as error:
        _call(api, '/api/history', opener=second)
    assert error.value.code == 401


def test_public_authentication_is_rate_limited(api):
    for _ in range(20):
        with pytest.raises(HTTPError):
            _call(api, '/api/auth/login', payload={})
    with pytest.raises(HTTPError) as error:
        _call(api, '/api/auth/login', payload={})
    assert error.value.code == 429


def event(index, action='login_failed', host='lab'):
    return {'event_id': str(index), 'timestamp': f'2026-11-14T12:0{index}:00Z',
            'source': 'test', 'category': 'authentication', 'host': host,
            'schema_version': 1, 'payload': {'action': action}}


def test_duplicates_do_not_inflate_alerts():
    report = process([event(0)] * 3, 'test')
    assert len(report['events']) == 1
    assert len(report['rejected']) == 2
    assert not report['alerts']


def test_success_after_failures_is_correlated_by_host_and_time():
    failures = [event(i) for i in range(3)]
    report = process(failures + [event(3, 'login_success')], 'test')
    assert {alert['rule_id'] for alert in report['alerts']} == {'AEGIS-AUTH-001', 'AEGIS-AUTH-002'}
    for success in (event(3, 'login_success', 'other'), event(9, 'login_success')):
        report = process(failures + [success], 'test')
        assert {alert['rule_id'] for alert in report['alerts']} == {'AEGIS-AUTH-001'}
