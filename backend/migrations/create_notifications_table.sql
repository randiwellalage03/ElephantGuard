BEGIN;

DO $$
DECLARE
alert_id_type TEXT;
BEGIN
SELECT data_type
INTO alert_id_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'alerts'
  AND column_name = 'id';

IF alert_id_type IS NULL
        OR alert_id_type NOT IN ('integer', 'bigint')
    THEN
        RAISE EXCEPTION 'Unsupported alerts.id data type';
END IF;

EXECUTE format(
        'CREATE TABLE public.notifications (
            id BIGSERIAL PRIMARY KEY,

            alert_id %s NOT NULL,

            is_read BOOLEAN NOT NULL DEFAULT FALSE,

            read_at TIMESTAMPTZ,

            created_at TIMESTAMPTZ NOT NULL
                DEFAULT CURRENT_TIMESTAMP,

            CONSTRAINT fk_notifications_alert
                FOREIGN KEY (alert_id)
                REFERENCES public.alerts(id)
                ON DELETE CASCADE,

            CONSTRAINT uq_notifications_alert
                UNIQUE (alert_id),

            CONSTRAINT chk_notifications_read_status
                CHECK (
                    (is_read = FALSE AND read_at IS NULL)
                    OR
                    (is_read = TRUE AND read_at IS NOT NULL)
                )
        )',
        alert_id_type
        );
END $$;

CREATE INDEX idx_notifications_created_at
    ON public.notifications (created_at DESC, id DESC);

CREATE INDEX idx_notifications_unread
    ON public.notifications (created_at DESC, id DESC)
    WHERE is_read = FALSE;

COMMIT;