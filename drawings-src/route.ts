/* The route page's seven drawings, one per stop. */
import { define } from "./kit";
import { jobs as jobsE } from "./figures/jobs";
import { scale as scaleE } from "./figures/scale";
import { resume as resumeE } from "./figures/resume";
import { envelope as envelopeE } from "./figures/envelope";
import { door as doorE } from "./figures/door";
import { form as formE } from "./figures/form";
import { steps as stepsE } from "./figures/steps";
export const jobs = define("jobs", "A job board of twelve postings; the ones near the pointer lift off the board.", jobsE);
export const scale = define("scale", "A balance with a job on one pan and a stack of sheets on the other; it tips toward the pointer.", scaleE);
export const resume = define("resume", "A resume whose lines under the pointer run out to full width and light up.", resumeE);
export const envelope = define("envelope", "An envelope whose flap swings open as the pointer nears, and a letter rises out.", envelopeE);
export const door = define("door", "A door in its frame that swings open as the pointer nears, with light on the floor.", doorE);
export const form = define("form", "A form of six fields; every field above the pointer is filled and ticked.", formE);
export const steps = define("steps", "Seven blocks standing as a stair; every block up to the pointer rises and lights.", stepsE);
