import { readFileSync } from "node:fs";

function millis(stamp) {
  const match = /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(stamp);
  if (!match) return NaN;
  const [, h, m, s, ms] = match.map(Number);
  return ((h * 60 + m) * 60 + s) * 1000 + ms;
}

export function check(text, seconds = Infinity) {
  if (!text.trim()) return ["Empty file"];
  const issues = [];
  let lastStart = -1,
    maxEnd = 0,
    longest = 0;
  const blocks = text
    .trim()
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n+/);
  for (const [i, block] of blocks.entries()) {
    const report = (msg) => issues.push("Block " + (i + 1) + " — " + msg);
    const [id, timing = "", ...lines] = block.split("\n");
    if (id.trim() !== String(i + 1)) report("Check cue number");
    if (!lines.join("").trim()) report("Missing text");
    const times = timing
      .trim()
      .split(/\s*-->\s*/)
      .map(millis);
    if (times.length !== 2 || times.some(Number.isNaN)) {
      report("Invalid timing line");
      continue;
    }
    const [start, end] = times;
    if (end <= start) {
      report("End must follow start");
      continue;
    }
    if (start < lastStart) report("Out of order");
    else if (start < maxEnd) report("Overlaps block " + longest);
    if (end > seconds * 1000) report("Ends after video");
    lastStart = start;
    if (end > maxEnd) {
      maxEnd = end;
      longest = i + 1;
    }
  }
  return issues;
}

if (import.meta.main) {
  const [, , file, duration] = process.argv;
  const seconds = duration === undefined ? Infinity : Number(duration);
  try {
    if (!file || !(seconds > 0) || (duration && !Number.isFinite(seconds)))
      throw Error("Usage: node check.mjs file.srt [seconds]");
    const issues = check(readFileSync(file, "utf8"), seconds);
    console.log(issues.join("\n") || "No issues found.");
    process.exitCode = issues.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
