// Small talk: one caring question from the world (nobody in particular speaks, no voice).
// Opened by tapping something that moves by itself (js/steps/talk.js): the campfire, the sheltering branch or a
// hanging cloud (2026-12-08; before that, the campfire alone).
// Pure empathy: it never asks the user to do anything, and it can always be skipped.
// Copy comes from the Looma Task Script sheet (Small talk tab, 2026-12-08: all rows that aren't cut). Reactions are
// prop ideas, TBD. The sheet's Notes say which spot asks each one; poses are the game's own (the sheet has none).
// Optional fill-ins ("Where was it?") from the sheet are not built yet.
//
//   spot     – where it's asked (2026-12-08, interaction-guide §6): 'fire' (campfire), 'crown' (the sheltering branch),
//              'cloud' (a hanging cloud). Left out = 'fire'. Several per spot take turns: the first not asked today.
//   weathers – which weathers can ask it
//   kind     – 'empathy'  : only a reaction, nothing is kept
//              'remember' : the answer's `tag` is kept to unlock tasks later
//   question – what the world asks
//   options  – each has a label, the creature's reaction, an optional tag, optional signal `tags` (a list:
//              out/home, people/alone, todo/next/goodbye, small_task/unwind/company; they only reorder what's
//              offered, never hide anything), and an optional `pose`:
//              the creature's picture for the reaction (2026-12-08, creature-guide §5 "Small talk answers"):
//                'drink' (cup), 'warm' (by the fire), 'stay' (no change), 'watch' (idle_watch), 'flop' (idle_flop),
//                'sprawl' (sunbathe, cup over its face), 'daydream', 'listen', 'leaf', 'stretch' (things to get done),
//                'stretch_bag' (going out: the bag on; 2026-12-08, the same as for a chosen task, js/creature.js);
//                'gust_fall' / 'gust_spring' / 'gust_winter': a gust carries that season's leaves (js/gust.js).
//              A pose means no line of text. A pose that can't show (not drawn yet, the creature off the screen,
//              Reduce motion for a gust) falls back to showing `reaction` as the line.
//              Rule (voice-guide §2): no pose means `reaction` is the world's short reply about what the user
//              named, never an action the picture doesn't show. Screen readers always hear `reaction`.
//              The creature carries its own teacup (on its head), so there's no cup in the scene.

export const smalltalk = [
  // ---- hanging clouds (Sunny, Cloudy) ----
  {
    id: 'q_sunny_lastday',
    spot: 'cloud',
    weathers: ['sunny'],
    kind: 'remember',
    question: 'What did you do the last time the weather was this nice?',
    options: [
      { id: 'a_walk', label: 'A walk', reaction: 'A big stretch. Bag on, ready to go.', tags: ['out'], pose: 'stretch_bag' },
      { id: 'somewhere_for_co', label: 'Somewhere for coffee', reaction: 'Sipping something warm in the grass.', tags: ['out'], pose: 'drink' },
      { id: 'i_stayed_in', label: 'I stayed in', reaction: 'Curled up under a big leaf.', tags: ['home'], pose: 'leaf' },
      { id: 'can_t_remember', label: "Can't remember", reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  {
    id: 'q_cloudy_cold',
    spot: 'cloud',
    weathers: ['cloudy'],
    kind: 'empathy',
    question: 'Is it cold today?',
    options: [
      { id: 'very', label: 'Very', reaction: 'Curled up under a big leaf.', pose: 'leaf' },
      { id: 'a_little', label: 'A little', reaction: 'Sipping something warm.', pose: 'drink' },
      { id: 'not_really', label: 'Not really', reaction: 'Just a gray one, then.'  },
    ],
  },
  {
    id: 'q_cloudy_out',
    spot: 'cloud',
    weathers: ['cloudy'],
    kind: 'remember',
    question: 'A gray day for going out?',
    options: [
      { id: 'a_little_sure', label: 'A little, sure', reaction: 'A big stretch. Bag on, ready to go.', tags: ['out'], pose: 'stretch_bag' },
      { id: 'better_inside', label: 'Better inside', reaction: 'Curled up under a big leaf.', tags: ['home'], pose: 'leaf' },
      { id: 'we_ll_see', label: "We'll see", reaction: 'Glances up at the clouds.', pose: 'watch' },
    ],
  },
  {
    id: 'q_sky_share',
    spot: 'cloud',
    weathers: ['sunny', 'cloudy'],
    kind: 'remember',
    question: "Someone you'd share this sky with?",
    options: [
      { id: 'someone_yes', label: 'Someone, yes', reaction: 'Settling in. No rush.', tags: ['people'], pose: 'listen' },
      { id: 'just_me_today', label: 'Just me today', reaction: 'Looks up at the sky a while.', tags: ['alone'], pose: 'watch' },
      { id: 'not_sure', label: 'Not sure', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  {
    id: 'q_sunny_season',
    spot: 'cloud',
    weathers: ['sunny', 'cloudy'],
    kind: 'remember',
    question: "What's your favorite season here?",
    options: [
      { id: 'fall', label: 'Fall', reaction: 'A gust of red leaves.', tag: 'fall', pose: 'gust_fall' },
      { id: 'spring', label: 'Spring', reaction: 'A gust of petals.', tag: 'spring', pose: 'gust_spring' },
      { id: 'another_one', label: 'Another one', reaction: 'A flurry of snowflakes.', pose: 'gust_winter' },
      { id: 'no_favorite', label: 'No favorite', reaction: 'Sprawled out, cup over its face. Any season will do.', pose: 'sprawl' },
    ],
  },
  // ---- the campfire (Rainy, Stormy, Foggy) ----
  {
    id: 'q_rainy_drink',
    spot: 'fire',
    weathers: ['rainy'],
    kind: 'remember',
    question: 'Something warm while it rains?',
    options: [
      { id: 'tea', label: 'Tea', reaction: 'Takes a warm sip of tea by the fire.', tag: 'tea', pose: 'drink' },
      { id: 'just_the_fire', label: 'Just the fire', reaction: 'Leans into the fire and melts a little.', pose: 'warm' },
      { id: 'i_m_okay', label: "I'm okay", reaction: 'Stays as it is, fur still frizzy.', pose: 'stay' },
    ],
  },
  {
    id: 'q_stormy_bother',
    spot: 'fire',
    weathers: ['stormy'],
    kind: 'empathy',
    question: "What's bothering you most?",
    options: [
      { id: 'too_much_at_once', label: 'Too much at once', reaction: "That's a lot for one day."  },
      { id: 'someone_or_somet', label: 'Someone or something', reaction: 'Settling in. No rush.', pose: 'listen' },
      { id: 'rather_not_say', label: 'Rather not say', reaction: "That's okay. It can stay unsaid."  },
    ],
  },
  {
    id: 'q_foggy_wrapped',
    spot: 'fire',
    weathers: ['foggy'],
    kind: 'remember',
    question: 'Stay wrapped up?',
    options: [
      { id: 'yes_please', label: 'Yes, please', reaction: 'Curled up under a big leaf.', pose: 'leaf' },
      { id: 'tea_first', label: 'Tea first', reaction: 'Takes a warm sip of tea.', tag: 'tea', pose: 'drink' },
      { id: 'i_m_okay', label: "I'm okay", reaction: 'Stays as it is.', pose: 'stay' },
    ],
  },
  {
    id: 'q_stormy_want',
    spot: 'fire',
    weathers: ['stormy'],
    kind: 'empathy',
    question: 'What do you want most right now?',
    options: [
      { id: 'to_feel_differen', label: 'To feel different', reaction: 'Settling in. No rush.', pose: 'listen' },
      { id: 'to_get_something', label: 'To get something done', reaction: 'A big stretch, ready to start.', pose: 'stretch' },
      { id: 'nothing', label: 'Nothing.', reaction: "That's okay. Nothing it is."  },
    ],
  },
  {
    id: 'q_on_mind',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: "What's taking up the most room in your head?",
    options: [
      { id: 'things_to_do', label: 'Things to do', reaction: 'A big stretch, ready to start.', tags: ['todo'], pose: 'stretch' },
      { id: 'what_comes_next', label: 'What comes next', reaction: 'Looks off toward the hills.', tags: ['next'], pose: 'watch' },
      { id: 'saying_goodbye', label: 'Saying goodbye', reaction: 'Settling in. No rush.', tags: ['goodbye'], pose: 'listen' },
      { id: 'rather_not_say', label: 'Rather not say', reaction: "That's okay. No need to say."  },
    ],
  },
  {
    id: 'q_lighter',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: 'What would make today a little lighter?',
    options: [
      { id: 'crossing_one_thi', label: 'Crossing one thing off', reaction: 'A big stretch, ready to start.', tags: ['small_task'], pose: 'stretch' },
      { id: 'a_break', label: 'A break', reaction: 'Flops over, very on board.', tags: ['unwind'], pose: 'flop' },
      { id: 'some_company', label: 'Some company', reaction: 'Settling in. No rush.', tags: ['company'], pose: 'listen' },
      { id: 'not_sure', label: 'Not sure', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  {
    id: 'q_fire_who',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: "Who'd you want by this fire?",
    options: [
      { id: 'just_me', label: 'Just me', reaction: 'Curled up under a big leaf.', tags: ['alone'], pose: 'leaf' },
      { id: 'someone_i_miss', label: 'Someone I miss', reaction: 'Settling in. No rush.', tags: ['people'], pose: 'listen' },
      { id: 'not_sure', label: 'Not sure', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  {
    id: 'q_fire_boots',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: 'Blanket or boots today?',
    options: [
      { id: 'blanket', label: 'Blanket', reaction: 'Curled up under a big leaf.', tags: ['home'], pose: 'leaf' },
      { id: 'boots', label: 'Boots', reaction: 'A big stretch. Bag on, ready to go.', tags: ['out'], pose: 'stretch_bag' },
      { id: 'both_eventually', label: 'Both, eventually', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  // ---- the sheltering branch (Rainy, Stormy) ----
  {
    id: 'q_canopy_try',
    spot: 'crown',
    weathers: ['stormy', 'rainy'],
    kind: 'remember',
    question: 'Something you always meant to try here?',
    options: [
      { id: 'a_place_to_see', label: 'A place to see', reaction: 'A big stretch. Bag on, ready to go.', tags: ['out'], pose: 'stretch_bag' },
      { id: 'something_to_eat', label: 'Something to eat', reaction: 'Good food is worth the trip.', tags: ['out']  },
      { id: 'nothing_comes_to', label: 'Nothing comes to mind', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
  {
    id: 'q_canopy_air',
    spot: 'crown',
    weathers: ['stormy', 'rainy'],
    kind: 'remember',
    question: 'Where do you go when you need air?',
    options: [
      { id: 'anywhere_outside', label: 'Anywhere outside', reaction: 'A big stretch. Bag on, ready to go.', tags: ['out'], pose: 'stretch_bag' },
      { id: 'a_friend_s_place', label: "A friend's place", reaction: 'Settling in. No rush.', tags: ['out', 'people'], pose: 'listen' },
      { id: 'my_own_corner', label: 'My own corner', reaction: 'Curled up under a big leaf.', tags: ['home', 'alone'], pose: 'leaf' },
      { id: 'not_sure', label: 'Not sure', reaction: 'Lying back, watching the sky, thinking it over.', pose: 'daydream' },
    ],
  },
];
