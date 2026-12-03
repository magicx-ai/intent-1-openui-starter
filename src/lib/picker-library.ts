/** Entry point for `openui generate src/lib/picker-library.ts --spec`: the option-picker library. */
import { createLibrary } from "@openuidev/react-lang";
import { openuiLibrary } from "@openuidev/react-ui/genui-lib";

import { Chips } from "@/components/picker/chips";
import { DateGrid } from "@/components/picker/date-grid";
import { DatePicker } from "@/components/picker/inline-calendar";
import { OptionList } from "@/components/picker/option-list";
import { definePick } from "@/components/picker/pick";
import { Slider } from "@/components/picker/slider";
import { Stars } from "@/components/picker/stars";
import { Stepper } from "@/components/picker/stepper";
import { TimeWheel } from "@/components/picker/time-wheel";

const c = openuiLibrary.components;

// What a picker answers with. The model chooses one of these for each question AI Autocomplete
// asks. To add your own, define a component like the ones in components/picker, list it here, run
// `npm run generate`, and teach the model when to use it in lib/system-prompt.ts.
export const INPUTS = [
  OptionList,
  Chips,
  Stars,
  Slider,
  Stepper,
  DateGrid,
  DatePicker,
  TimeWheel,
];

const Pick = definePick(INPUTS, c.Icon);

export const library = createLibrary({
  id: "aia-picker",
  root: "Pick",
  components: [Pick, ...INPUTS, c.Icon],
});
