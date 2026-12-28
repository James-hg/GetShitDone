-- First-run progress, owned by the onboarding module.

CREATE TABLE onboarding_progress (
    -- Deleting an account removes its row.
    owner_id     uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    completed_at timestamptz
);
