-- Changing, deleting and undoing items, owned by the calendar module.

ALTER TABLE calendar_items
    ADD COLUMN description text
        CONSTRAINT calendar_items_description_length CHECK (char_length(description) <= 5000),
    ADD COLUMN location text
        CONSTRAINT calendar_items_location_length CHECK (char_length(location) <= 255),
    -- Events saved before this column existed block availability.
    ADD COLUMN blocks_availability boolean NOT NULL DEFAULT true;
ALTER TABLE calendar_items ALTER COLUMN blocks_availability DROP DEFAULT;

-- What a change or a deletion replaced, kept for as long as it can be undone.
CREATE TABLE undo_records (
    id         uuid PRIMARY KEY,
    -- Deleting an account removes its rows.
    owner_id   uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    -- The item that was changed or deleted. Null when a category was deleted.
    item_id    uuid,
    -- Whole rows: {"items": [...], "category": {...} or null}.
    before     jsonb NOT NULL,
    -- Each item's id with the version it must still have, or null if it must be missing.
    after      jsonb NOT NULL,
    undone     boolean NOT NULL,
    created_at timestamptz NOT NULL
);

CREATE INDEX undo_records_owner_created_idx ON undo_records (owner_id, created_at);
