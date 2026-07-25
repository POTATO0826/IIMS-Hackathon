import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// The morning check-up. Convex crons are UTC only, so this is the send time
// minus the offset: 00:00 UTC is 08:00 in Malaysia (UTC+08), the slot the
// Telegram group was already set up for. Shift it if the farm moves — 01:27 UTC
// is 07:12 in Nepal (UTC+05:45), before the first feed round there.
//
// It queues the digest; whichever worker owns the group pushes it within one
// poll (~30s) — hermesBot.mjs for WhatsApp, telegramOutbox.mjs for Telegram.
crons.cron("morning digest", "0 0 * * *", internal.digests.runDaily, {});

// Keep today's insight fresh through the day so the Insights tab and anything
// Hermes says are never more than an hour behind the cameras.
crons.interval(
  "hourly rollup",
  { hours: 1 },
  internal.observations.rollupAll,
  {},
);

export default crons;
