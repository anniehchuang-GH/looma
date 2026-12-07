// Small talk: one caring question from the world (nobody in particular speaks, no voice).
// Opened by tapping the campfire (js/steps/talk.js, 2026-12-06), so only weathers with a fire ask for now;
// Sunny / Cloudy keep their questions here for when they get something to tap (decision log, low priority).
// Pure empathy: it never asks the user to do anything, and it can always be skipped.
// Copy comes from the Looma Task Script sheet (Small talk tab). Reactions are prop ideas, TBD.
// Optional fill-ins ("Where was it?") from the sheet are not built yet.
//
//   weathers – which weathers can ask it
//   kind     – 'empathy'  : only a reaction, nothing is kept
//              'remember' : the answer's `tag` is kept to unlock tasks later
//   question – what the world asks
//   options  – each has a label, the creature's reaction, an optional tag, and an optional `pose`:
//              the creature's picture for the reaction: 'drink' (cup), 'warm' (by the fire), 'stay' (no change;
//              like any pose, it means no line of text)
//              The creature carries its own teacup (on its head), so there's no cup in the scene.

export const smalltalk = [
  {
    id: 'q_sunny_lastday',
    weathers: ['sunny'],
    kind: 'remember',
    question: 'What did you do the last time the weather was this nice?',
    options: [
      { id: 'walk', label: 'A walk', reaction: 'Holds a leaf up like a sunhat.', tag: 'walk' },
      { id: 'coffee', label: 'Somewhere for coffee', reaction: 'Holds a little mug.', tag: 'coffee' },
      { id: 'in', label: 'I stayed in', reaction: 'Hugs a cushion.' },
    ],
  },
  {
    id: 'q_rainy_drink',
    weathers: ['rainy'],
    kind: 'remember',
    question: 'Something warm while it rains?',
    options: [
      // three different kinds of warm (2026-12-07: tea and coffee gave the same picture, so the choice meant nothing)
      { id: 'tea', label: 'Tea', reaction: 'Takes a warm sip of tea by the fire.', tag: 'tea', pose: 'drink' },
      { id: 'fire', label: 'Just the fire', reaction: 'Leans into the fire and melts a little.', pose: 'warm' },
      { id: 'okay', label: "I'm okay", reaction: 'Stays as it is, fur still frizzy.', pose: 'stay' },
    ],
  },
  {
    id: 'q_cloudy_cold',
    weathers: ['cloudy'],
    kind: 'empathy',
    question: 'Is it cold today?',
    options: [
      { id: 'very', label: 'Very', reaction: 'Wraps up in a big leaf.' },
      { id: 'little', label: 'A little', reaction: 'Holds a warm cup.' },
      { id: 'no', label: 'Not really', reaction: 'Stays just as it is.' },
    ],
  },
  {
    id: 'q_stormy_bother',
    weathers: ['stormy'],
    kind: 'empathy',
    question: "What's bothering you most?",
    options: [
      { id: 'toomuch', label: 'Too much at once', reaction: 'Holds a big leaf against the wind.' },
      { id: 'someone', label: 'Someone or something', reaction: 'Sits down beside you.' },
      { id: 'rather', label: 'Rather not say', reaction: 'Nods, and scoots a little closer.' },
    ],
  },
  {
    id: 'q_foggy_wrapped',
    weathers: ['foggy'],
    kind: 'remember',
    question: 'Stay wrapped up?',
    options: [
      { id: 'yes', label: 'Yes, please', reaction: 'Stays curled up, cup tipped over one eye.', pose: 'stay' },
      { id: 'tea', label: 'Tea first', reaction: 'Takes a warm sip of tea.', tag: 'tea', pose: 'drink' },
      { id: 'okay', label: "I'm okay", reaction: 'Stays as it is.', pose: 'stay' },
    ],
  },
];
