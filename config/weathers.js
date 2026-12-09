// Weathers shown in "How are you feeling today?", in this order (designer's choice):
// Sunny → Cloudy → Rainy → Stormy → Foggy. Foggy sits last, full width, as the
// "not sure" option — its ambiguity is the point.
// All five are shown and animated; only the ones with `ready: true` go on to the main loop.
// The rest lead to a "still being built" screen. Flip `ready` when a weather is built.
//
//   id     – internal name, used by the other config files
//   label  – button text
//   line   – the plain-language line under the label (TEMP copy)
//   ready  – true = continues to small talk and tasks this weekend
//   scene  – which scene it lives in (see the five layers in the decision log)
//   sky    – placeholder background color until real art arrives
//   effect – full-screen weather animation (see js/particles.js)
//   cloudStyle – Cloudy only: 'painted' (soft, like the photo reference) or 'paper' (cut-paper clouds)
//   blend  – optional: how the near layer mixes with what's under it ('screen' = adds light, for sun)
//   ground – which version of the grass slopes this weather uses (2026-12-06, wet ground): 'wet' (Rainy),
//            'storm' (Stormy, darker and wetter), 'damp' (Foggy); none = the dry pictures. The versions are
//            separate pictures (assets/props/*_wet.webp …), made in test-wet.html — never a live filter.
//            The rain landing on the ground and the tree is in js/groundrain.js (values: config/wetground.js).
//   dim    – how much the whole screen darkens, 0 (Sunny) → brighter to darker:
//            Sunny < Cloudy < Rainy < Stormy; Foggy barely (a calm rest day, not a heavy one)
//   wind   – how the grass cutouts with `sway` move (only some sway; see config/scenes.js):
//            amp – degrees each way · period – seconds per sway · lean – steady tilt (− = left, the way
//            the rain slants)
//   gust   – the shared gust (js/gust.js, 2026-12-08): every so often one gust blows through from the right and the
//            leaves, grass, hanging clouds, clothesline props and canopy all answer it together.
//            every – seconds between gusts [min, max] · strength – 0–1, how hard the clouds, props and canopy are
//            pushed · grass – degrees the grass leans as it passes · leaves – how many leaves it carries [min, max]
//            · dur – seconds a leaf takes to cross the screen · drop – how far it sinks on the way (share of the
//            screen's height) · spin – degrees it turns on the way · petals – chance a leaf is a petal instead
//            · height – where across the screen's height the leaves fly [from, to] (default: the upper part, above the
//            things you can tap; Foggy: low, below the fire) · flutter – how much they bob (1 = default)
//            Rainy is the still one (sad, but still here), Stormy the restless one (decision log, "Rainy 靜、Stormy 動").

export const weathers = [
  {
    id: 'sunny',
    label: 'Sunny',
    line: 'ready to move',
    ready: true,
    scene: 'outside',     // layer 4 (2026-12-09: every weather spends the day outside the hollow; was the meadow)
    sky: '#3a7fcf',
    effect: 'sun',
    blend: 'screen',
    dim: 0,
    wind: { amp: 1.6, period: 3.6, lean: 0 },     // a light breeze
    gust: { every: [9, 16], strength: 0.55, grass: 1.4, leaves: [1, 2], dur: [5.5, 7.5], drop: [0.05, 0.15], spin: 260, petals: 0.35 },
  },
  {
    id: 'cloudy',
    label: 'Cloudy',
    line: 'calm, a little tired',
    ready: true, // opened 2026-12-07 (objects in config/objects.js)
    scene: 'outside',     // layer 4 (2026-12-09; was the big tree)
    sky: '#b4d3ee',
    effect: 'clouds',
    cloudStyle: 'painted',
    dim: 0.04,
    wind: { amp: 1, period: 4.4, lean: 0 },
    gust: { every: [10, 18], strength: 0.45, grass: 1.1, leaves: [1, 2], dur: [6, 8], drop: [0.06, 0.16], spin: 220 },
  },
  {
    id: 'rainy',
    label: 'Rainy',
    line: 'sad, but still here',
    ready: true,
    scene: 'outside',     // layer 4
    sky: '#4a5b6b',
    effect: 'rain',
    dim: 0.09, // (2026-12-09, designer: too grey-black) was 0.13; still darker than Cloudy, lighter than Stormy
    ground: 'wet',
    wind: { amp: 0.9, period: 5.2, lean: -0.6 }, // slower, a little weighed down
    gust: { every: [10, 20], strength: 0.25, grass: 0.5, leaves: [0, 1], dur: [6, 8], drop: [0.22, 0.32], spin: 120 },
  },
  {
    id: 'stormy',
    label: 'Stormy',
    line: 'restless, a lot going on inside',
    ready: true, // opened 2026-12-07 (objects in config/objects.js)
    scene: 'outside',     // layer 4 for now
    sky: '#3b3540',
    effect: 'storm',
    dim: 0.2,
    ground: 'storm',
    wind: { amp: 2.2, period: 1.7, lean: -2.4 }, // leans with the rain
    gust: { every: [5, 9], strength: 1, grass: 3, leaves: [2, 3], dur: [2.4, 3.4], drop: [0.04, 0.14], spin: 540 },
  },
  {
    id: 'foggy',
    label: 'Foggy',
    line: 'heavy, hard to know where to start',
    ready: true, // opened 2026-12-07 (objects in config/objects.js)
    scene: 'outside',     // layer 4 this weekend (inside the hollow comes later)
    sky: '#e2d0c2',
    effect: 'fog',
    dim: 0.03,
    ground: 'damp',
    wind: { amp: 0.3, period: 6.5, lean: 0 },     // almost still
    gust: { every: [7, 14], strength: 0.1, grass: 0.3, leaves: [1, 2], dur: [7, 10], drop: [0, 0.03], spin: 90, height: [0.82, 0.93], flutter: 0.35 }, // weak puffs; the leaves skim low, below the fire (heavy with damp)
  },
];
