import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// The morning digest. 01:27 UTC is 07:12 in Nepal (UTC+05:45) — the time the
// farmer already expects the message, before the first feed round.
crons.cron("morning digest", "27 1 * * *", internal.digests.runDaily, {});

// Keep today's insight fresh through the day so the Insights tab and anything
// Hermes says are never more than an hour behind the cameras.
crons.interval(
  "hourly rollup",
  { hours: 1 },
  internal.observations.rollupAll,
  {},
);

export default crons;
