-- Keys that make saving an item happen once, owned by the calendar module.

CREATE TABLE item_requests (
    -- Deleting an account removes its rows.
    owner_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    key        uuid NOT NULL,
    -- SHA-256 of the details, so that they are not stored a second time.
    digest     bytea NOT NULL,
    -- No foreign key: the record outlives a deleted item. Null only until the save commits.
    item_id    uuid,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (owner_id, key)
);
