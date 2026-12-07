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
//            the rain slants) · gust – extra lean of a gust passing through every few seconds (Stormy)

export const weathers = [
  {
    id: 'sunny',
    label: 'Sunny',
    line: 'ready to move',
    ready: true,
    scene: 'meadow',      // layer 2
    sky: '#3a7fcf',
    effect: 'sun',
    blend: 'screen',
    dim: 0,
    wind: { amp: 1.6, period: 3.6, lean: 0, gust: 0 },     // a light breeze
  },
  {
    id: 'cloudy',
    label: 'Cloudy',
    line: 'calm, a little tired',
    ready: true, // opened 2026-12-07 (objects in config/objects.js)
    scene: 'tree',        // layer 3
    sky: '#b4d3ee',
    effect: 'clouds',
    cloudStyle: 'painted',
    dim: 0.04,
    wind: { amp: 1, period: 4.4, lean: 0, gust: 0 },
  },
  {
    id: 'rainy',
    label: 'Rainy',
    line: 'sad, but still here',
    ready: true,
    scene: 'outside',     // layer 4
    sky: '#4a5b6b',
    effect: 'rain',
    dim: 0.13,
    ground: 'wet',
    wind: { amp: 0.9, period: 5.2, lean: -0.6, gust: 0 }, // slower, a little weighed down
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
    wind: { amp: 2.2, period: 1.7, lean: -2.4, gust: 3 }, // leans with the rain, gusts pass through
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
    wind: { amp: 0.3, period: 6.5, lean: 0, gust: 0 },     // almost still
  },
];
