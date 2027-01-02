import { AnalyzeDemo, RandomDemo } from "../demos/entropy";
import type { Story } from "../types";

/** Entropy, told around the analyzer and the random picks. */
export const story: Story = {
  lead: "A password generator and analyzer that runs entirely in the browser.",
  hero: {
    name: "entropy-hero",
    width: 3200,
    height: 2000,
    alt: "Entropy's Generate tab: a 16-character password from all four character sets, rated maximum at 103 bits, under acid-green generative art",
  },
  opening: [
    "I did not want to paste a password into a website to find out whether it was any good. So I wrote one that never sends it anywhere, and found that the hard part was being honest about the answer.",
    "The first version scored length and character classes, and called a dictionary word with a symbol and a digit on it strong. The analyzer that replaced it thinks like someone cracking it.",
    { Demo: AnalyzeDemo },
  ],
  sections: [
    {
      id: "attacker",
      heading: "One attacker behind every label",
      blocks: [
        "It finds every word, keyboard walk, repeat, sequence and date, prices each in guesses, and takes the cheapest way to cover the whole password. A label is only honest if it agrees with the crack time beside it, so every tier is set against one attacker: a GPU on a fast hash at a hundred billion guesses a second.",
        {
          points: [
            { term: "Weak", text: "Under 43 bits: gone in 90 seconds or less." },
            { term: "Fair", text: "43 to 58 bits: up to about two months." },
            { term: "Good", text: "59 to 74 bits: up to about 12,000 years." },
            { term: "Strong", text: "75 to 98 bits: up to 15 times the age of the universe." },
            { term: "Maximum", text: "99 bits and up: out of any attacker's reach." },
          ],
        },
      ],
    },
    {
      id: "random",
      heading: "Random bytes, without the modulo bias",
      blocks: [
        "Taking a random number modulo the size of the character pool looks right and is slightly wrong: unless the pool divides the range evenly, the leftover values at the top land on the first few characters.",
        { Demo: RandomDemo },
        "With a real 32-bit source the bias is about two in a hundred million, which is exactly why it is easy to leave in. Every character and every passphrase word in Entropy goes through one function that throws the tail away and draws again.",
      ],
    },
  ],
};
