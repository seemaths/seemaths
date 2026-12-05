-- Give active links at most 48 hours from rollout. Keep any earlier deadline.
WITH rollout AS (
  SELECT floor(extract(epoch FROM statement_timestamp()))::bigint + 172800 AS deadline
)
UPDATE assignments_portal.assignments
SET expires_at = rollout.deadline
FROM rollout
WHERE expires_at > rollout.deadline;
