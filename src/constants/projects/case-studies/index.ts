import type { Language } from "@/config/languages";
import type { CaseStudy } from "../types";
import { daifuku } from "./daifuku";
import { entropy } from "./entropy";
import { flow } from "./flow";
import { inkling } from "./inkling";
import { jester } from "./jester";
import { mochi } from "./mochi";
import { oxidize } from "./oxidize";
import { portfolio } from "./portfolio";
import { psyche } from "./psyche";
import { punds } from "./punds";
import { remnants } from "./remnants";
import { senbon } from "./senbon";
import { spectrum } from "./spectrum";
import { time } from "./time";
import { zephyr } from "./zephyr";

/** The long texts by slug. No page shows them; in the catalogue they were 330 kB of every project page. */
export const CASE_STUDIES: Record<string, Record<Language, CaseStudy>> = {
  zephyr,
  portfolio,
  entropy,
  spectrum,
  remnants,
  time,
  jester,
  flow,
  punds,
  senbon,
  oxidize,
  inkling,
  mochi,
  daifuku,
  psyche,
};
