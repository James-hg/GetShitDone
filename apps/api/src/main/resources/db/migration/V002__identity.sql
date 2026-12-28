-- Accounts and invitations, owned by the identity module.

CREATE TABLE users (
    id            uuid PRIMARY KEY,
    email         text NOT NULL
        CONSTRAINT users_email_key UNIQUE
        CONSTRAINT users_email_lowercase CHECK (email = lower(email)),
    password_hash text NOT NULL,
    display_name  text NOT NULL,
    created_at    timestamptz NOT NULL
);

-- One row per invited address, so at most one link works for each person.
CREATE TABLE allowed_accounts (
    email        text PRIMARY KEY
        CONSTRAINT allowed_accounts_email_lowercase CHECK (email = lower(email)),
    -- SHA-256 of the token. The token itself is never stored.
    token_digest bytea NOT NULL,
    expires_at   timestamptz NOT NULL,
    used_at      timestamptz,
    created_at   timestamptz NOT NULL
);
