// The demo clock (decision-log §6, interaction-guide §8; designer, 2026-12-10): one day runs on its own, Day then Night.
// Every length of the day lives here, so it can be tuned in one place. Seconds of clock time: the clock only runs
// while you're in the world and no words are open (a question, small talk, the words on a prop), so reading and
// answering never cost time. Starting values, to be tuned.
//
// Testing: #dev&clock=10x runs it ten times as fast (any number: clock=4x, clock=0.5x). Only with #dev.

export const clock = {
  day: 60,      // s from arriving in the world (morning) to dusk, when the sign turns to Night and the weather is asked
                // (designer, 2026-12-11: 90 felt too long)
  night: 60,    // s from dusk to the end of the day (the ending waits for anything open to close)

  // The light moves through the hours continuously. Where each hour is at its fullest, as a share of the day (0–1);
  // after dusk the light keeps deepening into night over `deepen` (a share of the night), then stays.
  light: { morning: 0, afternoon: 0.45, dusk: 1 },
  deepen: 0.3,

  // The sun (js/particles.js) is placed per hour and glides there by itself (about 6 s): it's handed the next hour
  // at these shares of the day; at night, once the light has deepened.
  sunAt: { afternoon: 0.3, dusk: 0.8 },

  askAfter: 3,  // s (real time) after the Night sign has settled before the weather is asked (interaction-guide §2)
  askLatest: 10, // s at the most after dusk if the sign's "landed" never comes
  duskStay: 8,  // s (real time) the dusk question stays at least, untouched, before the end of the night may take it away
  sleepHold: 3, // s the creature sleeps in the bed before the world fades (the pillow tapped at night)
  skipHold: 4,  // s of night in the world after *Skip to end*, before it fades
  fadeOut: 2.5, // s for the world to fade into the ending
};
