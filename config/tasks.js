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
//
// Thresholds follow the weather (decision log, "兩個門檻標籤"):
// Rainy tasks never need going out; people only async.

export const tasks = {
  // Sunny × errand (mushroom)
  m_boxes: { title: 'Buy boxes and packing supplies', type: 'errand' },
  m_meds: {
    title: 'Refill a prescription under your new insurance',
    type: 'errand',
    smaller: 'Look up what your prescription costs under the new plan.',
  },
  m_movers: {
    title: 'Book movers, or ask friends to help',
    type: 'errand',
    smaller: 'Write down two people you could ask.',
  },

  // Sunny × farewell (flowers)
  m_last_place: { title: 'One last visit to a favorite place', type: 'farewell' },
  m_cafe: { title: 'Go to your favorite café one more time', type: 'farewell' }, // no tag needed any more: the flower asks (2026-12-07)
  m_meet_someone: { title: "Meet someone you'll miss, for coffee or a walk", type: 'farewell', smaller: "Message one person you'll miss." },
  m_restaurant: { title: 'Eat at a favorite restaurant one more time', type: 'farewell' },
  b_coworkers: {
    title: 'Coffee or a meal with former coworkers',
    type: 'farewell',
    smaller: 'Send one former coworker a message.',
  },

  // Rainy × errand (mailbox) — at home, async at most
  m_usps: { title: 'Change your address on the USPS site', type: 'errand' },
  m_landlord: {
    title: 'Email the landlord about ending the lease early',
    type: 'errand',
    smaller: "Draft the email, don't send it yet.",
  },
  m_keys: { title: 'Arrange the key return', type: 'errand' },

  // Rainy × farewell at home (empty basket)
  m_home_corner: { title: "Photograph a corner of home before it's packed", type: 'farewell' },
  m_pick_photo: { title: 'Look through photos from your time here and pick one', type: 'farewell' },

  // Rainy × connect (pillow)
  m_family_update: { title: 'Send family an update', type: 'connect', smaller: 'Send family one photo, no words needed.' },
  m_hear_someone: { title: "Message someone who's been on your mind", type: 'connect', smaller: 'Send someone something that reminded you of them.' }, // 2026-12-07: was "…you'd like to hear from" (sounded like waiting)
  m_far_friend: { title: 'Message a faraway friend', type: 'connect', smaller: 'Send a faraway friend a "thinking of you."' },

  // Cloudy × errand (mushrooms): the small, necessary chores (2026-12-07; m_meds, m_boxes above)
  c_groceries: { title: 'Buy groceries, just what you need', type: 'errand', smaller: "Make a short list from what's already at home." },
  // Cloudy × errand (windows, 2026-12-07): small chores that make room at home
  c_corner: { title: 'Clear one corner', type: 'errand', smaller: 'Clear one shelf.' },
  c_laundry: { title: 'Do one load of laundry', type: 'errand', smaller: 'Gather the laundry in one place.' },
  c_air: { title: 'Open a window and air out the room', type: 'errand', smaller: 'Open the curtains.' },

  // Stormy × physical (mailbox): somewhere to put the energy
  s_pack_box: { title: 'Pack one box', type: 'errand', smaller: 'Pack one drawer.' },
  s_sort: { title: 'Sort one pile: keep, sell, go', type: 'errand', smaller: 'Sort five things.' },
  s_donate: { title: 'Drop off a bag of donations', type: 'errand', smaller: 'Fill one bag to donate.' },
  // Stormy × connect (pillow)
  s_chat: { title: 'Call or text someone you trust', type: 'connect', smaller: 'Text someone: "rough day."' },

  // Foggy (pillow): one tiny thing, at home, no people
  f_one_thing: { title: 'Put one thing in a box', type: 'errand' },
};
