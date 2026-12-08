"""PostgreSQL transactional purge for permanent patient account deletion."""

from uuid import UUID

from sqlalchemy import TextClause, bindparam, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.shared.types import OpaqueId


async def _collect_uuids(
    session: AsyncSession, statement: TextClause, params: dict[str, object]
) -> list[UUID]:
    rows = await session.execute(statement, params)
    return list(rows.scalars().all())


async def _collect_keys(
    session: AsyncSession, statement: TextClause, params: dict[str, object]
) -> list[str]:
    rows = await session.execute(statement, params)
    values: list[object] = list(rows.scalars().all())
    return [value for value in values if isinstance(value, str) and value]


def _expanding(sql: str) -> TextClause:
    return text(sql).bindparams(bindparam("ids", expanding=True))


class PostgresAccountDataPurger:
    """Delete all PostgreSQL records owned by a patient account in FK-safe order."""

    async def purge_account_data(
        self,
        session: AsyncSession,
        *,
        account_id: OpaqueId,
        actor_id: OpaqueId,
        patient_id: OpaqueId,
    ) -> tuple[str, ...]:
        pid = patient_id.value
        aid = actor_id.value
        acc_id = account_id.value

        session_ids = await _collect_uuids(
            session,
            text("SELECT id FROM sessions WHERE patient_id = :pid OR actor_id = :aid"),
            {"pid": pid, "aid": aid},
        )

        encounter_id_set = set(
            await _collect_uuids(
                session,
                text("SELECT id FROM encounters WHERE patient_id = :pid OR created_by = :aid"),
                {"pid": pid, "aid": aid},
            )
        )
        if session_ids:
            encounter_id_set.update(
                await _collect_uuids(
                    session,
                    _expanding("SELECT id FROM encounters WHERE session_id IN :ids"),
                    {"ids": session_ids},
                )
            )
        encounter_ids = list(encounter_id_set)

        intake_ids: list[UUID] = []
        if encounter_ids:
            intake_ids = await _collect_uuids(
                session,
                _expanding("SELECT id FROM clinical_intakes WHERE encounter_id IN :ids"),
                {"ids": encounter_ids},
            )

        fact_id_set = set(
            await _collect_uuids(
                session,
                text("SELECT id FROM clinical_facts WHERE patient_id = :pid"),
                {"pid": pid},
            )
        )
        if encounter_ids:
            fact_id_set.update(
                await _collect_uuids(
                    session,
                    _expanding("SELECT id FROM clinical_facts WHERE encounter_id IN :ids"),
                    {"ids": encounter_ids},
                )
            )
        fact_ids = list(fact_id_set)

        document_keys = await _collect_keys(
            session,
            text("SELECT object_key FROM patient_documents WHERE patient_id = :pid"),
            {"pid": pid},
        )
        meal_photo_keys = await _collect_keys(
            session,
            text("SELECT object_key FROM fitness_meal_photos WHERE patient_id = :pid"),
            {"pid": pid},
        )
        object_keys = tuple(dict.fromkeys([*document_keys, *meal_photo_keys]))

        # 1. Fitness & symptom-checker child records
        await session.execute(
            text("DELETE FROM fitness_meal_photos WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text("DELETE FROM fitness_grocery_items WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text(
                "DELETE FROM fitness_meals "
                "WHERE meal_plan_id IN (SELECT id FROM fitness_meal_plans WHERE patient_id = :pid)"
            ),
            {"pid": pid},
        )
        await session.execute(
            text("DELETE FROM fitness_meal_plans WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text("DELETE FROM fitness_entries WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text("DELETE FROM fitness_profiles WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text("DELETE FROM doctor_assessment_logs WHERE patient_id = :pid"), {"pid": pid}
        )

        # 2. Documents metadata
        await session.execute(
            text("DELETE FROM patient_documents WHERE patient_id = :pid"), {"pid": pid}
        )

        # 3. Clinical intake answers, intakes, and questionnaires
        if intake_ids:
            await session.execute(
                _expanding("DELETE FROM intake_answers WHERE intake_id IN :ids"),
                {"ids": intake_ids},
            )
        if encounter_ids:
            await session.execute(
                _expanding("DELETE FROM clinical_intakes WHERE encounter_id IN :ids"),
                {"ids": encounter_ids},
            )
            await session.execute(
                _expanding("DELETE FROM questionnaire_instances WHERE encounter_id IN :ids"),
                {"ids": encounter_ids},
            )

        # 4. Clinical fact projections, provenance, and self-referential facts
        await session.execute(
            text("DELETE FROM clinical_fact_provenance WHERE created_by = :aid"), {"aid": aid}
        )
        if fact_ids:
            await session.execute(
                _expanding("DELETE FROM clinical_fact_provenance WHERE fact_id IN :ids"),
                {"ids": fact_ids},
            )
        await session.execute(text("DELETE FROM allergies WHERE patient_id = :pid"), {"pid": pid})
        await session.execute(text("DELETE FROM medications WHERE patient_id = :pid"), {"pid": pid})
        await session.execute(
            text("DELETE FROM observations WHERE patient_id = :pid"), {"pid": pid}
        )
        if encounter_ids:
            await session.execute(
                _expanding("DELETE FROM observations WHERE encounter_id IN :ids"),
                {"ids": encounter_ids},
            )
        if fact_ids:
            await session.execute(
                _expanding("DELETE FROM allergies WHERE source_fact_id IN :ids"),
                {"ids": fact_ids},
            )
            await session.execute(
                _expanding("DELETE FROM medications WHERE source_fact_id IN :ids"),
                {"ids": fact_ids},
            )
            await session.execute(
                _expanding("DELETE FROM observations WHERE source_fact_id IN :ids"),
                {"ids": fact_ids},
            )
            await session.execute(
                text(
                    "UPDATE clinical_facts SET superseded_by_fact_id = NULL "
                    "WHERE id IN :ids OR superseded_by_fact_id IN :ref_ids"
                ).bindparams(
                    bindparam("ids", expanding=True),
                    bindparam("ref_ids", expanding=True),
                ),
                {"ids": fact_ids, "ref_ids": fact_ids},
            )
            await session.execute(
                _expanding("DELETE FROM clinical_facts WHERE id IN :ids"),
                {"ids": fact_ids},
            )

        # 5. Consent, encounters, demographics, identifiers, account, sessions, actor, patient
        await session.execute(
            text(
                "DELETE FROM consent_records WHERE actor_id = :aid "
                "OR (subject_type = 'PATIENT' AND subject_id = :pid) "
                "OR (subject_type = 'ACTOR' AND subject_id = :aid)"
            ),
            {"aid": aid, "pid": pid},
        )
        if session_ids:
            await session.execute(
                _expanding(
                    "DELETE FROM consent_records "
                    "WHERE subject_type = 'SESSION' AND subject_id IN :ids"
                ),
                {"ids": session_ids},
            )
        if encounter_ids:
            await session.execute(
                _expanding("DELETE FROM encounters WHERE id IN :ids"),
                {"ids": encounter_ids},
            )

        await session.execute(
            text("DELETE FROM patient_demographics WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text("DELETE FROM patient_identifiers WHERE patient_id = :pid"), {"pid": pid}
        )
        await session.execute(
            text(
                "DELETE FROM patient_accounts "
                "WHERE id = :acc_id OR patient_id = :pid OR actor_id = :aid"
            ),
            {"acc_id": acc_id, "pid": pid, "aid": aid},
        )
        await session.execute(
            text("DELETE FROM sessions WHERE patient_id = :pid OR actor_id = :aid"),
            {"pid": pid, "aid": aid},
        )
        await session.execute(text("DELETE FROM actor_roles WHERE actor_id = :aid"), {"aid": aid})
        await session.execute(text("DELETE FROM actors WHERE id = :aid"), {"aid": aid})
        await session.execute(text("DELETE FROM patients WHERE id = :pid"), {"pid": pid})

        # 6. Outbox events referencing this account's aggregates or actor
        aggregate_ids: list[UUID] = list({pid, aid, *session_ids, *encounter_ids, *fact_ids})
        await session.execute(
            _expanding(
                "DELETE FROM outbox_events "
                "WHERE actor_ref IN (:actor_ref, :patient_ref) OR aggregate_id IN :ids"
            ),
            {
                "actor_ref": str(aid),
                "patient_ref": str(pid),
                "ids": aggregate_ids,
            },
        )

        return object_keys
