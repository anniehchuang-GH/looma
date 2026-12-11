// The check-in question, worded a little differently each time (designer, 2026-12-06): the same day can hold
// different weathers, and from the world you can Return to choose again. Picked at random, never the same
// line twice in a row. Copy approved by the designer.
//
//   first – the first time today's check-in opens
//   again – after coming back from the world (no "today": it asks about now)
//
// Left out on purpose: "Feeling better?" (assumes better is the goal; a sunny-to-rainy change is just as
// valid) and "Check in again?" (a yes/no question that sounds like app check-ins).

export const asks = {
  first: [
    'How are you feeling today?',
    'How are you feeling?',
    'Which feels like you today?',
    'What kind of day is it?',
  ],
  again: [
    'How are you feeling now?',
    'Has the weather changed?',
    'Feeling a little different?',
  ],
  // After each step of the day (js/steps/home.js askWeatherAgain; designer, 2026-12-10): it names the time of day, so
  // the demo shows why it asks again (time has moved on), and stays neutral: it never assumes you feel different.
  // Keyed by the hour it is now (1 afternoon, 2 dusk; js/day.js TIMES). Drafts for the designer to tune.
  later: {
    1: [
      'Good afternoon. How are you feeling?',
      "It's afternoon now. How are you feeling?",
    ],
    2: [
      'Good evening. How are you feeling?',
      "Evening's here. How are you feeling?",
    ],
  },
};
