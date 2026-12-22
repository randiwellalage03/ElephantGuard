BEGIN;

-- Add field observation information
ALTER TABLE sightings
    ADD COLUMN description VARCHAR(1000),
ADD COLUMN observed_at TIMESTAMPTZ,
ADD COLUMN reported_by INTEGER,
ADD COLUMN reviewed_by INTEGER,
ADD COLUMN reviewed_at TIMESTAMPTZ,
ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Make existing required fields mandatory
ALTER TABLE sightings
    ALTER COLUMN status SET NOT NULL,
ALTER COLUMN reported_at SET NOT NULL;

-- Add user relationships and validation
ALTER TABLE sightings

    ADD CONSTRAINT sightings_reported_by_fkey
        FOREIGN KEY (reported_by)
            REFERENCES users(id)
            ON DELETE RESTRICT,

ADD CONSTRAINT sightings_reviewed_by_fkey
FOREIGN KEY (reviewed_by)
REFERENCES users(id)
ON DELETE RESTRICT,

ADD CONSTRAINT sightings_latitude_check
CHECK (latitude BETWEEN -90 AND 90),

ADD CONSTRAINT sightings_longitude_check
CHECK (longitude BETWEEN -180 AND 180),

ADD CONSTRAINT sightings_status_check
CHECK (
    status IN ('Pending', 'Verified', 'Dismissed')
),

ADD CONSTRAINT sightings_description_check
CHECK (
    description IS NULL
    OR LENGTH(TRIM(description)) > 0
),

ADD CONSTRAINT sightings_review_consistency_check
CHECK (
    (
        status = 'Pending'
        AND reviewed_by IS NULL
        AND reviewed_at IS NULL
    )
    OR
    (
        status IN ('Verified', 'Dismissed')
        AND reviewed_by IS NOT NULL
        AND reviewed_at IS NOT NULL
    )
);

COMMIT;