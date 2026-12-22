BEGIN;

-- Add zone management columns
ALTER TABLE risk_zones
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE,
ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Make location fields required
ALTER TABLE risk_zones
    ALTER COLUMN latitude SET NOT NULL,
ALTER COLUMN longitude SET NOT NULL,
ALTER COLUMN radius_meters SET NOT NULL;

-- Add validation constraints
ALTER TABLE risk_zones

    ADD CONSTRAINT risk_zones_name_check
        CHECK (LENGTH(TRIM(name)) > 0),

ADD CONSTRAINT risk_zones_risk_level_check
CHECK (risk_level IN ('High', 'Medium', 'Low')),

ADD CONSTRAINT risk_zones_latitude_check
CHECK (latitude BETWEEN -90 AND 90),

ADD CONSTRAINT risk_zones_longitude_check
CHECK (longitude BETWEEN -180 AND 180),

ADD CONSTRAINT risk_zones_radius_check
CHECK (
    radius_meters > 0
    AND radius_meters < 'Infinity'::double precision
);

COMMIT;