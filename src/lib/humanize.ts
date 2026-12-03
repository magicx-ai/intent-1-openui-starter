// "travel_date" → "Travel date", for a parameter with no generated name yet.
export const humanize = (parameter: string) => {
  const words = parameter
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : parameter;
};
