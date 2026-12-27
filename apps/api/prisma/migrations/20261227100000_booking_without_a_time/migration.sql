-- A booking can have a date without a time. Until now that was saved as midnight and shown as 00:00.
ALTER TABLE "Booking" ADD COLUMN "startHasTime" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Booking" ADD COLUMN "endHasTime" BOOLEAN NOT NULL DEFAULT true;

-- Existing bookings: a start at exactly local midnight was a date without a time. So was a midnight
-- end, for a stay, a rental car, a booking that also starts at midnight or one that runs for days; an
-- evening that ends at midnight keeps its time. Legs define their booking's times, so bookings with legs stay as they are.
-- Zones are IANA names or fixed offsets ("+01:00"); a name PostgreSQL doesn't know is left alone.
WITH zoned AS (
  SELECT b."id", b."type", b."startsAt", b."endsAt",
    CASE
      WHEN COALESCE(b."timeZone", t."timeZone") ~ '^[+-][0-9]{2}:[0-9]{2}$'
        THEN COALESCE(b."timeZone", t."timeZone")
    END AS "fixed",
    z."name" AS "zone"
  FROM "Booking" b
  JOIN "Trip" t ON t."id" = b."tripId"
  LEFT JOIN pg_timezone_names z ON z."name" = COALESCE(b."timeZone", t."timeZone")
  WHERE NOT EXISTS (SELECT 1 FROM "BookingSegment" s WHERE s."bookingId" = b."id")
), walls AS (
  SELECT "id", "type", "startsAt", "endsAt",
    CASE
      WHEN "fixed" IS NOT NULL THEN ("startsAt" + "fixed"::interval)::time
      WHEN "zone" IS NOT NULL THEN ("startsAt" AT TIME ZONE 'UTC' AT TIME ZONE "zone")::time
    END AS "startWall",
    CASE
      WHEN "fixed" IS NOT NULL THEN ("endsAt" + "fixed"::interval)::time
      WHEN "zone" IS NOT NULL THEN ("endsAt" AT TIME ZONE 'UTC' AT TIME ZONE "zone")::time
    END AS "endWall"
  FROM zoned
)
UPDATE "Booking" b
SET
  "startHasTime" = COALESCE(w."startWall" <> TIME '00:00', true),
  "endHasTime" = COALESCE(
    w."endWall" <> TIME '00:00'
      OR (w."type" NOT IN ('STAY', 'CAR_RENTAL') AND w."startWall" IS DISTINCT FROM TIME '00:00'
        AND w."endsAt" - w."startsAt" <= INTERVAL '1 day'),
    true
  )
FROM walls w
WHERE w."id" = b."id" AND (w."startWall" = TIME '00:00' OR w."endWall" = TIME '00:00');
