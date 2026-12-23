BEGIN;

-- Individual user preferences
CREATE TABLE public.user_preferences (
    user_id INTEGER PRIMARY KEY,

    dashboard_refresh_seconds INTEGER
        NOT NULL DEFAULT 30,

    notification_refresh_seconds INTEGER
        NOT NULL DEFAULT 30,

    updated_at TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),

    CONSTRAINT user_preferences_user_fkey
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT user_preferences_dashboard_refresh_check
         CHECK (
             dashboard_refresh_seconds
             IN (15, 30, 60, 120)
         ),

    CONSTRAINT user_preferences_notification_refresh_check
        CHECK (
            notification_refresh_seconds
            IN (15, 30, 60, 120)
        )
);

-- Global system configuration
CREATE TABLE public.system_settings (
    id SMALLINT PRIMARY KEY DEFAULT 1,

    gps_scheduler_interval_seconds INTEGER
        NOT NULL DEFAULT 60,

    updated_by INTEGER,

    updated_at TIMESTAMPTZ
        NOT NULL DEFAULT NOW(),

    CONSTRAINT system_settings_single_row_check
        CHECK (id = 1),

    CONSTRAINT system_settings_scheduler_interval_check
        CHECK (
            gps_scheduler_interval_seconds
            IN (60, 120, 180, 300)
            ),

    CONSTRAINT system_settings_updated_by_fkey
        FOREIGN KEY (updated_by)
        REFERENCES public.users(id)
        ON DELETE SET NULL
);

-- Insert default global configuration
INSERT INTO public.system_settings (
    id,
    gps_scheduler_interval_seconds
)
VALUES (1, 60);

COMMIT;