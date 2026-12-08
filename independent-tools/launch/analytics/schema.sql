-- Candidate only. Apply to an isolated test DB before any separately authorized production migration.
CREATE TABLE IF NOT EXISTS growth_events_v1 (
 digest TEXT PRIMARY KEY CHECK(length(digest)=64),
 day TEXT NOT NULL CHECK(length(day)=10),
 route TEXT NOT NULL CHECK(route IN ('tools/business-days-calculator/','tools/word-frequency-counter/','tools/reverse-sales-tax-calculator/','tools/json-merge-patch/','tools/text-to-hex/')),
 event TEXT NOT NULL CHECK(event IN ('view','complete'))
);
CREATE INDEX IF NOT EXISTS growth_events_day_route ON growth_events_v1(day,route,event);
