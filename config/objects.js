// The tappable objects on the main scene, per weather (decision log, "主畫面：可互動的物件").
// Tapping one IS part of the check-in: what someone reaches for says what they need.
// Each object gives one thing at a time. ALL COPY IS TEMP — to be rewritten by the designer.
//
//   id        – unique within its weather
//   kind      – 'flower' | 'mushroom' | 'twig' | 'mailbox' | 'pillow'
//               (the basket isn't tappable any more: it just shows what was gathered, 2026-12-07)
//   label     – the button's accessible name (literal, principle 4)
//   intent    – which "What's on your mind?" intent makes this object sparkle first
//               ('farewell' | 'errand'; see config/intents.js). Others still work, they just appear a beat later.
//   tap       – 'card' (opens the question card) | 'toss' (no card: one tap and it's done — the twigs)
//   question  – the one question the card asks
//   care      – optional line shown above the question (the pillow's few words of care)
//   answers   – each points to candidate task ids (config/tasks.js); the first one that's free and
//               allowed (tag, not already picked by another object) is offered.
//               `rest: true` instead of tasks = the creature rests (pillow).
//               `none: true` = nothing today: a short line, nothing is picked (Cloudy's mushrooms).
//   done      – what happens in the scene when it's finished (shown as a line until the scene can show it)
//   inOrder   – `done` is a list said in order, one per item already in the basket (flowers, mushrooms)
//   small     – smaller sparkle (twigs)
//   pick      – once finished it's picked and tossed into the basket (the flowers, the mushrooms)
//   open      – once finished the hollow becomes a window with its light on (Cloudy's windows)
//   restLine  – the pillow: the line when it rests
//   noneLine  – the line for a `none` answer
//
// A question or line can be a list of wordings (2026-12-07): js/lines.js picks one, never twice in a row; with
// `inOrder` the basket lines go in order instead. Never "The creature …" as a subject: just the action.
// A little gentle humour lives in the world's reactions (fire, basket); care and rest lines stay sincere.
//
// Short questions, short answers (designer, 2026-12-07). Which objects each weather has says how much the day
// holds: Foggy the fewest (rest, or one tiny thing), Stormy an outlet for the energy, Cloudy the small chores.

const flower = (n) => ({
  id: `flower${n}`,
  kind: 'flower',
  label: `Flower ${n}`,
  intent: 'farewell',
  tap: 'card',
  question: ['Where to?', 'Anywhere calling your name?', 'Where would you wander?'],
  answers: [
    { id: 'coffee', label: 'Coffee', tasks: ['m_cafe'] },
    { id: 'spot', label: 'A favorite spot', tasks: ['m_last_place'] },
    { id: 'meet', label: 'Meet someone', tasks: ['m_meet_someone', 'b_coworkers'] },
  ],
  done: ['Into the basket it goes.', 'One more. The first one seems pleased.', 'Three! Basically a bouquet.'],
  inOrder: true,
  pick: true, // finished: picked and tossed into the basket (js/stage.js tossToBasket), then shown inside it
});

const TWIG = ['A few sparks. The fire stays warm.', 'Crackle. The fire says thanks.', 'The fire perks right up.', 'Sparks. The fire looks pleased.'];
const twig = (n, more = []) => ({
  id: `twig${n}`,
  kind: 'twig',
  label: `Twig ${n}`,
  tap: 'toss',
  small: true,
  done: [...TWIG, ...more], // `more`: a line just for that weather
});

// Stormy's fallen leaves (2026-12-08): like a twig, not a task. One tap (or a swipe up) and it flies onto the rug in
// the hollow (js/stage.js tossToPile); every two make a small leaf bed, which stays in every weather.
const LEAF = ['Onto the bed.', 'One less for the wind to take.', 'Saved for a softer day.', 'Tucked in before the wind notices.', 'The bed gets a little softer.'];
const leaf = (n) => ({
  id: `leaf${n}`,
  kind: 'leaf',
  label: `Fallen leaf ${n}`,
  tap: 'gather',
  small: true,
  done: LEAF,
});

// Foggy's stones (2026-12-08): something for idle hands. Tap a stone (or swipe it up) and it goes on top of the
// little stack in front of the hollow; tap the stack and it tumbles down (js/steps/home.js, js/stage.js stackStone).
// Not a task, no sparkle, no line for each stone; one quiet line once all five stand.
const stone = (n) => ({
  id: `stone${n}`,
  kind: 'stone',
  label: `Stone ${n}`,
  tap: 'stack',
  small: true,
});

// The mailbox: errands (Rainy, Cloudy); on a Stormy day, somewhere to put the energy.
const mailbox = (done) => ({
  id: 'mailbox',
  kind: 'mailbox',
  label: 'Little mailbox',
  intent: 'errand',
  tap: 'card',
  question: ["What's in the mailbox?", "What's waiting in the mailbox?"],
  answers: [
    { id: 'address', label: 'Address change', tasks: ['m_usps'] },
    { id: 'lease', label: 'The lease', tasks: ['m_landlord'] },
    { id: 'keys', label: 'The keys', tasks: ['m_keys'] },
  ],
  done,
});

// The pillow: rest, or hear from someone (Foggy: one tiny thing instead).
const pillow = ({ care, question = ['What would feel good?', 'What sounds nice right now?'], answers, done, restLine }) => ({
  id: 'pillow',
  kind: 'pillow',
  label: 'Pillow',
  tap: 'card',
  care,
  question,
  answers,
  done,
  restLine,
});
const REST = { id: 'rest', label: 'Rest', rest: true };
const HEAR = { id: 'hear', label: 'Hear from someone', tasks: ['m_hear_someone', 'm_far_friend', 'm_family_update'] };

// Cloudy's mushrooms: three clumps by the roots, each a button (config/scenes.js, treeMushrooms).
const mushroom = (n, label) => ({
  id: `mush${n}`,
  kind: 'mushroom',
  label,
  intent: 'errand',
  tap: 'card',
  question: ['What can you gather today?', 'Anything to bring home?', 'What needs picking up?'],
  answers: [
    { id: 'meds', label: 'My prescription', tasks: ['m_meds'] },
    { id: 'groceries', label: 'Groceries', tasks: ['c_groceries'] },
    { id: 'boxes', label: 'Boxes', tasks: ['m_boxes'] },
    { id: 'nothing', label: 'Nothing', none: true },
  ],
  noneLine: ["That's okay. It'll be here.", 'Maybe another day.', "That's fine. Another time."],
  done: ['Into the basket.', 'One more for the basket.', "The basket's getting full."],
  inOrder: true,
  pick: true, // finished: picked and tossed into the basket, like the flowers (2026-12-07)
  fill: 0.4, // smaller than a flower inside the basket (config/scenes.js BASKET_FILL)
});

// Cloudy's windows (2026-12-07): a hollow in the bark; a small chore at home opens it into a window with a light on.
const win = (n, label) => ({
  id: `win${n}`,
  kind: 'window',
  label,
  intent: 'errand',
  tap: 'card',
  question: ['Let a little light in?', 'Make some room?', 'Open things up a little?'],
  answers: [
    { id: 'corner', label: 'Clear a corner', tasks: ['c_corner'] },
    { id: 'laundry', label: 'Laundry', tasks: ['c_laundry'] },
    { id: 'air', label: 'Air out the room', tasks: ['c_air'] },
  ],
  done: ['A window. The light gets in.', 'Another window. Brighter in here.'],
  inOrder: true,
  open: true, // finished: the hollow becomes a window and its light comes on (js/stage.js openWindow)
});

const WARM = ['Warming up by the fire.', 'Scooting closer. Then closer.', 'Settling in closer to the fire.'];
const STRETCH = ['Stretching. One less thing.', 'A big stretch. A small yawn.', 'Stretching every last toe.'];
// After a task is picked: "For today: <task>." and then one of these.
export const READY_LINES = ["Come back when you're ready.", "No rush. It'll keep.", "Whenever you're ready.", 'Take your time with it.', 'Later counts too.', 'Whenever feels right.', 'Today, or a little later.'];
// All three props are hanging (js/steps/home.js plenty()).
export const PLENTY_LINES = ['Three is plenty for now.', "That's plenty for now."];

export const objects = {
  sunny: [
    flower(1),
    flower(2),
    flower(3),
    // no mushroom: Sunny has only flowers, mushrooms grow on Cloudy days (designer, 2026-12-06)
  ],

  // Rainy: twigs, the campfire's tea (small talk), the pillow, the mailbox. The basket isn't a button any more:
  // it shows the flowers and mushrooms gathered today on the other days (designer, 2026-12-07).
  rainy: [
    twig(1),
    twig(2),
    twig(3),
    mailbox(WARM),
    pillow({
      care: ['Rain slows everything down. That’s okay.', 'A soft spot for a soft day.'],
      answers: [REST, HEAR],
      done: WARM,
      restLine: ['Curling up on the pillow. Everything else can wait.', 'Listening to the rain. Nothing to do.'],
    }),
  ],

  // Cloudy: the small, necessary chores. Mushrooms, the mailbox, the pillow (designer, 2026-12-07).
  cloudy: [
    mushroom(1, 'Cream mushrooms'),
    mushroom(2, 'Gray mushrooms'),
    mushroom(3, 'Red mushrooms'),
    win(1, 'Round hollow in the trunk'),
    win(2, 'Arched hollow in the trunk'),
    mailbox(STRETCH),
    pillow({
      care: ['A gray day can be gentle.', 'Quiet days count too.'],
      answers: [REST, HEAR],
      done: STRETCH,
      restLine: ['Curling up on the pillow. Nothing else needs doing.', 'A quiet nap under a gray sky.'],
    }),
  ],

  // Stormy: somewhere to put the energy, and a way to stop. Fallen leaves to gather instead of twigs (2026-12-08):
  // Rainy tends the fire, Stormy tidies what the wind knocked down (decision log, "Rainy 靜、Stormy 動").
  stormy: [
    ...[1, 2, 3, 4, 5].map(leaf), // five: a restless day gets more to do (designer, 2026-12-08)
    {
      ...mailbox(WARM),
      question: 'Put that energy somewhere?',
      answers: [
        { id: 'pack', label: 'Pack a box', tasks: ['s_pack_box'] },
        { id: 'sort', label: 'Sort a pile', tasks: ['s_sort'] },
        { id: 'donate', label: 'Drop off donations', tasks: ['s_donate'] },
      ],
    },
    pillow({
      care: 'What a storm…',
      question: 'What would you like?',
      answers: [REST, { id: 'chat', label: 'Chat with someone', tasks: ['s_chat'] }],
      done: WARM,
      restLine: ['Curling up. The storm can wait.', 'Tucked in while the wind blows.'],
    }),
  ],

  // Foggy: the fewest things. Rest, or one tiny thing; the campfire's tea (small talk).
  foggy: [
    // stones to stack instead of twigs (2026-12-08, designer: "疊石頭" belongs to Foggy): not a task, no sparkle
    ...[1, 2, 3, 4, 5].map(stone),
    pillow({
      care: ['Foggy days are slow days.', 'No need to see far today.'],
      answers: [REST, { id: 'tiny', label: 'One tiny thing', tasks: ['f_one_thing'] }],
      done: WARM,
      restLine: 'Curling up in the fog. That’s enough for today.',
    }),
  ],
};

export const objectsFor = (weather) => objects[weather] ?? [];
