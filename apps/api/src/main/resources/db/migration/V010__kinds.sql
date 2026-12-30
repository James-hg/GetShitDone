-- All-day items, blocks and reminders, owned by the calendar module.

ALTER TABLE calendar_items
    ADD COLUMN all_day boolean NOT NULL DEFAULT false,
    -- An all-day item is in no zone.
    ALTER COLUMN timezone DROP NOT NULL,
    ALTER COLUMN start_offset_seconds DROP NOT NULL,
    -- A reminder at a time lasts nothing. calendar_items_shape says what each shape allows.
    DROP CONSTRAINT calendar_items_ends_after_start;
ALTER TABLE calendar_items ALTER COLUMN all_day DROP DEFAULT;

ALTER TABLE calendar_items
    ADD CONSTRAINT calendar_items_type
        CHECK (type IN ('EVENT', 'WORK_BLOCK', 'FREE_BLOCK', 'REMINDER')),
    ADD CONSTRAINT calendar_items_shape CHECK (
        CASE
            -- Midnight of the first day, then whole days. A reminder is for one.
            WHEN all_day THEN
                timezone IS NULL
                AND start_offset_seconds IS NULL
                AND start_local = date_trunc('day', start_local)
                AND duration_minutes % 1440 = 0
                AND (type = 'EVENT' AND duration_minutes > 0
                    OR type = 'REMINDER' AND duration_minutes = 1440)
            ELSE
                timezone IS NOT NULL
                AND start_offset_seconds IS NOT NULL
                AND (type = 'REMINDER' AND duration_minutes = 0
                    OR type <> 'REMINDER' AND duration_minutes > 0)
        END);

-- A record from before this cannot be restored, because it lacks all_day. They last 40 seconds, and
-- an undo that has gone is refused politely.
DELETE FROM undo_records;
