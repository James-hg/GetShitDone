-- Calendar items, owned by the calendar module.

-- Lets an item refer to owner and category together, so that it cannot take another owner's.
ALTER TABLE categories ADD CONSTRAINT categories_owner_id_key UNIQUE (owner_id, id);

CREATE TABLE calendar_items (
    id                     uuid PRIMARY KEY,
    -- Deleting an account removes its rows.
    owner_id               uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type                   text NOT NULL,
    title                  text NOT NULL
        CONSTRAINT calendar_items_title_length
        CHECK (char_length(title) <= 255 AND btrim(title) <> ''),
    -- The record is the clock reading and its zone. Instants are worked out when reading.
    start_local            timestamp NOT NULL,
    timezone               text NOT NULL,
    -- Only chooses between the two times of a repeated hour.
    start_offset_seconds   integer NOT NULL,
    duration_minutes       integer NOT NULL
        CONSTRAINT calendar_items_ends_after_start CHECK (duration_minutes > 0),
    category_id            uuid,
    counts_toward_workload boolean NOT NULL,
    version                bigint NOT NULL,
    created_at             timestamptz NOT NULL,
    -- Deleting a category detaches its items first, so that their versions rise.
    CONSTRAINT calendar_items_category_fkey
        FOREIGN KEY (owner_id, category_id) REFERENCES categories (owner_id, id)
);

CREATE INDEX calendar_items_owner_start_idx ON calendar_items (owner_id, start_local);
