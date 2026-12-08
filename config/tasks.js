// Tasks the tappable objects can offer (weekend set).
// Titles are the working titles from the Looma Task Script sheet (Tasks tab, status "Seed").
// The designer's final copy replaces them here; the flow code doesn't change.
// `smaller` lines are TEMP (written by Claude), except m_landlord's, which is from the sheet.
//
//   id        – same id as the Task Script sheet
//   title     – literal: what they will actually do (principle 4)
//   type      – 'errand' | 'farewell' | 'connect' | 'findout' | 'easy'  (sheet: Admin, Physical / Farewell / Connect /
//               Find out / Self-care). Notes only: the flow doesn't read it.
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

  // ─── 2026-12-08: chapters and rotating answers (js/options.js). Titles and "smaller" from the Task Script sheet. ───
  // Which object and answer offers each one: config/objects.js. Event "Any" in the sheet = every chapter.

  // Sunny flowers
  j_coffee_chat: { prop: 'coffee', title: "Coffee chat with someone in a field you're curious about", type: 'connect', smaller: "Find one person you'd like to ask." },
  j_weekday_place: { prop: 'leaf', title: 'Visit a place you never had time for', type: 'easy', smaller: "Look up when it's open." },
  j_old_classmate: { prop: 'coffee', title: 'Coffee with an old classmate in your field', type: 'connect', smaller: 'Look up where they work now.' },
  j_daytime_friend: { prop: 'coffee', title: 'Lunch with a friend', type: 'connect', smaller: "Ask one friend if they're free." },
  m_new_cafe: { prop: 'coffee', title: "A coffee at a place you've always walked past", type: 'easy', smaller: "Look up when it's open." },
  m_coffee_walk: { prop: 'coffee', title: 'A coffee to go, on a walk you like', type: 'easy', smaller: 'Pick the route.' },
  l_offload: { prop: 'phone', title: 'Ask someone to take one thing off your plate', type: 'connect' },
  l_errand: { prop: 'bag_grocery', title: 'Run one errand on foot', type: 'errand' },
  l_appointment: { prop: 'phone', title: 'Book the appointment you keep pushing back', type: 'errand' },

  // Cloudy mushrooms
  j_contacts: { prop: 'phone', title: "Gather past coworkers' contact details", type: 'errand', smaller: "Find one person's email." },
  j_save_roles: { prop: 'tag', title: 'Save a few roles to apply to', type: 'errand', smaller: 'Save one.' },

  // Mailbox (Cloudy, Rainy): errands
  m_bank_address: { prop: 'envelope', title: 'Update your address with your bank', type: 'errand', smaller: 'Find where the bank keeps your address.' },
  m_move_out_date: { prop: 'envelope', title: 'Confirm your move-out date', type: 'errand', smaller: 'Check the date in your lease.' },
  m_spare_keys: { prop: 'key', title: 'Find every spare key', type: 'errand', smaller: 'Check one drawer for keys.' },
  m_deposit: { prop: 'envelope', title: 'Ask about your deposit', type: 'errand', smaller: 'Find the deposit section in your lease.' },
  m_walkthrough: { prop: 'key', title: 'Book a move-out walkthrough', type: 'errand', smaller: 'Ask what the walkthrough checks.' },
  j_reply: { prop: 'envelope', title: 'Answer one hiring email', type: 'errand', smaller: "Draft the reply, don't send it yet." },
  j_follow_up: { prop: 'envelope', title: 'Follow up on one application', type: 'errand', smaller: "Draft the follow-up, don't send it yet." },
  j_status: { prop: 'envelope', title: 'Check the status of one application', type: 'errand', smaller: 'Find the confirmation email.' },
  j_resume: { prop: 'envelope', title: 'Update one section of your résumé', type: 'errand', smaller: 'Add one recent thing you worked on.' },
  j_tailor: { prop: 'envelope', title: 'Tailor your résumé for one role', type: 'errand', smaller: 'Match one line to the posting.' },
  l_email: { prop: 'envelope', title: "Reply to one email you've been putting off", type: 'errand' },
  l_bill: { prop: 'envelope', title: "Pay one bill that's been waiting", type: 'errand' },
  l_mail: { prop: 'envelope', title: 'Sort one stack of mail', type: 'errand' },
  // Mailbox: something to find out (the Clarify flow's way in; the tag stands for a note to look into)
  m_clarify_ship: { prop: 'tag', title: "Find out what it costs to ship one box where you're going", type: 'findout', smaller: "Pick the one box you'd ship first." },
  m_clarify_keep: { prop: 'tag', title: "Pick what's worth keeping for a different climate", type: 'findout', smaller: 'Sort one drawer into keep or leave.' },
  b_clarify_doc: { prop: 'tag', title: 'Find the one line that matters most in your lease or layoff papers', type: 'findout', smaller: 'Write down the one question it should answer.' },
  b_clarify_insurance: { prop: 'tag', title: 'Find out what your health coverage will be next month', type: 'findout', smaller: "Write down the one thing you're unsure about." },
  j_clarify_where: { prop: 'tag', title: 'Find out where people in your field look for jobs', type: 'findout', smaller: 'Ask one person where they found theirs.' },
  j_clarify_skills: { prop: 'tag', title: 'Find out which skills a role you like asks for', type: 'findout', smaller: 'Highlight the skills in one posting.' },
  j_clarify_day: { prop: 'tag', title: "Find out what a day looks like in a role you're curious about", type: 'findout', smaller: 'Read one short post about that job.' },
  j_benefits: { prop: 'tag', title: 'Check which unemployment benefits you can get', type: 'findout', smaller: "Find your state's unemployment page." },
  l_deadline: { prop: 'tag', title: 'Find the real deadline for one thing on your mind', type: 'findout' },

  // Stormy mailbox: somewhere to put the energy
  m_wrap: { prop: 'box', title: 'Wrap the fragile things', type: 'errand', smaller: 'Wrap one glass.' },
  m_free_pile: { prop: 'bag_donate', title: 'Put out a free pile', type: 'errand', smaller: 'Pick one thing for the pile.' },
  j_inbox: { prop: 'envelope', title: 'Clear out your job-search inbox', type: 'errand', smaller: 'Unsubscribe from one list.' },
  j_bookmarks: { prop: 'tag', title: 'Sort your saved job links', type: 'errand', smaller: 'Delete the ones that have closed.' },
  j_practice: { prop: 'phone', title: 'Practice one interview answer out loud', type: 'errand', smaller: 'Pick one question to practice.' },
  j_story: { prop: 'phone', title: 'Tell one work story out loud', type: 'errand', smaller: "Write down the story's first line." },
  l_surface: { prop: 'broom', title: 'Clear off one surface', type: 'errand' },
  l_sink: { prop: 'broom', title: "Wash what's in the sink", type: 'errand' },
  l_trash: { prop: 'bag_donate', title: 'Take out the trash and recycling', type: 'errand' },
  l_bag: { prop: 'bag_donate', title: 'Fill one bag with things to let go', type: 'errand' },

  // Pillow: hear from someone
  l_tell: { prop: 'phone', title: 'Tell one person this week is a lot', type: 'connect' },
  // Pillow: something easy (opt-in unwinding). TEMP prop: the old peach cushion (assets/objects/home/pillow_peach) stands in
  b_movie: { prop: 'pillow', title: 'Watch a movie you already love', type: 'easy', smaller: 'Pick the movie.' },
  b_bath: { prop: 'pillow', title: 'A long shower or bath', type: 'easy', smaller: 'Wash your face with warm water.' },
  b_tea: { prop: 'pillow', title: 'A warm drink, phone in another room', type: 'easy', smaller: 'Make the drink.' },
  b_music: { prop: 'pillow', title: 'Listen to an album start to finish', type: 'easy', smaller: 'Play one song you like.' },
  b_cook: { prop: 'pillow', title: 'Cook something you like, slowly', type: 'easy', smaller: 'Pick the recipe.' },
  b_walk: { prop: 'pillow', title: 'A short walk with nowhere to be', type: 'easy', smaller: 'Step outside for one minute.' },
  b_stretch: { prop: 'pillow', title: 'A slow stretch on the floor', type: 'easy', smaller: 'Reach your arms up once.' },
  j_read: { prop: 'pillow', title: "Read a book you've wanted to", type: 'easy', smaller: 'Read the first page.' },
  j_hobby_back: { prop: 'pillow', title: 'Pick up something you used to love', type: 'easy', smaller: "Find the things you'd need for it." },
  j_slow_morning: { prop: 'pillow', title: 'A slow morning', type: 'easy', smaller: "Make a breakfast you'd usually skip." },
  j_idea: { prop: 'pillow', title: 'Try out an idea of your own', type: 'easy', smaller: 'Write the idea in one line.' },
  j_make: { prop: 'pillow', title: 'Make something by yourself', type: 'easy', smaller: "Gather what you'd need." },
  // Foggy pillow: one tiny thing
  j_one_posting: { prop: 'tag', title: 'Read one job posting', type: 'findout' },
  j_one_name: { prop: 'tag', title: 'Write down one company you like', type: 'findout' },
  l_put_back: { prop: 'box', title: 'Put one thing back where it belongs', type: 'errand' },
  f_one_trash: { prop: 'bag_donate', title: "Throw out one thing you haven't used in over a year", type: 'errand' },
  l_loudest: { prop: 'tag', title: "Write down the one thing that's loudest right now", type: 'findout' },
  // 2026-12-08 (later): more answers for the flowers and the windows
  m_always_meant: { prop: 'leaf', title: 'Do one thing you always meant to do here', type: 'farewell', smaller: 'Write down what it is.' },
  j_class: { prop: 'leaf', title: 'Take a class just for fun', type: 'easy', smaller: 'Find one near you.' },
  j_volunteer: { prop: 'leaf', title: 'Help out somewhere for an afternoon', type: 'easy', smaller: 'Look up one place that could use a hand.' },
  m_neighbor: { prop: 'leaf', title: 'Say goodbye to a neighbor', type: 'farewell', smaller: 'Leave them a short note.' },
  j_meetup: { prop: 'tag', title: 'Go to one event or meetup in your field', type: 'connect', smaller: 'Find one event you might go to.' },
  j_workshop: { prop: 'tag', title: 'A free workshop or talk', type: 'connect', smaller: 'Find one you might go to.' },
  j_cowork: { prop: 'coffee', title: 'Work from a library or café', type: 'easy', smaller: 'Pick the place.' },
  m_donate: { prop: 'bag_donate', title: 'Drop off donations', type: 'errand', smaller: 'Put the bag by the door.' },
  m_thrift_test: { prop: 'bag_donate', title: 'Test one thrift store with a small bag', type: 'errand', smaller: "Look up one store's hours." },
  c_sheets: { prop: 'shirt', title: 'Put fresh sheets on the bed', type: 'errand', smaller: 'Take the old sheets off.' },
  c_desk: { prop: 'broom', title: 'Clear a spot to work from', type: 'errand', smaller: 'Clear just the chair.' },
  m_pack: { prop: 'box', title: 'Pack one category', type: 'errand', smaller: 'Pack five things from one shelf.' },
  m_label: { prop: 'tag', title: 'Make labels for your boxes', type: 'errand', smaller: 'Label just one box.' },
  m_sort_thrift: { prop: 'shirt', title: 'Sort clothes by which thrift store might take them', type: 'errand', smaller: "Pull out three things you won't wear." },
};
