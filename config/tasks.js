// Tasks the tappable objects can offer (weekend set).
// Titles are the working titles from the Looma Task Script sheet (Tasks tab, status "Seed").
// The designer's final copy replaces them here; the flow code doesn't change.
// `smaller` lines are TEMP (written by Claude), except m_landlord's, which is from the sheet.
//
//   id        – same id as the Task Script sheet
//   title     – literal: what they will actually do (principle 4)
//   type      – 'errand' | 'farewell' | 'connect'  (sheet: Admin / Farewell / Connect / Catch up)
//   smaller   – optional "Make it smaller" version (one step down, or one threshold lower)
//   needsTag  – optional: only offered after a small talk answer gave this tag
//   prop      – what hangs on a string from the top of the screen once the task is chosen (2026-12-07): one of the fixed set
//               in assets/objects/task_props/ (prop_<name>.webp), shared by task type; see claude/props-guide.md §3
//
// Thresholds follow the weather (decision log, "兩個門檻標籤"):
// Rainy tasks never need going out; people only async.

export const tasks = {
  // Sunny × errand (mushroom)
  m_boxes: { prop: 'box', title: 'Buy boxes and packing supplies', type: 'errand' },
  m_meds: {
    prop: 'bag_pharmacy',
    title: 'Refill a prescription under your new insurance',
    type: 'errand',
    smaller: 'Look up what your prescription costs under the new plan.',
  },
  m_movers: {
    prop: 'box',
    title: 'Book movers, or ask friends to help',
    type: 'errand',
    smaller: 'Write down two people you could ask.',
  },

  // Sunny × farewell (flowers)
  m_last_place: { prop: 'leaf', title: 'One last visit to a favorite place', type: 'farewell' },
  m_cafe: { prop: 'coffee', title: 'Go to your favorite café one more time', type: 'farewell' }, // no tag needed any more: the flower asks (2026-12-07)
  m_meet_someone: { prop: 'coffee', title: "Meet someone you'll miss, for coffee or a walk", type: 'farewell', smaller: "Message one person you'll miss." },
  m_restaurant: { prop: 'leaf', title: 'Eat at a favorite restaurant one more time', type: 'farewell' },
  b_coworkers: {
    prop: 'coffee',
    title: 'Coffee or a meal with former coworkers',
    type: 'farewell',
    smaller: 'Send one former coworker a message.',
  },

  // Rainy × errand (mailbox) — at home, async at most
  m_usps: { prop: 'envelope', title: 'Change your address on the USPS site', type: 'errand' },
  m_landlord: {
    prop: 'envelope',
    title: 'Email the landlord about ending the lease early',
    type: 'errand',
    smaller: "Draft the email, don't send it yet.",
  },
  m_keys: { prop: 'key', title: 'Arrange the key return', type: 'errand' },

  // Rainy × farewell at home (empty basket)
  m_home_corner: { prop: 'photo', title: "Photograph a corner of home before it's packed", type: 'farewell' },
  m_pick_photo: { prop: 'photo', title: 'Look through photos from your time here and pick one', type: 'farewell' },

  // Rainy × connect (pillow)
  m_family_update: { prop: 'phone', title: 'Send family an update', type: 'connect', smaller: 'Send family one photo, no words needed.' },
  m_hear_someone: { prop: 'phone', title: "Message someone who's been on your mind", type: 'connect', smaller: 'Send someone something that reminded you of them.' }, // 2026-12-07: was "…you'd like to hear from" (sounded like waiting)
  m_far_friend: { prop: 'phone', title: 'Message a faraway friend', type: 'connect', smaller: 'Send a faraway friend a "thinking of you."' },

  // Cloudy × errand (mushrooms): the small, necessary chores (2026-12-07; m_meds, m_boxes above)
  c_groceries: { prop: 'bag_grocery', title: 'Buy groceries, just what you need', type: 'errand', smaller: "Make a short list from what's already at home." },
  // Cloudy × errand (windows, 2026-12-07): small chores that make room at home
  c_corner: { prop: 'broom', title: 'Clear one corner', type: 'errand', smaller: 'Clear one shelf.' },
  c_laundry: { prop: 'shirt', title: 'Do one load of laundry', type: 'errand', smaller: 'Gather the laundry in one place.' },
  c_air: { prop: 'broom', title: 'Open a window and air out the room', type: 'errand', smaller: 'Open the curtains.' }, // TEMP: airing out has no prop yet (the pinwheel was rejected); the broom stands in

  // Stormy × physical (mailbox): somewhere to put the energy
  s_pack_box: { prop: 'box', title: 'Pack one box', type: 'errand', smaller: 'Pack one drawer.' },
  s_sort: { prop: 'tag', title: 'Sort one pile: keep, sell, go', type: 'errand', smaller: 'Sort five things.' },
  s_donate: { prop: 'bag_donate', title: 'Drop off a bag of donations', type: 'errand', smaller: 'Fill one bag to donate.' },
  // Stormy × connect (pillow)
  s_chat: { prop: 'phone', title: 'Call or text someone you trust', type: 'connect', smaller: 'Text someone: "rough day."' },

  // Foggy (pillow): one tiny thing, at home, no people
  f_one_thing: { prop: 'box', title: 'Put one thing in a box', type: 'errand' },
};
