BEGIN;

CREATE TABLE public.users (
                              id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

                              full_name VARCHAR(100) NOT NULL,

                              email VARCHAR(254) NOT NULL,

                              password_hash TEXT NOT NULL,

                              role VARCHAR(20) NOT NULL DEFAULT 'viewer',

                              is_active BOOLEAN NOT NULL DEFAULT TRUE,

                              last_login_at TIMESTAMPTZ,

                              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

                              updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

                              CONSTRAINT users_email_unique
                                  UNIQUE (email),

                              CONSTRAINT users_email_normalized
                                  CHECK (
                                      email = LOWER(BTRIM(email))
                                          AND LENGTH(email) > 0
                                      ),

                              CONSTRAINT users_full_name_not_empty
                                  CHECK (LENGTH(BTRIM(full_name)) > 0),

                              CONSTRAINT users_role_valid
                                  CHECK (role IN ('admin', 'viewer')),

                              CONSTRAINT users_password_hash_format
                                  CHECK (password_hash LIKE '$argon2id$%')
);

COMMIT;