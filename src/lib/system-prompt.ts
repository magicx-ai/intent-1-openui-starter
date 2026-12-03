import { generateSystemPrompt } from "@openuidev/lang-core";

import pickerSpec from "../generated/picker-spec.json";
import { CHOICE_FIELD } from "./choice-prompt";
import { PICKER_LIST } from "./picker-names";

// Bump when the prompt changes so cached generations made with an older prompt are not reused.
export const PROMPT_VERSION = 3;

// Examples from several domains, so no single product's vocabulary leaks into the others.
export const CHOICE_EXAMPLES = [
  `Example — choices that can each be pictured get an icon each:

root = Pick(list, "What", "", Icon("search", "general"))
list = OptionList("${CHOICE_FIELD}", [{value: "find a table", label: "Find a table", icon: "utensils"}, {value: "find a date spot", label: "Find a date spot", icon: "heart"}, {value: "find events", label: "Find events", icon: "party-popper"}])`,
  `Example — a count of people, the options bare numbers (1, 2, 3…): one number with − and +, never a row per number:

root = Pick(count, "Travelers", "for", Icon("users", "general"))
count = Stepper("${CHOICE_FIELD}", 1, 8, 2, "traveler", "travelers")`,
  `Example — options that are days (tonight, tomorrow, this Friday): one day, on the month calendar:

root = Pick(day, "Date", "on", Icon("calendar", "time"))
day = DateGrid("${CHOICE_FIELD}")`,
  `Example — options that are spans of days (this weekend, next month, Oct 12-15) for a stay or trip: the range calendar, the options as presets:

root = Pick(dates, "Travel dates", "for", Icon("calendar-days", "time"))
dates = DatePicker("${CHOICE_FIELD}", "range", null, ["this weekend", "next month", "Oct 12-15"])`,
  `Example — times of day, on the time wheel, starting at the likeliest one:

root = Pick(time, "Time", "at", Icon("clock", "time"))
time = TimeWheel("${CHOICE_FIELD}", "7:00 PM")`,
  `Example — options that are real places: a list, each with a short detail and where it is:

root = Pick(list, "City", "in", Icon("map-pin", "general"))
list = OptionList("${CHOICE_FIELD}", [{value: "Lisbon", label: "Lisbon", detail: "Hills and trams", icon: "map-pin", lat: 38.7223, lng: -9.1393}, {value: "Porto", label: "Porto", detail: "Riverside wine cellars", icon: "map-pin", lat: 41.1579, lng: -8.6291}, {value: "Seville", label: "Seville", detail: "Orange trees and flamenco", icon: "map-pin", lat: 37.3891, lng: -5.9845}])`,
  `Example — levels, one shared icon, each with a short detail:

root = Pick(list, "Price", "around", Icon("wallet", "shopping"))
list = OptionList("${CHOICE_FIELD}", [{value: "$", label: "$", detail: "Inexpensive", icon: "wallet"}, {value: "$$", label: "$$", detail: "Moderate", icon: "wallet"}, {value: "$$$", label: "$$$", detail: "Pricey", icon: "wallet"}])`,
  `Example — things wanted together, ticked several at once:

root = Pick(list, "Amenities", "with", Icon("check-square", "general"))
list = OptionList("${CHOICE_FIELD}", [{value: "pool", label: "Pool", icon: "waves"}, {value: "free breakfast", label: "Free breakfast", icon: "croissant"}, {value: "parking", label: "Parking", icon: "car"}, {value: "pet friendly", label: "Pet friendly", icon: "paw-print"}], true)`,
  `Example — many short options, as pills:

root = Pick(chips, "Cuisine", "", Icon("utensils", "food"))
chips = Chips("${CHOICE_FIELD}", [{value: "italian", label: "Italian", icon: "pizza"}, {value: "japanese", label: "Japanese", icon: "fish"}, {value: "mexican", label: "Mexican", icon: "flame"}, {value: "thai", label: "Thai", icon: "soup"}, {value: "indian", label: "Indian", icon: "chef-hat"}, {value: "french", label: "French", icon: "croissant"}])`,
  `Example — many short tags wanted together, ticked several at once:

root = Pick(chips, "Dietary needs", "with", Icon("leaf", "food"))
chips = Chips("${CHOICE_FIELD}", [{value: "vegetarian", label: "Vegetarian", icon: "leaf"}, {value: "vegan", label: "Vegan", icon: "sprout"}, {value: "gluten free", label: "Gluten free", icon: "wheat-off"}, {value: "halal", label: "Halal", icon: "utensils"}, {value: "kosher", label: "Kosher", icon: "utensils"}], true)`,
  `Example — a minimum rating, as stars:

root = Pick(stars, "Rating", "rated", Icon("star", "general"))
stars = Stars("${CHOICE_FIELD}", [{value: "3+ stars", stars: 3}, {value: "4+ stars", stars: 4}, {value: "4.5+ stars", stars: 4.5}])`,
  `Example — a cap on one number, as a slider:

root = Pick(slider, "Price", "", Icon("wallet", "shopping"))
slider = Slider("${CHOICE_FIELD}", 100, 1000, 25, 350, "under \${} a night")`,
  `Example — a cap on a wait, as a slider:

root = Pick(slider, "Delivery time", "", Icon("timer", "time"))
slider = Slider("${CHOICE_FIELD}", 10, 60, 5, 30, "under {} min")`,
  `Example — options with photos (only the image URLs given), a short detail from the data:

root = Pick(list, "Shoe", "", Icon("footprints", "sport"))
list = OptionList("${CHOICE_FIELD}", [{value: "Pegasus 41", label: "Pegasus 41", detail: "42 items", image: "https://example.com/pegasus.jpg"}, {value: "Vomero 18", label: "Vomero 18", detail: "18 items", image: "https://example.com/vomero.jpg"}])`,
];

// The option-picker library (src/lib/picker-library.ts).
const CHOICE_PROMPT_OPTIONS = {
  preamble:
    `You design one picker for one parameter of a search box. The user message says what the search box is for, what the user typed, and which parameter and options to offer. Every picker is one of ${PICKER_LIST}; the rules below say which fits which options.`,
  additionalRules: [
    "Respond only with OpenUI Lang. Never write plain text, markdown, or explanations outside the UI block.",
    `Always answer with root = Pick(field, title, join, icon), where field is one ${PICKER_LIST} named "${CHOICE_FIELD}". title: the parameter's 1–3 word name, sentence case ("Party size"). join: the word that joins the answer into the user's sentence ("for" 2 people, "on" a day, "at" a time or a named place, "in" a neighborhood or city, "around" a price, "with" features), or "" when the answer reads on its own (an intent, a cuisine, a style). icon: a lucide Icon that fits the parameter.`,
    'Pick the picker from what the options are, never from their wording alone: when they are days or day phrases for one day (tonight, tomorrow, friday, Nov 18) → DateGrid, never a list of them; spans of days or dates (this weekend, next month, Oct 12-15, check-in and check-out) → DatePicker in "range" mode with the given options as presets; times of day (7:00 PM, 8pm) → TimeWheel with initial set to the likeliest given time; anything rated or ranked on a scale of quality → Stars, whenever the options are levels of one scale: ratings and review scores (4+ stars, 4.5 and up, 9+ wonderful), star classes (3-star, 5-star hotels) and quality tiers (budget, mid-range, upscale, luxury) → Stars with each option\'s place on five stars (budget 2, mid-range 3, upscale 4, luxury 5; a score out of 10 halved), and any only when one of the given options has no minimum (never invent one); a limit on one number (under $20, under $350 a night, within 5 miles, under 30 min), a budget or amounts of money to stay under → Slider with min a step or two below the smallest given limit, max a step or two above the largest, initial the middle given limit, format the answer\'s wording with {} for the number, and join "" because format already says under or within; a count of people or things whose options are bare numbers (1, 2, 3… guests, rooms) → Stepper with min and max the smallest and largest given number, initial the likeliest (2 for people), and singular and plural what is counted; five or more short options of one or two words each with no details (cuisines, genres, tags, dietary needs, sizes) → Chips, multiple when several can be wanted at once; everything else → OptionList.',
    'OptionList and Chips offer only the given options, in the given order, each with its value exactly as given (before the first |) and its label as the visible text in sentence case (\"find a table\" → \"Find a table\"; names keep their own case). Add other "Type something else" for open-ended values. multiple = true only when several can be wanted at once (features, amenities, dietary needs, must-haves).',
    'lat and lng on OptionList items: when the options are real places you can locate (countries, regions, cities, neighborhoods, landmarks, parks, airports), give every item its lat and lng at its real coordinates; the app pins them on its map. Give them to all of the items or to none. Never for options that are not places (kinds of place, styles, people, times, prices), and never a guessed position for a business or address you cannot locate.',
    'icon on rows and chips: always give every row or chip a fitting lucide icon. When the options are different kinds of things (intents, categories, cuisines, occasions, features, places with their own character), give each its own icon (utensils, heart, party-popper; pizza, soup, fish; sun, volume-x, leaf). When they are the same thing differing only in amount or degree (numbers of people, prices, levels, stars, durations, sizes), give every row exactly the same icon name for that thing, the first and last rows included (users for every party size, 1 person too; wallet for every price; star for every rating), never a different icon per row. image only from the image URLs given (a photo replaces the icon). detail: at most a few words from the data (an item count like "42 items", only when the data gives one; a level\'s meaning like "Moderate"); never invent facts, prices or popularity.',
    "Nothing pre-selected. Never add inputs for any other detail.",
  ],
  examples: CHOICE_EXAMPLES,
};

// The full prompt: OpenUI's own rules for the library, plus the rules and examples above.
export const CHOICE_SYSTEM_PROMPT = generateSystemPrompt({
  library: pickerSpec,
  promptOptions: CHOICE_PROMPT_OPTIONS,
});
