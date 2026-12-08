"""Real FastAPI/PostgreSQL patient account contract verification."""

import os
from collections.abc import AsyncIterator
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.config import DatabaseSettings, Environment, PatientDocumentSettings, Settings
from app.main import create_app
from app.shared.persistence import DatabaseRuntime

pytestmark = pytest.mark.postgres
TRUNCATE = text(
    "TRUNCATE TABLE patient_documents, patient_accounts, intake_answers, "
    "questionnaire_instances, clinical_intakes, observations, allergies, medications, "
    "clinical_fact_provenance, clinical_facts, encounters, patient_identifiers, "
    "patient_demographics, patients, consent_records, sessions, actor_roles, actors, "
    "outbox_events CASCADE"
)


@pytest.fixture
async def database_runtime() -> AsyncIterator[DatabaseRuntime]:
    url = os.getenv("SWASTHYASETU_TEST_DATABASE_URL")
    if url is None:
        pytest.skip("SWASTHYASETU_TEST_DATABASE_URL is not configured")
    runtime = DatabaseRuntime(DatabaseSettings(enabled=True, url=url))
    async with runtime.engine.begin() as connection:
        await connection.execute(TRUNCATE)
    try:
        yield runtime
    finally:
        async with runtime.engine.begin() as connection:
            await connection.execute(TRUNCATE)
        await runtime.dispose()


async def test_account_http_lifecycle_and_cross_account_isolation(
    database_runtime: DatabaseRuntime,
) -> None:
    application = create_app(
        Settings(environment=Environment.TEST, _env_file=None), database=database_runtime
    )
    transport = ASGITransport(app=application)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        first = await client.post(
            "/api/v1/accounts/register",
            json={
                "email": "first@example.com",
                "password": "correct horse battery staple",
                "preferred_language": "en",
            },
        )
        second = await client.post(
            "/api/v1/accounts/register",
            json={
                "email": "second@example.com",
                "password": "another correct horse password",
            },
        )
        first_token = first.json()["session_token"]
        second_token = second.json()["session_token"]
        first_me = await client.get(
            "/api/v1/accounts/me", headers={"Authorization": f"Bearer {first_token}"}
        )
        second_me = await client.get(
            "/api/v1/accounts/me", headers={"Authorization": f"Bearer {second_token}"}
        )
        logout = await client.post(
            "/api/v1/accounts/logout", headers={"Authorization": f"Bearer {first_token}"}
        )
        closed = await client.get(
            "/api/v1/accounts/me", headers={"Authorization": f"Bearer {first_token}"}
        )
        login = await client.post(
            "/api/v1/accounts/login",
            json={
                "email": "FIRST@EXAMPLE.COM",
                "password": "correct horse battery staple",
            },
        )

    assert first.status_code == 201
    assert second.status_code == 201
    assert first_me.status_code == 200
    assert second_me.status_code == 200
    assert first_me.json()["email"] == "first@example.com"
    assert first_me.json()["profile_complete"] is False
    assert second_me.json()["email"] == "second@example.com"
    assert first_me.json()["patient_id"] != second_me.json()["patient_id"]
    assert logout.status_code == 204
    assert closed.status_code == 401
    assert first_token not in closed.text
    assert login.status_code == 200
    assert login.json()["session_token"] not in {first_token, second_token}
    assert all(
        response.headers["cache-control"] == "no-store"
        for response in (first, second, first_me, second_me, logout, closed, login)
    )


async def test_delete_account_purges_all_user_data_and_uploaded_files(
    database_runtime: DatabaseRuntime, tmp_path: Path
) -> None:
    docs_root = tmp_path / "docs"
    application = create_app(
        Settings(
            environment=Environment.TEST,
            patient_documents=PatientDocumentSettings(enabled=True, root=docs_root),
            _env_file=None,
        ),
        database=database_runtime,
    )
    doomed_password = "correct horse battery staple"
    transport = ASGITransport(app=application)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        doomed_reg = await client.post(
            "/api/v1/accounts/register",
            json={
                "email": "doomed@example.com",
                "password": doomed_password,
                "preferred_language": "en",
            },
        )
        survivor_reg = await client.post(
            "/api/v1/accounts/register",
            json={
                "email": "survivor@example.com",
                "password": "another correct horse password",
            },
        )
        assert doomed_reg.status_code == 201
        assert survivor_reg.status_code == 201
        doomed_bearer = {"Authorization": f"Bearer {doomed_reg.json()['session_token']}"}
        survivor_bearer = {"Authorization": f"Bearer {survivor_reg.json()['session_token']}"}

        doomed_me = await client.get("/api/v1/accounts/me", headers=doomed_bearer)
        doomed_pid = doomed_me.json()["patient_id"]

        fact_res = await client.post(
            f"/api/v1/patients/{doomed_pid}/facts",
            headers=doomed_bearer,
            json={
                "fact_type": "PROBLEM",
                "label": "Dust sensitivity",
                "status": "ACTIVE",
            },
        )
        assert fact_res.status_code == 201
        fact_id = fact_res.json()["fact_id"]

        supersede_res = await client.post(
            f"/api/v1/patients/{doomed_pid}/facts/{fact_id}/supersede",
            headers=doomed_bearer,
            json={
                "expected_current_id": fact_id,
                "replacement": {
                    "fact_type": "PROBLEM",
                    "label": "Seasonal allergic rhinitis",
                    "status": "ACTIVE",
                },
            },
        )
        assert supersede_res.status_code == 200

        upload_res = await client.post(
            f"/api/v1/patients/{doomed_pid}/documents",
            headers=doomed_bearer,
            files={"file": ("report.pdf", b"%PDF-1.7\npatient report\n", "application/pdf")},
        )
        assert upload_res.status_code == 201
        assert len(list(docs_root.rglob("*"))) >= 1

        wrong_del = await client.post(
            "/api/v1/accounts/delete",
            headers=doomed_bearer,
            json={"password": "wrong password attempt"},
        )
        assert wrong_del.status_code == 403
        still_alive = await client.get("/api/v1/accounts/me", headers=doomed_bearer)
        assert still_alive.status_code == 200

        deleted = await client.post(
            "/api/v1/accounts/delete",
            headers=doomed_bearer,
            json={"password": doomed_password},
        )
        assert deleted.status_code == 204
        assert deleted.headers["cache-control"] == "no-store"

        after_me = await client.get("/api/v1/accounts/me", headers=doomed_bearer)
        assert after_me.status_code == 401
        after_login = await client.post(
            "/api/v1/accounts/login",
            json={"email": "doomed@example.com", "password": doomed_password},
        )
        assert after_login.status_code == 401
        survivor_me = await client.get("/api/v1/accounts/me", headers=survivor_bearer)
        assert survivor_me.status_code == 200

    assert [path for path in docs_root.rglob("*") if path.is_file()] == []
    async with database_runtime.transaction() as session:
        counts = await session.execute(
            text(
                "SELECT "
                "(SELECT count(*) FROM patient_accounts), "
                "(SELECT count(*) FROM patients), "
                "(SELECT count(*) FROM clinical_facts), "
                "(SELECT count(*) FROM patient_documents)"
            )
        )
        accounts_left, patients_left, facts_left, docs_left = counts.one()
    assert accounts_left == 1
    assert patients_left == 1
    assert facts_left == 0
    assert docs_left == 0
