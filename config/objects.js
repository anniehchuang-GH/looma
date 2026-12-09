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
//               `tasks` is a list (every chapter) or { any, moving, job, lot }: an answer shows only when the chapters
//               picked in the opening give it a task (2026-12-08). At most three show at once, taking turns from
//               visit to visit; the way out (rest / none) always shows (js/options.js).
//               `tags` (optional): small talk tags that make the answer more likely to show (never required).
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
    { id: 'coffee', label: 'Coffee', tags: ['out'], tasks: { moving: ['m_cafe'], job: ['j_coffee_chat'], lot: ['m_new_cafe'] } },
    { id: 'spot', label: 'A favorite spot', tags: ['out', 'goodbye'], tasks: { moving: ['m_last_place'], job: ['j_weekday_place'], lot: ['m_coffee_walk'] } },
    { id: 'meet', label: 'Meet someone', tags: ['people', 'company'], tasks: { moving: ['m_meet_someone', 'b_coworkers'], job: ['j_daytime_friend', 'j_old_classmate', 'b_coworkers'], lot: ['j_daytime_friend', 'l_offload'] } },
    { id: 'errand', label: 'An errand', tags: ['out', 'todo'], tasks: { moving: ['m_donate', 'm_thrift_test'], lot: ['l_errand', 'l_appointment'] } },
    // more places to go (2026-12-08: the same three answers every time got tiring)
    { id: 'new', label: 'Somewhere new', tags: ['out'], tasks: { moving: ['m_always_meant'], job: ['j_class'], lot: ['j_class'] } },
    { id: 'help', label: 'Help out somewhere', tags: ['out', 'people'], tasks: ['j_volunteer'] },
    { id: 'meal', label: 'A meal out', tags: ['out', 'goodbye'], tasks: { moving: ['m_restaurant'] } },
    { id: 'goodbye', label: 'Say goodbye', tags: ['goodbye', 'people'], tasks: { moving: ['m_neighbor'] } },
    { id: 'event', label: 'An event', tags: ['out', 'people', 'next'], tasks: { job: ['j_meetup', 'j_workshop'] } },
    { id: 'work', label: 'A place to work from', tags: ['out'], tasks: { job: ['j_cowork'] } },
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

// The mailbox: errands, and something to find out (Rainy, Cloudy); on a Stormy day, somewhere to put the energy.
// Something to find out lives here too (2026-12-08): a question you haven't untangled is one more letter waiting.
// `mail`: Cloudy only (sorting the mail is a chore at home, not a Rainy day's job).
const mailbox = (done, { mail = false } = {}) => ({
  id: 'mailbox',
  kind: 'mailbox',
  label: 'Little mailbox',
  intent: 'errand',
  tap: 'card',
  question: ["What's in the mailbox?", "What's waiting in the mailbox?"],
  answers: [
    { id: 'address', label: 'Address change', tags: ['todo'], tasks: { moving: ['m_usps', 'm_bank_address'] } },
    { id: 'lease', label: 'The lease', tags: ['todo'], tasks: { moving: ['m_landlord', 'm_move_out_date'] } },
    { id: 'keys', label: 'The keys', tags: ['todo'], tasks: { moving: ['m_keys', 'm_spare_keys'] } },
    { id: 'deposit', label: 'The deposit', tags: ['todo'], tasks: { moving: ['m_deposit', 'm_walkthrough'] } },
    { id: 'email', label: 'An email to answer', tags: ['todo'], tasks: { job: ['j_reply'], lot: ['l_email'] } },
    { id: 'application', label: 'An application', tags: ['todo'], tasks: { job: ['j_follow_up', 'j_status'] } },
    { id: 'resume', label: 'Your résumé', tags: ['todo'], tasks: { job: ['j_resume', 'j_tailor'] } },
    { id: 'bill', label: 'A bill', tags: ['todo'], tasks: { lot: ['l_bill'] } },
    ...(mail ? [{ id: 'mail', label: 'The mail', tags: ['todo'], tasks: { lot: ['l_mail'] } }] : []),
    {
      id: 'findout',
      label: 'Something to find out',
      tags: ['next'],
      tasks: {
        moving: ['m_clarify_ship', 'm_clarify_keep', 'b_clarify_doc', 'b_clarify_insurance'],
        job: ['j_clarify_where', 'j_clarify_skills', 'j_clarify_day', 'j_benefits'],
        lot: ['l_deadline'],
      },
    },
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
const HEAR = { id: 'hear', label: 'Hear from someone', tags: ['people', 'company'], tasks: ['m_hear_someone', 'm_far_friend', 'm_family_update', 'l_tell'] };
// Something easy (2026-12-08): unwinding lives only under an answer whose name says it isn't a to-do (Task Script,
// Voice & rules: "Unproductive tasks are opt-in"). It hangs on the line like any promise: a gift to yourself.
const EASY = (tasks) => ({ id: 'easy', label: 'Something easy', tags: ['unwind', 'home'], tasks });

// Cloudy's mushrooms: three clumps by the roots, each a button (config/scenes.js, treeMushrooms).
const mushroom = (n, label) => ({
  id: `mush${n}`,
  kind: 'mushroom',
  label,
  intent: 'errand',
  tap: 'card',
  question: ['What can you gather today?', 'Anything to bring home?', 'What needs picking up?'],
  answers: [
    { id: 'meds', label: 'My prescription', tags: ['out'], tasks: { moving: ['m_meds'] } },
    { id: 'groceries', label: 'Groceries', tags: ['out'], tasks: ['c_groceries'] },
    { id: 'boxes', label: 'Boxes', tags: ['out'], tasks: { moving: ['m_boxes'] } },
    { id: 'contacts', label: 'Contacts', tags: ['todo'], tasks: { job: ['j_contacts'] } },
    { id: 'roles', label: 'Roles to save', tags: ['todo', 'next'], tasks: { job: ['j_save_roles'] } },
    { id: 'book', label: 'Something to book', tags: ['todo'], tasks: { lot: ['l_appointment'] } },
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
    // more small chores at home (2026-12-08)
    { id: 'dishes', label: 'The dishes', tasks: ['l_sink'] },
    { id: 'sheets', label: 'Fresh sheets', tags: ['unwind'], tasks: ['c_sheets'] },
    { id: 'desk', label: 'A spot to work', tags: ['next'], tasks: ['c_desk'] },
    { id: 'pack', label: 'Pack a little', tags: ['todo'], tasks: { moving: ['m_pack', 'm_label'] } },
    { id: 'clothes', label: 'Sort some clothes', tags: ['todo'], tasks: { moving: ['m_sort_thrift'] } },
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
    // the pillow on Sunny too (designer, 2026-12-09): a good day can still be a resting day; the pillow already sits on
    // layer 4 in every weather, it only needed its button here
    pillow({
      care: ["A bright day doesn't have to be a busy one.", 'Good days can be easy days too.'],
      answers: [REST, HEAR, EASY(['b_walk', 'b_music', 'b_cook', 'j_hobby_back', 'j_idea', 'j_make'])],
      done: ['Stretching out in the sun.', 'A long, warm stretch.', 'Rolling over to warm the other side.'],
      restLine: ['A nap in a patch of sun. Everything else can wait.', 'Stretched out in the sun. Nothing else needs doing.'],
    }),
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
      answers: [REST, HEAR, EASY(['b_movie', 'b_bath', 'b_tea', 'b_music', 'b_cook'])],
      done: WARM,
      restLine: ['Curling up on the pillow. Everything else can wait.', 'Listening to the rain. Nothing to do.'],
    }),
  ],

  // Cloudy: the small, necessary chores. Mushrooms, the mailbox, the pillow (designer, 2026-12-07).
  cloudy: [
    mushroom(1, 'Cream mushrooms'),
    mushroom(2, 'Gray mushrooms'),
    mushroom(3, 'Red mushrooms'),
    // (2026-12-09) the round hollow is the weather window now (config/scenes.js weatherWindow): one window for Cloudy
    win(2, 'Arched hollow in the trunk'),
    mailbox(STRETCH, { mail: true }),
    pillow({
      care: ['A gray day can be gentle.', 'Quiet days count too.'],
      answers: [REST, HEAR, EASY(['b_music', 'b_cook', 'b_walk', 'j_read', 'j_hobby_back', 'j_slow_morning'])],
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
        { id: 'pack', label: 'Pack a box', tasks: { moving: ['s_pack_box', 'm_wrap'] } },
        { id: 'sort', label: 'Sort a pile', tasks: { moving: ['s_sort'], lot: ['s_sort', 'l_bag'] } },
        { id: 'donate', label: 'Drop off donations', tags: ['out'], tasks: { moving: ['s_donate', 'm_free_pile'] } },
        { id: 'inbox', label: 'Clear the inbox', tasks: { job: ['j_inbox', 'j_bookmarks'] } },
        { id: 'practice', label: 'Practice out loud', tasks: { job: ['j_practice', 'j_story'] } },
        { id: 'surface', label: 'Clear a surface', tasks: { lot: ['l_surface'] } },
        { id: 'dishes', label: 'The dishes', tasks: { lot: ['l_sink'] } },
        { id: 'trash', label: 'Take out the trash', tasks: { lot: ['l_trash'] } },
      ],
    },
    pillow({
      care: 'What a storm…',
      question: 'What would you like?',
      answers: [REST, { id: 'chat', label: 'Chat with someone', tags: ['people', 'company'], tasks: ['s_chat'] }, EASY(['b_music', 'b_walk', 'b_stretch', 'j_idea', 'j_make'])],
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
      answers: [
        REST,
        { id: 'tiny', label: 'One tiny thing', tags: ['small_task'], tasks: { moving: ['f_one_thing'], job: ['j_one_posting', 'j_one_name'], lot: ['l_put_back', 'f_one_trash', 'l_loudest'] } },
        EASY(['b_movie', 'b_bath', 'b_tea', 'b_stretch']),
      ],
      done: WARM,
      restLine: 'Curling up in the fog. That’s enough for today.',
    }),
  ],
};

export const objectsFor = (weather) => objects[weather] ?? [];
