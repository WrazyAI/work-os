/** The desktop organization record must page the union, not page each
 * attribution source independently. Bind all inputs and scope both the
 * selected person and matching tasks to the authorized organization. */
// PostgreSQL's default btrim strips only spaces. Match JavaScript String.trim()
// for legacy provider IDs, including Unicode whitespace and line terminators.
const providerId = String.raw`NULLIF(btrim(nifty_member_id, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'), '')`;

export const adminPersonTaskPageSql = String.raw`
WITH person AS (
  SELECT id, CASE WHEN user_id = $2 THEN ${providerId} END AS provider_id
  FROM work_people WHERE organization_id = $1 AND id = $3::uuid
), candidates AS (
  SELECT t.id, t.created_at,
    (t.assignee_person_ids @> ARRAY[p.id] OR (
      p.provider_id IS NOT NULL AND (
        t.assignee_provider_ids @> ARRAY[p.provider_id]
        OR t.raw ->> 'created_by' = p.provider_id
        OR t.raw -> 'subscribers' @> jsonb_build_array(p.provider_id)
      )
    )) IS TRUE AS directly_attributed,
    (t.assigned_by_person_id = p.id) IS TRUE AS delegated
  FROM work_tasks t CROSS JOIN person p
  WHERE t.organization_id = $1 AND t.user_id = $2
    AND t.status NOT IN ('archived', 'deleted')
    AND ($4::boolean IS NULL OR t.completed = $4)
    AND ($5::uuid IS NULL OR t.project_id = $5)
    AND ($8::uuid[] IS NULL OR t.id = ANY($8))
    AND ($9::text IS NULL OR t.raw ->> 'created_by' = $9)
    AND ($10::text IS NULL OR t.raw -> 'subscribers' @> jsonb_build_array($10::text))
    AND ($11::text IS NULL OR t.assignee_provider_ids @> ARRAY[$11::text])
    AND ($12::uuid IS NULL OR t.assigned_by_person_id = $12)
), page AS (
  SELECT id, created_at, NOT directly_attributed AS delegated_only
  FROM candidates WHERE directly_attributed OR delegated
  ORDER BY created_at DESC, id ASC
  OFFSET $6 LIMIT $7
), page_evidence AS (
  SELECT e.task_id, jsonb_agg(jsonb_build_object(
    'id', e.id, 'source', e.source, 'title', e.title, 'evidence_date', e.evidence_date
  ) ORDER BY e.id) AS evidence
  FROM work_evidence e JOIN page ON page.id = e.task_id
  WHERE e.organization_id = $1 AND e.user_id = $2
  GROUP BY e.task_id
)
SELECT t.*, page.delegated_only, to_jsonb(p) AS project,
  COALESCE(page_evidence.evidence, '[]'::jsonb) AS evidence
FROM page JOIN work_tasks t ON t.id = page.id
LEFT JOIN work_projects p ON p.id = t.project_id
  AND p.organization_id = t.organization_id AND p.user_id = t.user_id
LEFT JOIN page_evidence ON page_evidence.task_id = t.id
ORDER BY page.created_at DESC, page.id ASC
`;

/** The administration record's one membership rule, for reads that count or
 * select tasks instead of returning whole rows. A person's record is their
 * attributed work plus the work they delegated, exactly as
 * `adminPersonTaskPageSql` pages it. The effective due date is the recorded
 * one, otherwise one day after the UTC creation day.
 *
 * Binds $1 organization, $2 owner, $3 person, $4 project, $5 escaped LIKE
 * pattern matched against the title and the project name. Callers append a
 * SELECT over `scoped`. */
export const adminTaskScopeSql = String.raw`
WITH person AS (
  SELECT id, CASE WHEN user_id = $2 THEN ${providerId} END AS provider_id
  FROM work_people WHERE organization_id = $1 AND id = $3::uuid
), scoped AS (
  SELECT t.id, t.completed, t.created_at,
    t.due_date AS recorded_due,
    COALESCE(t.due_date, (COALESCE(t.provider_created_at, t.created_at) AT TIME ZONE 'UTC')::date + 1) AS effective_due
  FROM work_tasks t
  WHERE t.organization_id = $1 AND t.user_id = $2
    AND t.status NOT IN ('archived', 'deleted')
    AND ($3::uuid IS NULL OR EXISTS (
      SELECT 1 FROM person p
      WHERE t.assignee_person_ids @> ARRAY[p.id]
        OR t.assigned_by_person_id = p.id
        OR (p.provider_id IS NOT NULL AND (
          t.assignee_provider_ids @> ARRAY[p.provider_id]
          OR t.raw ->> 'created_by' = p.provider_id
          OR t.raw -> 'subscribers' @> jsonb_build_array(p.provider_id)
        ))
    ))
    AND ($4::uuid IS NULL OR t.project_id = $4)
    AND ($5::text IS NULL OR t.title ILIKE $5 OR EXISTS (
      SELECT 1 FROM work_projects wp
      WHERE wp.id = t.project_id AND wp.organization_id = t.organization_id AND wp.user_id = t.user_id
        AND wp.name ILIKE $5
    ))
)
`;
