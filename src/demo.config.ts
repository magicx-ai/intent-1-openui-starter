// The only file to edit for your own product. Everything else on screen comes from AI Autocomplete
// (what to ask, the options) and from the model (each picker's design, names, icons, the answer).
export const demo = {
  // Your product's name: shown in the top corner and told to the model that answers a sent
  // request. Empty = no title.
  name: "",
  // One line saying what the search box is for, e.g. "booking restaurant tables". It shapes the
  // pickers' wording and icons. Empty works: the model then goes by the options alone.
  description: "",
  // Where the user is, when your product should act local, e.g. "San Francisco, CA". Sent to
  // AI Autocomplete as additional context. Empty = not sent.
  userLocation: "",
  // A globe behind the box. It turns until the request names a place; then the model writes a
  // small scene for it (the place, a few spots around it, the way there from userLocation) and
  // the map flies in. Costs one small model call each time typing pauses.
  globe: true,
  // The line over the empty box. Empty = "Good morning" (or afternoon, evening).
  greeting: "",
  // The empty box's hint.
  placeholder: "Describe what you want",
  // The start of the plain confirmation shown if the model's own is slow.
  doneTitle: "Working on it",
};
