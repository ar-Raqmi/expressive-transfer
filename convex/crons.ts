import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Run every hour to clear out any expired files
crons.interval(
  "clear expired files",
  { hours: 1 },
  internal.files.deleteExpiredFiles
);

export default crons;
