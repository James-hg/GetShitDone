-- Account settings, owned by the preferences module.

CREATE TABLE user_preferences (
    -- Deleting an account removes its row.
    owner_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- A region name such as America/Vancouver, exactly as it was sent.
    timezone text NOT NULL
);
