BEGIN;

CREATE TABLE public.auth_sessions (
                                      sid VARCHAR NOT NULL,

                                      sess JSON NOT NULL,

                                      expire TIMESTAMP(6) NOT NULL,

                                      CONSTRAINT auth_sessions_pkey
                                          PRIMARY KEY (sid)
);

CREATE INDEX auth_sessions_expire_idx
    ON public.auth_sessions (expire);

COMMIT;