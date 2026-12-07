// "What's on your mind?" — answers differ by weather.
// Each answer quietly points to a kind of task (`intent`), so the user never has to
// pick a category like "farewell" or "errand" themselves.
// TEMP copy — to be rewritten by the designer.
//
//   weathers – which weathers show this answer
//   label    – what the user taps
//   intent   – the task type it leads to: 'farewell' | 'errand' | 'recharge'

export const intents = [
  // Sunny
  { id: 'sunny_places', weathers: ['sunny'], label: 'Places I want to see again', intent: 'farewell' },
  { id: 'sunny_moving', weathers: ['sunny'], label: 'Getting things moving', intent: 'errand' },

  // Rainy
  { id: 'rainy_place', weathers: ['rainy'], label: 'This place, and leaving it', intent: 'farewell' },
  { id: 'rainy_list', weathers: ['rainy'], label: 'Everything still left to do', intent: 'errand' },

  // Not built yet past this question — answers are here so all weathers get three questions.
  // Cloudy
  { id: 'cloudy_boring', weathers: ['cloudy'], label: 'The boring stuff that still needs doing', intent: 'errand' },
  { id: 'cloudy_me', weathers: ['cloudy'], label: 'Something small, just for me', intent: 'recharge' },

  // Stormy
  { id: 'stormy_all', weathers: ['stormy'], label: 'Everything, all at once', intent: 'errand' },
  { id: 'stormy_out', weathers: ['stormy'], label: 'I need to get it out somehow', intent: 'errand' },

  // Foggy
  { id: 'foggy_leaving', weathers: ['foggy'], label: 'Leaving, mostly', intent: 'farewell' },
  { id: 'foggy_nothing', weathers: ['foggy'], label: "Nothing I can name", intent: 'recharge' },
];
