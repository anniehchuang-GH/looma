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
//              the creature's picture for the reaction: 'drink' (cup), 'warm' (by the fire), 'watch' (looks up and
//              off, idle_watch), 'stay' (no change; like any pose, it means no line of text)
//              Rule (2026-12-08, voice-guide §2): a pose means no line; no pose means `reaction` is the world's
//              short reply about what the user named, never an action the picture doesn't show.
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
      { id: 'a_walk', label: 'A walk', reaction: 'Holds a leaf up like a sunhat.', tags: ['out'] },
      { id: 'somewhere_for_co', label: 'Somewhere for coffee', reaction: 'Coffee on a nice day. Hard to beat.', tags: ['out'] },
      { id: 'i_stayed_in', label: 'I stayed in', reaction: 'Hugs a cushion.', tags: ['home'] },
      { id: 'can_t_remember', label: "Can't remember", reaction: 'Tilts its head, trying to remember.' },
    ],
  },
  {
    id: 'q_cloudy_cold',
    spot: 'cloud',
    weathers: ['cloudy'],
    kind: 'empathy',
    question: 'Is it cold today?',
    options: [
      { id: 'very', label: 'Very', reaction: 'Wraps up in a big leaf.' },
      { id: 'a_little', label: 'A little', reaction: 'Holds a warm cup.' },
      { id: 'not_really', label: 'Not really', reaction: 'Stays just as it is.' },
    ],
  },
  {
    id: 'q_cloudy_out',
    spot: 'cloud',
    weathers: ['cloudy'],
    kind: 'remember',
    question: 'A gray day for going out?',
    options: [
      { id: 'a_little_sure', label: 'A little, sure', reaction: 'Stretches, then stands.', tags: ['out'] },
      { id: 'better_inside', label: 'Better inside', reaction: 'Settles back into the grass.', tags: ['home'] },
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
      { id: 'someone_yes', label: 'Someone, yes', reaction: 'Points up at a cloud.', tags: ['people'] },
      { id: 'just_me_today', label: 'Just me today', reaction: 'Looks up at the sky a while.', tags: ['alone'], pose: 'watch' },
      { id: 'not_sure', label: 'Not sure', reaction: 'Keeps watching the clouds.' },
    ],
  },
  {
    id: 'q_sunny_season',
    spot: 'cloud',
    weathers: ['sunny', 'cloudy'],
    kind: 'remember',
    question: "What's your favorite season here?",
    options: [
      { id: 'fall', label: 'Fall', reaction: 'Holds a red leaf.', tag: 'fall' },
      { id: 'spring', label: 'Spring', reaction: 'Holds a blossom.', tag: 'spring' },
      { id: 'another_one', label: 'Another one', reaction: 'Holds a sun or a snowflake.' },
      { id: 'no_favorite', label: 'No favorite', reaction: 'Holds up a plain green leaf.' },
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
      { id: 'too_much_at_once', label: 'Too much at once', reaction: 'Holds a big leaf against the wind.' },
      { id: 'someone_or_somet', label: 'Someone or something', reaction: 'Sits down beside you.' },
      { id: 'rather_not_say', label: 'Rather not say', reaction: 'Nods, and scoots a little closer.' },
    ],
  },
  {
    id: 'q_foggy_wrapped',
    spot: 'fire',
    weathers: ['foggy'],
    kind: 'remember',
    question: 'Stay wrapped up?',
    options: [
      { id: 'yes_please', label: 'Yes, please', reaction: 'Stays curled up, cup tipped over one eye.', pose: 'stay' },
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
      { id: 'to_feel_differen', label: 'To feel different', reaction: 'Puts the broom down and sits.' },
      { id: 'to_get_something', label: 'To get something done', reaction: 'Picks up the broom.' },
      { id: 'nothing', label: 'Nothing.', reaction: 'Sits down beside you.' },
    ],
  },
  {
    id: 'q_on_mind',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: "What's taking up the most room in your head?",
    options: [
      { id: 'things_to_do', label: 'Things to do', reaction: 'Pulls out a tiny notebook.', tags: ['todo'] },
      { id: 'what_comes_next', label: 'What comes next', reaction: 'Looks off toward the hills.', tags: ['next'], pose: 'watch' },
      { id: 'saying_goodbye', label: 'Saying goodbye', reaction: 'Holds the cup a little closer.', tags: ['goodbye'] },
      { id: 'rather_not_say', label: 'Rather not say', reaction: 'Nods, and stays close.' },
    ],
  },
  {
    id: 'q_lighter',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: 'What would make today a little lighter?',
    options: [
      { id: 'crossing_one_thi', label: 'Crossing one thing off', reaction: 'Sets the cup down, ready.', tags: ['small_task'] },
      { id: 'a_break', label: 'A break', reaction: 'Flops over, very on board.', tags: ['unwind'] },
      { id: 'some_company', label: 'Some company', reaction: 'Scoots over to make room.', tags: ['company'] },
      { id: 'not_sure', label: 'Not sure', reaction: 'Sits a while, watching the fire.' },
    ],
  },
  {
    id: 'q_fire_who',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: "Who'd you want by this fire?",
    options: [
      { id: 'just_me', label: 'Just me', reaction: 'Pulls the cup in close.', tags: ['alone'] },
      { id: 'someone_i_miss', label: 'Someone I miss', reaction: 'Leaves a little room on the stump.', tags: ['people'] },
      { id: 'a_whole_crowd', label: 'A whole crowd', reaction: 'Looks around, picturing everyone.', tags: ['people'] },
      { id: 'not_sure', label: 'Not sure', reaction: 'Watches the sparks for a while.' },
    ],
  },
  {
    id: 'q_fire_boots',
    spot: 'fire',
    weathers: ['stormy', 'rainy', 'foggy'],
    kind: 'remember',
    question: 'Blanket or boots today?',
    options: [
      { id: 'blanket', label: 'Blanket', reaction: 'Burrows under a big leaf.', tags: ['home'] },
      { id: 'boots', label: 'Boots', reaction: 'Hops up, ready to go.', tags: ['out'] },
      { id: 'both_eventually', label: 'Both, eventually', reaction: 'Keeps one foot under the leaf.' },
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
      { id: 'a_place_to_see', label: 'A place to see', reaction: 'Unrolls a tiny map.', tags: ['out'] },
      { id: 'something_to_eat', label: 'Something to eat', reaction: 'Sticks out the tip of its tongue.', tags: ['out'] },
      { id: 'nothing_comes_to', label: 'Nothing comes to mind', reaction: 'Rolls the map back up.' },
    ],
  },
  {
    id: 'q_canopy_air',
    spot: 'crown',
    weathers: ['stormy', 'rainy'],
    kind: 'remember',
    question: 'Where do you go when you need air?',
    options: [
      { id: 'anywhere_outside', label: 'Anywhere outside', reaction: 'Takes a big breath.', tags: ['out'] },
      { id: 'a_friend_s_place', label: "A friend's place", reaction: 'Picks up the cup, ready to go.', tags: ['out', 'people'] },
      { id: 'my_own_corner', label: 'My own corner', reaction: 'Curls up in a corner.', tags: ['home', 'alone'] },
      { id: 'not_sure', label: 'Not sure', reaction: 'Shrugs, cup wobbling.' },
    ],
  },
];
