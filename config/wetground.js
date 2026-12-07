// Wet ground on Rainy, Stormy and Foggy days (decision log, 2026-12-06). Tuned by the designer in
// test-wet.html (which reads this file as its starting values; "Copy values" there gives a new set to
// paste here). World units: the same as config/scenes.js, so sizes follow the scene when the camera zooms.
//
//   color – the slope versions, baked into pictures (assets/props/*_wet / _storm / _damp.webp) by the test
//           page's export; the site never recolors live. wet = Rainy, storm = Stormy, damp = Foggy; each
//           includes the dry grass under the tree (dry, dryFeather, drySize).
//   fx    – per weather: rain reaching the ground and the tree, splashes, bark marks, drips (js/groundrain.js)
//   drips – per weather and layer: where water drips from (world units)
//   fx.screenSpeed (optional): the falling speed in screen pixels per second instead of `speed` (world units),
//           so the last bit of the fall matches the near rain on every screen size (Rainy, 2026-12-06: the
//           near rain falls at 480 px/s; on phones the world is drawn small, so 380 world units/s looked far
//           slower than the near rain). With it, Rainy's splashes last a little longer and throw their drops
//           less high, to match the slower rain (dur 0.25 → 0.32, r1 10 → 9, dropHeight 10 → 8).
//   fx.smallRate (optional): drops per second on phones (else half of `rate`).
//           Rainy, later (2026-12-06): splashes still felt much faster than the streaks on desktops — about 100
//           a second, each over in a blink. Fewer on desktops (rate 60 → 35; phones keep 30), each lasting longer
//           (dur 0.32 → 0.45), fewer throwing drops (dropChance 0.3 → 0.2).
//   zones – per layer, shared by every weather: the no-rain ellipse under the tree (the hollow); the dry
//           grass under the tree uses the same ellipse
// Confirmed by the designer: Rainy, Stormy, Foggy (Foggy: drip points; its damp color is the first default).
export default {
  "color": {
    "wet": {
      "light": -0.15,
      "sat": 0.51,
      "hue": 8,
      "yAmt": 0.85,
      "yShift": 25,
      "yDesat": 0.15,
      "yCenter": 55,
      "yWidth": 40,
      "tint": "#5a7088",
      "tintAmt": 0.21,
      "shAmt": 0.3,
      "shThick": 0.07,
      "shSoft": 0.7,
      "shFall": 0.6,
      "shColor": "#e2ebf3",
      "rimW": 6,
      "rimLight": 0.06,
      "rimCool": 0.4,
      "dry": 1,
      "dryFeather": 0.48,
      "drySize": 1.04
    },
    "storm": {
      "light": -0.38,
      "sat": 0.51,
      "hue": 8,
      "yAmt": 0.85,
      "yShift": 25,
      "yDesat": 0.15,
      "yCenter": 55,
      "yWidth": 40,
      "tint": "#5a7088",
      "tintAmt": 0.21,
      "shAmt": 0.3,
      "shThick": 0.07,
      "shSoft": 0.7,
      "shFall": 0.6,
      "shColor": "#e2ebf3",
      "rimW": 6,
      "rimLight": 0.06,
      "rimCool": 0.4,
      "dry": 0.72,
      "dryFeather": 0.38,
      "drySize": 0.98
    },
    "damp": {
      "light": -0.07,
      "sat": 0.1,
      "hue": 4,
      "yAmt": 0.3,
      "yShift": 15,
      "yDesat": 0.1,
      "yCenter": 55,
      "yWidth": 40,
      "tint": "#7d8fa6",
      "tintAmt": 0.08,
      "shAmt": 0,
      "shThick": 0.07,
      "shSoft": 0.7,
      "shFall": 0.6,
      "shColor": "#e8edf2",
      "rimW": 6,
      "rimLight": 0.02,
      "rimCool": 0.2,
      "dry": 0.85,
      "dryFeather": 0.4,
      "drySize": 1
    }
  },
  "fx": {
    "rainy": {
      "rate": 35,
      "smallRate": 30,
      "speed": 380,
      "screenSpeed": 480,
      "slant": -0.1,
      "len": 18,
      "alpha": 0.35,
      "width": 1.2,
      "visFall": 110,
      "frontBias": 0.65,
      "backScale": 0.7,
      "nearGrow": 0.4,
      "maxSplash": 40,
      "r0": 1.5,
      "r1": 9,
      "flat": 0.3,
      "dur": 0.45,
      "ringAlpha": 0.45,
      "ringWidth": 1,
      "color": "#dce6f2",
      "dropChance": 0.2,
      "dropCount": 2,
      "dropHeight": 8,
      "dropSize": 1.2,
      "treeShare": 0.35,
      "topShare": 0.5,
      "treeRing": 0.9,
      "treeRingColor": "#ffffff",
      "treeRingAlpha": 0.75,
      "wetAlpha": 0.13,
      "wetSize": 10,
      "wetDur": 1.8,
      "wetColor": "#6b4a33",
      "spatN": 4,
      "spatSize": 1.8,
      "spatDist": 8,
      "spatColor": "#ffffff",
      "spatAlpha": 0.9,
      "trickle": 0.4,
      "trickleLen": 45,
      "trickleDur": 1.4,
      "trickleWidth": 2,
      "trickleColor": "#c9b2a1",
      "trickleAlpha": 0.4,
      "dripOn": true,
      "dripMin": 2,
      "dripMax": 6,
      "dripSize": 3,
      "dripGrow": 0.35,
      "gravity": 1100,
      "dripSplash": true,
      "dripColor": "#dce6f2",
      "dripAlpha": 0.8
    },
    "stormy": {
      "rate": 150,
      "speed": 1050,
      "slant": -0.36,
      "len": 26,
      "alpha": 0.42,
      "width": 1.3,
      "visFall": 110,
      "frontBias": 0.65,
      "backScale": 0.7,
      "nearGrow": 0.4,
      "maxSplash": 80,
      "r0": 1.5,
      "r1": 14,
      "flat": 0.3,
      "dur": 0.2,
      "ringAlpha": 0.5,
      "ringWidth": 1,
      "color": "#dce6f2",
      "dropChance": 0.5,
      "dropCount": 3,
      "dropHeight": 14,
      "dropSize": 1.2,
      "treeShare": 0.3,
      "topShare": 0.5,
      "treeRing": 0.9,
      "treeRingColor": "#ffffff",
      "treeRingAlpha": 0.75,
      "wetAlpha": 0.28,
      "wetSize": 21.5,
      "wetDur": 1.8,
      "wetColor": "#6b4a33",
      "spatN": 4,
      "spatSize": 1.8,
      "spatDist": 10,
      "spatColor": "#ffffff",
      "spatAlpha": 0.9,
      "trickle": 0.35,
      "trickleLen": 45,
      "trickleDur": 1.4,
      "trickleWidth": 2,
      "trickleColor": "#d1b39f",
      "trickleAlpha": 0.4,
      "dripOn": true,
      "dripMin": 1,
      "dripMax": 3,
      "dripSize": 3,
      "dripGrow": 0.35,
      "gravity": 1100,
      "dripSplash": true,
      "dripColor": "#dce6f2",
      "dripAlpha": 0.8
    },
    "foggy": {
      "rate": 0,
      "speed": 380,
      "slant": -0.1,
      "len": 18,
      "alpha": 0.35,
      "width": 1.2,
      "visFall": 110,
      "frontBias": 0.65,
      "backScale": 0.7,
      "nearGrow": 0.4,
      "maxSplash": 10,
      "r0": 1.5,
      "r1": 10,
      "flat": 0.3,
      "dur": 0.25,
      "ringAlpha": 0.45,
      "ringWidth": 1,
      "color": "#dce6f2",
      "dropChance": 0.3,
      "dropCount": 2,
      "dropHeight": 10,
      "dropSize": 1.2,
      "treeShare": 0.35,
      "topShare": 0.5,
      "treeRing": 0.9,
      "treeRingColor": "#ffffff",
      "treeRingAlpha": 0.75,
      "wetAlpha": 0.28,
      "wetSize": 7,
      "wetDur": 1.8,
      "wetColor": "#6b4a33",
      "spatN": 4,
      "spatSize": 1.8,
      "spatDist": 8,
      "spatColor": "#ffffff",
      "spatAlpha": 0.9,
      "trickle": 0.4,
      "trickleLen": 45,
      "trickleDur": 1.4,
      "trickleWidth": 2,
      "trickleColor": "#6b4a33",
      "trickleAlpha": 0.4,
      "dripOn": true,
      "dripMin": 8,
      "dripMax": 15,
      "dripSize": 2.5,
      "dripGrow": 0.8,
      "gravity": 1100,
      "dripSplash": false,
      "dripColor": "#eef0f3",
      "dripAlpha": 0.6
    }
  },
  "drips": {
    "rainy": {
      "outside": [
        {
          "x": 836,
          "y": 707
        },
        {
          "x": 1824,
          "y": 778
        },
        {
          "x": 1589,
          "y": 477
        },
        {
          "x": 619,
          "y": 715
        },
        {
          "x": 1136,
          "y": 769
        },
        {
          "x": 479,
          "y": 752
        }
      ],
      "meadow": []
    },
    "stormy": {
      "outside": [
        {
          "x": 836,
          "y": 707
        },
        {
          "x": 1824,
          "y": 778
        },
        {
          "x": 1589,
          "y": 477
        },
        {
          "x": 619,
          "y": 715
        },
        {
          "x": 1136,
          "y": 769
        },
        {
          "x": 479,
          "y": 752
        },
        {
          "x": 976,
          "y": 693
        },
        {
          "x": 1760,
          "y": 613
        },
        {
          "x": 1534,
          "y": 711
        }
      ],
      "meadow": []
    },
    "foggy": {
      "outside": [
        {
          "x": 997,
          "y": 775
        },
        {
          "x": 875,
          "y": 292
        },
        {
          "x": 428,
          "y": 765
        },
        {
          "x": 726,
          "y": 737
        },
        {
          "x": 1328,
          "y": 521
        },
        {
          "x": 579,
          "y": 768
        }
      ],
      "meadow": []
    }
  },
  "zones": {
    "outside": {
      "x": 1446,
      "y": 332,
      "w": 735,
      "h": 600
    }
  }
};
