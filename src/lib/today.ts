// Today's date as a sentence for answer prompts, so "this Friday" or "tonight" resolve to real dates.
export function todayLine(now = new Date()): string {
  const day = now.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return `Today is ${day}.`;
}
