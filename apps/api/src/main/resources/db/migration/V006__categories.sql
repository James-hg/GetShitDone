-- Categories, owned by the calendar module.

CREATE TABLE categories (
    id                     uuid PRIMARY KEY,
    -- Deleting an account removes its rows.
    owner_id               uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name                   text NOT NULL,
    color                  text NOT NULL,
    counts_toward_workload boolean NOT NULL,
    created_at             timestamptz NOT NULL
);

-- One name per account, ignoring case. An index, so that two requests at once cannot both add it.
CREATE UNIQUE INDEX categories_owner_name_key ON categories (owner_id, lower(name));
