/**
 * 5 Nights at Shornjays — Central Nightly AI Director, Attack Budgets & Story Progression
 *
 * Modular coordinator governing:
 *   - Strict per-night door attack budgets (N1: 0, N2: 1-2, N3: 3-4, N4: 5-6, N5: 6-8)
 *   - Shared global max-3-active-enemies scheduling & preset room spot reservations
 *   - Nightly Shorn Mamu form & approach escalation (N1: 1F Form A only -> N5: Form B leader)
 *   - Enraged Davud & Budgee global rarity (N2-N5 only, max 1/night, quiet-lull rule)
 *   - Vincent Liew 5-night presence arc (N1-3 alive evening / theatrical floor night -> N4-5 absent)
 *   - Progressive Evening Shift dialogues (including Night 4-5 Vincent denial)
 *   - One main readable environmental lore clue per night (N1-N5) + Ryan Thomas's outside note
 *   - Progressive Ryan Thomas correspondence for the existing Windows XS Emails app
 */

export const NIGHT_RULES = {
  1: {
    night: 1,
    minAttacks: 0,
    maxAttacks: 0,
    minSpacingSec: 999,
    maxSpacingSec: 999,
    shornMaxApproaches: 0,
    shornFormBAllowed: false,
    enragedEligible: false,
    maxActiveEarly: 1,
    maxActiveLate: 2,
    patrolSpeedMult: 0.74,
    bedroomIdleMult: 1.55,
    roomPauseMult: 1.45,
    outsideSafeUntilHour: 3.0,
    keepMostUpstairsUntilHour: 3.0,
    subtitle: 'INTRODUCTORY NIGHT',
  },
  2: {
    night: 2,
    minAttacks: 1,
    maxAttacks: 2,
    minSpacingSec: 92,
    maxSpacingSec: 120,
    shornMaxApproaches: 0, // Shorn appears on 2F in Form B, NEVER attacks door on Night 2!
    shornFormBAllowed: true,
    enragedEligible: true,
    maxActiveEarly: 2,
    maxActiveLate: 3,
    patrolSpeedMult: 0.85,
    bedroomIdleMult: 1.24,
    roomPauseMult: 1.24,
    firstAttackMinHour: 2.0,
    firstAttackMaxHour: 3.0,
    secondAttackMinHour: 4.0,
    secondAttackMaxHour: 5.0,
    subtitle: 'FIRST THREATS',
  },
  3: {
    night: 3,
    minAttacks: 3,
    maxAttacks: 4,
    minSpacingSec: 60,
    maxSpacingSec: 88,
    shornMaxApproaches: 1, // Up to 1 proper Shorn office approach
    shornFormBAllowed: true,
    enragedEligible: true,
    maxActiveEarly: 2,
    maxActiveLate: 3,
    patrolSpeedMult: 0.95,
    bedroomIdleMult: 1.02,
    roomPauseMult: 1.04,
    firstAttackMinHour: 1.0,
    lastAttackMaxHour: 5.25,
    subtitle: 'INCREASING PRESSURE',
  },
  4: {
    night: 4,
    minAttacks: 5,
    maxAttacks: 6,
    minSpacingSec: 45,
    maxSpacingSec: 68,
    shornMaxApproaches: 2, // 1-2 Shorn attacks in Form B
    shornFormBAllowed: true,
    enragedEligible: true,
    maxActiveEarly: 3,
    maxActiveLate: 3,
    patrolSpeedMult: 1.04,
    bedroomIdleMult: 0.88,
    roomPauseMult: 0.88,
    firstAttackMinHour: 0.65,
    heavyAfterHour: 3.0,
    lastAttackMaxHour: 5.55,
    subtitle: 'COMPOUND PRESSURE',
  },
  5: {
    night: 5,
    minAttacks: 6,
    maxAttacks: 8,
    minSpacingSec: 36,
    lateSpacingSec: 21, // Tight back-to-back pressure reserved for 4:00-5:00 AM!
    maxSpacingSec: 52,
    shornMaxApproaches: 3, // Shorn leads late-night escalation
    shornFormBAllowed: true,
    enragedEligible: true,
    maxActiveEarly: 3,
    maxActiveLate: 3,
    patrolSpeedMult: 1.13,
    bedroomIdleMult: 0.76,
    roomPauseMult: 0.76,
    firstAttackMinHour: 0.45,
    earlyCapHour: 2.0,
    earlyMaxCum: 2,      // 1-2 attacks between 12 AM and 2 AM
    midCapHour: 3.0,
    midMaxCum: 2,        // Escalate patrols 2-3 AM, hold remaining 5-6 for 3-5 AM
    escalationHour: 3.0, // Remaining 5-6 attacks concentrated 3-5 AM
    tightPressureStart: 4.0,
    tightPressureEnd: 5.15,
    stopNewAttacksHour: 5.65, // Clean transition toward 6:00 AM Ending!
    subtitle: 'FINAL ESCALATION',
  },
};

/**
 * 3-4 Preset Non-Overlapping Room Positions per Room/Area so characters never stack,
 * clip into furniture, or cluster awkwardly during Night Shift patrols & CCTV appearances.
 */
export const ROOM_PRESET_SPOTS = {
  MAIN_NORTH: [
    { x:  0.0, y: 0.0, z: -7.4, rotY: 0.0 },
    { x: -2.1, y: 0.0, z: -7.6, rotY: 0.35 },
    { x:  2.2, y: 0.0, z: -7.5, rotY: -0.4 },
    { x:  0.2, y: 0.0, z: -5.8, rotY: 0.1 },
  ],
  MAIN_CENTER: [
    { x:  0.0, y: 0.0, z: -1.8, rotY: 0.0 },
    { x: -2.0, y: 0.0, z: -1.6, rotY: 0.45 },
    { x:  2.1, y: 0.0, z: -1.7, rotY: -0.45 },
    { x:  0.0, y: 0.0, z:  0.4, rotY: Math.PI },
  ],
  MAIN_NW: [
    { x: -6.8, y: 0.0, z: -7.4, rotY: 0.4 },
    { x: -7.6, y: 0.0, z: -6.1, rotY: 0.8 },
    { x: -5.8, y: 0.0, z: -8.6, rotY: 0.2 },
  ],
  MAIN_NE: [
    { x:  6.8, y: 0.0, z: -7.4, rotY: -0.4 },
    { x:  7.5, y: 0.0, z: -6.0, rotY: -0.8 },
    { x:  5.8, y: 0.0, z: -8.5, rotY: -0.2 },
  ],
  BACK_ROOM: [
    { x:  0.0, y: 0.0, z: -12.8, rotY: 0.0 },
    { x: -2.2, y: 0.0, z: -13.1, rotY: 0.5 },
    { x:  1.6, y: 0.0, z: -12.2, rotY: -0.6 },
    { x: -0.8, y: 0.0, z: -11.4, rotY: 0.2 },
  ],
  STORAGE: [
    { x: -12.8, y: 0.0, z: -7.4, rotY: 1.4 },
    { x: -11.4, y: 0.0, z: -6.2, rotY: 0.9 },
    { x: -13.6, y: 0.0, z: -8.4, rotY: 1.1 },
  ],
  KITCHEN: [
    { x: 12.8, y: 0.0, z: -7.4, rotY: -1.4 },
    { x: 11.4, y: 0.0, z: -8.2, rotY: -0.9 },
    { x: 14.0, y: 0.0, z: -7.8, rotY: -1.8 },
  ],
  PARTY_CENTER: [
    { x:  9.2, y: 0.0, z:  2.2, rotY: -0.8 },
    { x:  9.5, y: 0.0, z: -0.4, rotY: -0.4 },
    { x: 14.4, y: 0.0, z:  3.6, rotY: -1.2 },
    { x:  9.8, y: 0.0, z:  4.6, rotY: -2.2 },
  ],
  ENTRANCE: [
    { x:  0.0, y: 0.0, z:  9.4, rotY: Math.PI },
    { x: -2.8, y: 0.0, z:  9.1, rotY: 2.5 },
    { x:  2.8, y: 0.0, z:  9.1, rotY: -2.5 },
  ],
  HALL2_CENTER: [
    { x:  0.0, y: 4.0, z: -1.2, rotY: 0.0 },
    { x: -2.4, y: 4.0, z: -1.5, rotY: 0.6 },
    { x:  2.5, y: 4.0, z: -1.4, rotY: -0.6 },
    { x:  0.4, y: 4.0, z:  0.8, rotY: Math.PI },
  ],
  HALL2_W: [
    { x: -10.5, y: 4.0, z: -1.6, rotY: 1.5 },
    { x:  -8.4, y: 4.0, z: -1.6, rotY: 1.4 },
    { x: -12.6, y: 4.0, z: -1.7, rotY: 1.6 },
  ],
  HALL2_E: [
    { x: 10.5, y: 4.0, z: -1.6, rotY: -1.5 },
    { x:  8.4, y: 4.0, z: -1.6, rotY: -1.4 },
    { x: 12.6, y: 4.0, z: -1.7, rotY: -1.6 },
  ],
  BAILEYS_ROOM: [
    { x: -10.5, y: 4.0, z: -6.2, rotY: 0.2 },
    { x:  -8.6, y: 4.0, z: -5.2, rotY: -0.4 },
    { x: -12.2, y: 4.0, z: -7.4, rotY: 0.6 },
  ],
  BED2_ROOM: [
    { x: 10.5, y: 4.0, z: -6.2, rotY: -0.2 },
    { x:  8.8, y: 4.0, z: -5.2, rotY: 0.4 },
    { x: 12.2, y: 4.0, z: -5.5, rotY: -0.5 },
  ],
  BED3_ROOM: [
    { x: -10.5, y: 4.0, z: 4.2, rotY: Math.PI },
    { x:  -9.0, y: 4.0, z: 3.1, rotY: 2.7 },
    { x: -12.0, y: 4.0, z: 3.2, rotY: -2.7 },
  ],
  LIVING_ROOM: [
    { x: 10.5, y: 4.0, z: 2.8, rotY: Math.PI },
    { x:  7.8, y: 4.0, z: 4.2, rotY: 1.4 },
    { x: 12.6, y: 4.0, z: 3.2, rotY: -2.4 },
  ],
  BATH2: [
    { x:  0.0, y: 4.0, z: -5.8, rotY: 0.0 },
    { x: -1.8, y: 4.0, z: -5.4, rotY: 0.4 },
    { x:  1.4, y: 4.0, z: -6.4, rotY: -0.5 },
  ],
};

/**
 * One Short, Readable Main Environmental Lore Clue per Night (Nights 1–5).
 * Gradually reveals Shorn's possession and the true reason for the horrible Deepwoken updates.
 */
export const NIGHTLY_LORE_CLUES = [
  {
    id: 'lore_n1',
    night: 1,
    title: 'NIGHT 1 MEMO — COMMIT LOG ANOMALY',
    location: '1F Main Hall Reception Desk',
    pos: [-3.4, 0.86, -8.55],
    floor: 1,
    text: "Printed git audit left beside the keyboard: 'Build 4.7 pushed at 03:14 AM from Rohan, Bailey & Davud's terminals simultaneously. All three swear they were locked upstairs asleep. Who changed the sprint goals?'",
  },
  {
    id: 'lore_n2',
    night: 2,
    title: 'NIGHT 2 NOTE — PATCH NOTES DRAFT',
    location: '1F Kitchenette Break Table',
    pos: [12.9, 0.78, -6.2],
    floor: 1,
    text: "Crumpled Deepwoken balance sheet with frantic red edits: 'Triple progression grind. Break parry timing. Add unfair wipe traps.' Scrawled in shaky handwriting along the margin: 'Players are furious—why are we shipping things meant to make them miserable?'",
  },
  {
    id: 'lore_n3',
    night: 3,
    title: 'NIGHT 3 LOG — THE VISITORS',
    location: "2F Bailey's Suite Desk",
    pos: [-13.4, 4.92, -8.3],
    floor: 2,
    text: "Torn sticky note under Bailey's monitor: 'None of us remember designing Build 4.9. Every night something wanders downstairs looking like a lamb, then stands tall outside our bedrooms whispering what to ruin next.'",
  },
  {
    id: 'lore_n4',
    night: 4,
    title: 'NIGHT 4 LOG — THE PURPOSE',
    location: '1F Back Room Server Table',
    pos: [2.4, 0.94, -14.25],
    floor: 1,
    text: "Server telemetry printout comparing Deepwoken community outrage graphs to power spikes inside Shornjays: 'The frustration isn't incompetence. Every wave of player anguish feeds whatever took over the upstairs wing. Wait—why are Vincent's HR records completely gone?'",
  },
  {
    id: 'lore_n5',
    night: 5,
    title: 'NIGHT 5 NOTE — THE TRUTH',
    location: '1F Conference Room Table',
    pos: [12.2, 0.82, 1.35],
    floor: 1,
    text: "Half-burned memo folded beneath an empty mug: 'Shorn was never a coworker. He is wearing our friends' hands to ship the most miserable Deepwoken update yet and drink the suffering of every player. Burning this office won't stop him—it will only let him leave. Check Ryan's email.'",
  },
];

/**
 * Physical Secret Note left outside by former guard Ryan Thomas near the player's parked car!
 * Available during Night 1 safe exploration (12 AM – 3 AM). Inspecting sets `ryanThomasNoteFound = true`.
 */
export const RYAN_OUTSIDE_NOTE = {
  id: 'ryan_outside_note',
  title: "RYAN THOMAS'S NOTE (PARKED CAR)",
  location: 'Exterior Parking Lot',
  pos: [-2.2, 1.12, 17.55],
  floor: 1,
  text: [
    "Folded yellow note tucked tightly beneath your wiper blade:",
    "",
    "'If you're reading this on your first night, listen carefully. Shornjays is NOT a normal studio, and sealing the security shutters won't stop what's actually inside.",
    "",
    "Do NOT try to burn the building down on the last night—it doesn't live in the drywall. It crosses into these woods over the old timber bridge on the road you drove in on.",
    "",
    "Check my archived messages on the Windows XS workstation. When Night 5 ends, take your car back to the bridge with fuel and a lighter. End it where it crosses.'  — Ryan Thomas",
  ].join('\n'),
};

/**
 * Progressive Ryan Thomas correspondence integrated directly into the existing Windows XS Emails app!
 */
export const RYAN_EMAIL_DEFS = [
  {
    id: 'ryan_01',
    unlockNight: 1,
    sender: 'Ryan Thomas <r.thomas@shornjays.local>',
    senderShort: 'Ryan Thomas',
    subject: '[ARCHIVED] Check the parking lot during early Night 1',
    date: 'Dec 18 · 1 AM',
    preview: 'Leaving this in the archive before my contract ends. Something is wrong with the dev team...',
    body: [
      'To whoever replaces me on the overnight desk,',
      '',
      'I am leaving this in the local XS Mail archive because management deletes everything on the main server.',
      '',
      'Watch the cameras closely on Night 1. The first three hours are quiet—they leave the front doors unlatched until 3 AM. Step outside and check near your car in the parking lot. I left written instructions where the upstairs cameras cannot see.',
      '',
      'And pay attention to the Deepwoken commits coming out of this building. Those guys are not acting like themselves.',
      '',
      '— Ryan Thomas (Former Night Security)',
    ].join('\n'),
  },
  {
    id: 'ryan_02',
    unlockNight: 3,
    sender: 'Ryan Thomas <r.thomas@shornjays.local>',
    senderShort: 'Ryan Thomas',
    subject: '[ARCHIVED] The Deepwoken updates are deliberate',
    date: 'Dec 19 · 3 AM',
    preview: 'I finally worked out why every patch they push makes players furious. They are not in control...',
    body: [
      'If you made it past Night 2, you have seen Shorn upstairs by now.',
      '',
      'Rohan, Bailey, Davud, Arkin, and Sanjay are not writing those awful Deepwoken updates voluntarily. Something is riding them—wearing them out night after night until their voices go hollow.',
      '',
      'Every terrible balance change, every broken mechanic, every miserable wipe is engineered to generate pure player frustration and anguish.',
      '',
      'The more players suffer, the stronger Shorn gets. Check the archive again before Night 5.',
      '',
      '— Ryan Thomas',
    ].join('\n'),
  },
  {
    id: 'ryan_03',
    unlockNight: 4,
    sender: 'Ryan Thomas <r.thomas@shornjays.local>',
    senderShort: 'Ryan Thomas',
    subject: '[ARCHIVED] READ BEFORE NIGHT 5 — SHORN & THE BRIDGE',
    date: 'Dec 20 · 5 AM',
    preview: 'Shorn feeds on player anguish. Burning the office will not kill him—only the timber bridge can...',
    body: [
      'FINAL WARNING — DO NOT DELETE',
      '-----------------------------',
      'Now you know what Shorn is. He is not an employee and he is not trapped inside Shornjays. He is a parasitic creature wearing a lamb disguise downstairs and towering over the halls upstairs, forcing our friends to ship unbearable Deepwoken updates so he can feed on the players\' misery.',
      '',
      'Notice how nobody remembers Vincent anymore? That is what happens when Shorn finishes erasing someone from the building.',
      '',
      'When you survive Night 5 at 6 AM, you will feel tempted to burn the facility to stop the final update. DO NOT FALL FOR IT. Burning Shornjays only lets Shorn walk straight out of the ashes.',
      '',
      'If you found my physical note by your car on Night 1, follow the route back down the forest road to the Old Timber Bridge and burn it there before he crosses. Break his tether, and the possession over our friends breaks with it.',
      '',
      '— Ryan Thomas',
    ].join('\n'),
  },
];

/**
 * Vincent Liew's Night 1–3 Evening Shift dialogue progression (Absent on Nights 4–5!).
 */
export const VINCENT_EVENING_DIALOGUES = {
  1: [
    "HEY!! KNOCK FIRST!! STAY OUT OF THE TOILETS WHILE I'M IN HERE, MAN!",
    "ARE YOU SERIOUS?! CLOSE THE DOOR! GIVE ME FIVE MINUTES IN PEACE!",
    "OUT! GET OUT OF THE BATHROOM! I'M LITERALLY ON THE TOILET!",
  ],
  2: [
    "HEY! STAY OUT OF THE TOILETS! Wait—did you hear wool scraping outside this door last night?!",
    "CLOSE THE DOOR, MAN! I'm not coming out until everyone stops acting weird out there!",
    "GET OUT! LEAVE ME ALONE IN HERE—AND LOCK THE FRONT DOOR!",
  ],
  3: [
    "STAY OUT!! DON'T OPEN THIS DOOR! Something was standing outside my stall all night—it wasn't Bailey!",
    "GET OUT OF HERE! Nobody upstairs looked at me today... like they can't even see me anymore!",
    "PLEASE JUST CLOSE THE DOOR AND STAY OUT OF THE TOILETS!!",
  ],
};

/**
 * Progressive Evening Shift Dialogues across Nights 1–5.
 *   Nights 1–2: Casual Deepwoken update talk with subtle oddities.
 *   Night 3:    Exhausted, rehearsed/repetitive phrases, losing track mid-sentence.
 *   Nights 4–5: Vacant, robotic cadence, repeating misery-patch lines + COORDINATED VINCENT DENIAL!
 */
export const NIGHTLY_DIALOGUES = {
  rohan: {
    1: [
      "Merry Kyrsmas! We're pushing the new Deepwoken update tonight—half the new oath talents still crash the test server.",
      "Hey—you're covering the late security shift, right? Watch the wiring in the west vent if the lights flicker.",
      "Weirdest thing—someone committed balance nerfs under my username at 3 AM. Probably just a git sync glitch.",
    ],
    2: [
      "Still stuck on this Deepwoken patch... somehow the combat delay doubled overnight and nobody remembers changing it.",
      "Did you check the cameras upstairs last night? Thought I heard heavy footsteps outside Bedroom 2.",
      "Honestly, I barely slept. Feels like I've been typing in my sleep.",
    ],
    3: [
      "Merry... Kyrsmas. We have to make the update heavier. Slower. Wait—what was I just saying?",
      "Players will hate the new wipe timer. We have to ship it anyway. We have to ship it anyway.",
      "Sorry, my head is pounding. Did you hear something standing near the stairs?",
    ],
    4: [
      "Vincent? Who is Vincent Liew? Nobody by that name has ever worked at Shornjays.",
      "The Deepwoken update must hurt. Every patch must make them suffer longer. ...Excuse me, I need to return to my terminal.",
      "Check the staff list if you want. Five of us work here. There has never been a Vincent.",
    ],
    5: [
      "Vincent? You keep asking about people who do not exist. There is no one in the upstairs bathroom.",
      "Build 5.0 compiles tonight. When it launches, nobody playing Deepwoken will enjoy a single minute. That is the requirement.",
      "Do not interrupt the final build. Stay in your office until 6 AM.",
    ],
  },
  bailey: {
    1: [
      "Yo, glad you made it through the forest road! Merry Kyrsmas—we're wrapping up this Deepwoken update before midnight.",
      "Feel free to check out my suite upstairs—Bedroom 1, first door on the left.",
      "Just... if you find an old memo about Ryan Thomas, our previous guard? Probably just ignore it.",
    ],
    2: [
      "Hey, you survived Night 1! Quiet shift, right? Tonight might get a little noisier around 2 AM.",
      "We're reworking progression for the update... honestly it feels way too punishing, I don't even know why I approved it.",
      "Don't leave the upstairs hallway unmonitored tonight.",
    ],
    3: [
      "Welcome to Shornjays. The update is nearly ready. Make it worse... wait, no, I meant make it 'worth' it. Sorry, I'm exhausted.",
      "My bedroom feels freezing lately. Sometimes I wake up standing by the staircase with mud on my shoes.",
      "The players have to keep grinding. They have to stay angry. ...Why did I just say that?",
    ],
    4: [
      "Vincent Liew? Never heard of him. Are you sure you aren't confusing this place with your old job?",
      "No one uses the upstairs bathroom during evening shift. Nobody named Vincent has ever been in this building.",
      "The Deepwoken update is almost complete. Their frustration keeps the lights on.",
    ],
    5: [
      "You're asking about Vincent again? Stop making up names. It has always just been us.",
      "Tonight the final Deepwoken update ships. Every nerf, every broken oath, every miserable hour—exactly as instructed.",
      "Clock in for Night 5. He is waiting upstairs.",
    ],
  },
  davud: {
    1: [
      "Merry Kyrsmas! Fixing Deepwoken boss pathing all evening—half the mobs keep clipping straight into walls.",
      "Don't mind Budgee—he smiles at new hires. Keep the office cooler OFF at night unless the room starts baking.",
      "I usually grab a late snack in the kitchenette if I get hungry.",
    ],
    2: [
      "Budgee's been twitchy since last night. If you hear me cooking in the kitchen after midnight, stay sharp.",
      "Someone rewrote my boss AI so enemies stun-lock players infinitely. Feels cruel, man, I don't remember coding that.",
      "Careful with the cooler tonight—Budgee hates that compressor hum.",
    ],
    3: [
      "Boss pathing is... fine. Everything is fine. Make the players lose their builds. Wait—did I say that out loud?",
      "My hands won't stop shaking in the kitchen. Budgee keeps staring at the ceiling like something is up there.",
      "We can't stop working on the update. Even when we try to log off, we're still here.",
    ],
    4: [
      "Vincent? Who's Vincent? Budgee doesn't know any Vincent, and neither do I.",
      "There was never anybody sitting in the upstairs bathroom. You must be overtired from the night shifts.",
      "Must finish the update. Make the players miserable. Budgee likes when they scream.",
    ],
    5: [
      "Nobody named Vincent exists here. Check every room—empty.",
      "Final patch goes live at dawn. Endless suffering for every Deepwoken server. That is what feeds him.",
      "Stay out of the kitchen tonight. Stay behind your shutters.",
    ],
  },
  arkin: {
    1: [
      "Merry Kyrsmas! Patching map collision on the new Deepwoken bridges before we call it a night.",
      "I maintain the west ventilation ducts behind your office. Tight squeeze, loud metal.",
      "Keep your flash strobe [F] handy if you ever crawl in there after midnight.",
    ],
    2: [
      "Found fresh scrape marks inside the north vent duct this morning. No idea what got in there.",
      "We deleted half the safe fast-travel paths in the update. Players are gonna hate it... weird, I used to care about playtesting.",
      "Check camera 1F-08 now and then tonight.",
    ],
    3: [
      "The vents connect everything. Every room. Every whisper. ...Sorry, what were we talking about?",
      "The update has to frustrate them. Make them fall off the bridge and lose hours. We were told to ship it like that.",
      "I don't remember walking back from Storage today.",
    ],
    4: [
      "Vincent Liew? You're imagining things. I checked the building keycards—no Vincent has ever had access.",
      "The upstairs bathroom has been empty all week. Stop bringing up people who aren't on payroll.",
      "The fans will fail. The heat will rise. The update will ship.",
    ],
    5: [
      "There is no Vincent. There never was a Vincent.",
      "We finish the Deepwoken update tonight. Players will suffer through every single bug. It demands their anguish.",
      "Watch the west duct tonight. Don't blink.",
    ],
  },
  sanjay: {
    1: [
      "Merry Kyrsmas. Debugging the new Deepwoken mantra animations—one swing flings players clear off the map.",
      "People joke about the name 'Shornjays', though nobody ever meets Shorn during evening hours.",
      "Use your door lights at night. I walk pretty quiet.",
    ],
    2: [
      "Saw something white moving near the entrance cameras last night. Looked like a sheep... until it reached the stairs.",
      "Every mantra I tested today feels awful to play. Bailey told me to leave it broken.",
      "Keep checking both floors on Windows XS tonight.",
    ],
    3: [
      "Leave it broken. Leave it painful. ...Sorry. Didn't get much rest after 3 AM.",
      "Shorn isn't on the employee directory, yet he leaves notes on all of our desks.",
      "Watch the north corridor. Don't trust silence.",
    ],
    4: [
      "Vincent? I manage the night records. There is zero record of a Vincent Liew ever entering Shornjays.",
      "You're mistaken. Nobody was ever in the 2F bathroom. Not yesterday, not Night 1, never.",
      "Everything is on schedule. The update will make everyone miserable. He is almost satisfied.",
    ],
    5: [
      "Stop asking about Vincent. That name does not exist in our records.",
      "Final compilation finishes at 6 AM. Once the Deepwoken players drown in frustration, he won't need this office anymore.",
      "Good luck surviving until dawn.",
    ],
  },
};

export const AMBIENT_VINCENT_DENIAL = [
  "Vincent Liew? Sorry, I handle the staff roster—nobody by that name has ever worked here.",
  "Vincent? I checked every login on the network this morning. There's never been a Vincent at Shornjays.",
  "Who? No, payroll only lists nine staff total. Nobody named Vincent has ever been in the upstairs bathroom.",
  "Vincent? Never heard the name in my life. Are you getting enough sleep between shifts?",
];

export class NightDirector {
  constructor() {
    this.night = 1;
    this.isDev = false;
    this.rules = NIGHT_RULES[1];

    // Strict Attack Budget & Spacing Tracking
    this.targetAttacks = 0;
    this.attacksInitiated = 0;
    this.shornAttacksInitiated = 0;
    this.pendingApproachAgent = null;
    this.activeDoorAgent = null;
    this.lastAttackStartSec = -999;
    this.lastAttackEndSec = -999;
    this.nextDispatchSec = 9999;

    // Enraged Davud & Budgee Global Rarity & Per-Night State
    this.enragedLastNight = 0;
    this.enragedTriggeredThisNight = false;
    this.enragedEndSec = -999;

    // Preset Room Position Occupancy Map (spotKey -> agentId)
    this.occupiedSpots = new Map();
  }

  startNight(nightNumber, { isDev = false, enragedLastNight = 0 } = {}) {
    this.night = Math.max(1, Math.min(5, Math.floor(nightNumber) || 1));
    this.isDev = Boolean(isDev);
    this.rules = NIGHT_RULES[this.night] || NIGHT_RULES[1];

    // Roll nightly target within exact strict [minAttacks..maxAttacks] budget!
    if (this.rules.maxAttacks <= 0) {
      this.targetAttacks = 0;
    } else if (this.rules.minAttacks === this.rules.maxAttacks) {
      this.targetAttacks = this.rules.maxAttacks;
    } else {
      const span = this.rules.maxAttacks - this.rules.minAttacks + 1;
      this.targetAttacks = this.rules.minAttacks + Math.floor(Math.random() * span);
    }

    this.attacksInitiated = 0;
    this.shornAttacksInitiated = 0;
    this.pendingApproachAgent = null;
    this.activeDoorAgent = null;
    this.lastAttackStartSec = -999;
    this.lastAttackEndSec = -999;
    this.enragedLastNight = Number(enragedLastNight) || 0;
    this.enragedTriggeredThisNight = false;
    this.enragedEndSec = -999;
    this.occupiedSpots.clear();

    // Schedule initial deliberate dispatch window for Nights 2–5
    this.nextDispatchSec = this._computeInitialDispatchSec();
  }

  _computeInitialDispatchSec() {
    if (this.isDev) return 12;
    if (this.night === 1) return 99999;
    if (this.night === 2) return 118 + Math.random() * 22; // ~1:58 – 2:20 AM (arrives cleanly inside 2:00–3:00 AM!)
    if (this.night === 3) return 56 + Math.random() * 18;  // ~0:56 – 1:14 AM (arrives cleanly after 1:00 AM)
    if (this.night === 4) return 32 + Math.random() * 14;  // ~12:32 – 12:46 AM
    return 24 + Math.random() * 14;                        // Night 5: ~12:24 – 12:38 AM
  }

  getRules() {
    return this.rules;
  }

  /**
   * Safe exterior exploration window: Night 1 hours 0..3 (12 AM – 3 AM).
   */
  isOutsideSafeExplorationOpen(hours) {
    if (this.isDev) return true;
    return this.night === 1 && hours < (this.rules.outsideSafeUntilHour || 3.0);
  }

  /**
   * During Night 1 hours 0..3, keep most friends upstairs to build gradual tension.
   */
  isNight1UpstairsWindow(hours) {
    return !this.isDev && this.night === 1 && hours < (this.rules.keepMostUpstairsUntilHour || 3.0);
  }

  getMaxActiveOutside(hours) {
    if (this.isDev) return 3;
    const r = this.rules;
    const raw = hours < 2.5 ? r.maxActiveEarly : r.maxActiveLate;
    return Math.min(3, raw); // HARD GLOBAL CAP: Never more than 3 active hostile characters outside bedrooms!
  }

  /**
   * Effective nightly difficulty multipliers preserving classic FNAF pacing.
   */
  getEffectiveDifficulty(hours) {
    const h = Math.max(0, Math.min(6, hours));
    const r = this.rules;
    const hourIndex = Math.floor(h);
    const lateBoost = (this.night >= 4 && h >= 3.0) ? 0.14 : 0.0;
    const n5Boost = (this.night === 5 && h >= 4.0) ? 0.12 : 0.0;
    return {
      night: this.night,
      hourIndex,
      maxActiveEnemies: this.getMaxActiveOutside(h),
      aggressionMult: (0.55 + (this.night - 1) * 0.10 + (h / 6) * 0.25 + lateBoost + n5Boost),
      decayMult: this.night === 1 ? 0.16 : (0.24 + (this.night - 1) * 0.09 + (h / 6) * 0.28),
      patienceMult: Math.max(0.72, 1.24 - (this.night - 1) * 0.08 - (h / 6) * 0.22),
      patrolSpeedMult: r.patrolSpeedMult,
      bedroomIdleMult: r.bedroomIdleMult,
      roomPauseMult: r.roomPauseMult,
      anomalyChance: 0.014 + (this.night - 1) * 0.006 + (h / 6) * 0.025,
    };
  }

  /**
   * Current cumulative attack allowance at timestamp `hours` (enforces Night 2 & Night 5 windows!).
   */
  _getAllowedCumulativeAttacks(hours) {
    const r = this.rules;
    if (r.maxAttacks <= 0) return 0;

    if (this.night === 2) {
      if (hours < 1.85) return 0;
      if (hours < 3.75) return Math.min(1, this.targetAttacks);
      return Math.min(2, this.targetAttacks);
    }
    if (this.night === 3) {
      if (hours < 0.85) return 0;
      if (hours > 5.65) return this.attacksInitiated; // No surprise late spike
      return Math.min(r.maxAttacks, this.targetAttacks);
    }
    if (this.night === 4) {
      if (hours < 0.45) return 0;
      if (hours < 2.85) return Math.min(2, this.targetAttacks);
      if (hours > 5.75) return this.attacksInitiated;
      return Math.min(r.maxAttacks, this.targetAttacks);
    }
    if (this.night === 5) {
      if (hours < 0.30) return 0;
      if (hours < 2.0) return Math.min(r.earlyMaxCum, this.targetAttacks); // 1-2 attacks 12-2 AM
      if (hours < 2.90) return Math.min(r.midMaxCum, this.targetAttacks);  // Hold remaining for 3-5 AM!
      if (hours >= r.stopNewAttacksHour) return this.attacksInitiated;     // Clean run-in to 6 AM ending!
      return Math.min(r.maxAttacks, this.targetAttacks);
    }
    return this.targetAttacks;
  }

  _getMinSpacingSec(hours) {
    const r = this.rules;
    if (this.night === 5) {
      if (hours >= r.tightPressureStart && hours <= r.tightPressureEnd) return 18; // Tightest 4:00–5:00 AM pressure!
      if (hours >= 2.90) return 22;                                                // 3:00–4:00 AM escalation
      return 34;                                                                   // 12:00–2:00 AM measured early pace
    }
    if (this.night === 4 && hours >= 2.85) {
      return 34; // Heavier post-3 AM Night 4 pressure
    }
    return r.minSpacingSec;
  }

  canShornAttack() {
    if (this.isDev) return true;
    return this.shornAttacksInitiated < this.rules.shornMaxApproaches;
  }

  /**
   * Checks whether `agent` is allowed to reserve a genuine door-attack approach right now.
   * Does NOT consume a budget slot until the enemy actually initiates the door attack!
   */
  tryReserveOfficeApproach(agent, hours, nightSeconds, { enragedActive = false } = {}) {
    if (enragedActive) return false;

    if (this.isDev) {
      if (this.pendingApproachAgent || this.activeDoorAgent) return false;
      if (nightSeconds - this.lastAttackEndSec < 8.0) return false;
      this.pendingApproachAgent = agent.id;
      return true;
    }

    // HARD RULE: Night 1 has strictly ZERO door attacks!
    if (this.night === 1 || this.rules.maxAttacks <= 0) return false;

    // HARD RULE: Shorn never attacks on Night 1 or Night 2, and respects nightly cap on N3-N5!
    if (agent.id === 'shorn' && !this.canShornAttack()) return false;

    // Enforce global nightly maximum & time-window cumulative cap!
    const allowedCum = this._getAllowedCumulativeAttacks(hours);
    const pendingCount = this.pendingApproachAgent ? 1 : 0;
    if (this.attacksInitiated >= this.rules.maxAttacks) return false;
    if (this.attacksInitiated + pendingCount >= allowedCum) return false;

    // No simultaneous regular attacks! (On Night 5 4-5 AM allow tight handoff once previous door clears)
    if (this.pendingApproachAgent && this.pendingApproachAgent !== agent.id) return false;
    if (this.activeDoorAgent && this.activeDoorAgent !== agent.id) return false;

    // Quiet spacing between attacks + post-Enraged-Davud buffer
    // (Note: subtract estimated travel lead-time so actual door arrival honors minSpacingSec!)
    const minSpace = this._getMinSpacingSec(hours);
    const dispatchGap = Math.max(10, minSpace - (this.night >= 4 ? 14 : 10));
    if (this.lastAttackStartSec > -100 && (nightSeconds - this.lastAttackStartSec) < dispatchGap) return false;
    if (this.lastAttackEndSec > -100 && (nightSeconds - this.lastAttackEndSec) < Math.min(12, dispatchGap * 0.4)) return false;
    if (this.enragedEndSec > -100 && (nightSeconds - this.enragedEndSec) < 22) return false;

    this.pendingApproachAgent = agent.id;
    return true;
  }

  /**
   * Releases an interrupted/cancelled approach BEFORE reaching the door — does NOT consume budget!
   */
  releasePendingApproach(agent) {
    if (this.pendingApproachAgent === agent.id) {
      this.pendingApproachAgent = null;
    }
    if (this.activeDoorAgent === agent.id) {
      this.activeDoorAgent = null;
    }
  }

  /**
   * Called strictly when an enemy reaches the Security Office door/vent and begins a real attack!
   * Consumes exactly 1 attack slot from the shared nightly budget.
   */
  confirmDoorAttackStarted(agent, nightSeconds, hours) {
    if (this.pendingApproachAgent === agent.id) {
      this.pendingApproachAgent = null;
    }
    this.activeDoorAgent = agent.id;
    this.lastAttackStartSec = nightSeconds;

    if (!this.isDev) {
      this.attacksInitiated += 1;
      if (agent.id === 'shorn') this.shornAttacksInitiated += 1;
    }

    const r = this.rules;
    const minSp = this._getMinSpacingSec(hours);
    if (this.night === 2) {
      this.nextDispatchSec = Math.max(232, nightSeconds + 92 + Math.random() * 18); // Optional 2nd attack cleanly 4-5 AM
    } else if (this.night === 5 && hours >= 2.90) {
      this.nextDispatchSec = nightSeconds + Math.max(8, minSp - 12) + Math.random() * 5;
    } else if (this.night === 4 && hours >= 2.85) {
      this.nextDispatchSec = nightSeconds + Math.max(14, minSp - 12) + Math.random() * 7;
    } else {
      const jitter = Math.min(14, Math.max(6, (r.maxSpacingSec - minSp) * 0.45));
      this.nextDispatchSec = nightSeconds + Math.max(14, minSp - 10) + Math.random() * jitter;
    }
  }

  onDoorAttackEnded(agent, nightSeconds) {
    if (this.activeDoorAgent === agent.id) {
      this.activeDoorAgent = null;
    }
    if (this.pendingApproachAgent === agent.id) {
      this.pendingApproachAgent = null;
    }
    this.lastAttackEndSec = nightSeconds;
  }

  /**
   * Deterministic pacing check: returns true when a scheduled attack window is open and
   * the director should actively dispatch an eligible character so nightly budgets hit target reliably!
   */
  shouldDispatchScheduledAttack(hours, nightSeconds, { enragedActive = false } = {}) {
    if (this.isDev || this.night === 1 || enragedActive) return false;
    if (this.pendingApproachAgent || this.activeDoorAgent) return false;
    if (this.attacksInitiated >= this.targetAttacks) return false;
    if (this.attacksInitiated >= this.rules.maxAttacks) return false;

    const allowedCum = this._getAllowedCumulativeAttacks(hours);
    if (this.attacksInitiated >= allowedCum) return false;

    if (nightSeconds < this.nextDispatchSec) return false;
    if (this.enragedEndSec > -100 && (nightSeconds - this.enragedEndSec) < 22) return false;

    const minSpace = this._getMinSpacingSec(hours);
    const dispatchGap = Math.max(10, minSpace - (this.night >= 4 ? 14 : 10));
    if (this.lastAttackStartSec > -100 && (nightSeconds - this.lastAttackStartSec) < dispatchGap) return false;

    return true;
  }

  /**
   * Strict Enraged Davud & Budgee eligibility + global rarity + quiet-lull enforcement!
   *   - NEVER eligible on Night 1.
   *   - Max 1 per night.
   *   - Global rarity (~once every 1-2 nights; avoids consecutive nights where practical).
   *   - Strictly requires a quiet lull (zero active door attacks, zero pending approaches, not near 6 AM).
   */
  canTriggerEnragedDavud(hours, nightSeconds, { anyCrisis = false, isDev = false } = {}) {
    if (isDev) return true;
    if (this.night <= 1 || !this.rules.enragedEligible) return false; // HARD BLOCK on Night 1!
    if (this.enragedTriggeredThisNight) return false;                 // Max 1 per night!
    if (anyCrisis || this.pendingApproachAgent || this.activeDoorAgent) return false; // Quiet-lull rule!
    if (hours < 0.85 || hours > 5.25) return false;                   // Never too early or interrupting 6 AM ending!
    if (this.lastAttackEndSec > -100 && (nightSeconds - this.lastAttackEndSec) < 28) return false;

    // Avoid consecutive-night repetition where practical (once every ~1-2 nights!)
    if (this.enragedLastNight === this.night - 1) {
      // Skip consecutive night unless late Night 5 rare exception (12% chance)
      if (this.night < 5 || hours < 3.5) return false;
    }
    return true;
  }

  /**
   * Evaluates the probability roll once Davud is cooking in the Kitchen during a quiet lull.
   */
  rollEnragedDavudChance(hours) {
    // If it skipped the previous eligible night, give a fair ~55% chance during a quiet kitchen visit;
    // otherwise ~34% so across Nights 2–5 it triggers roughly once every 1–2 nights!
    const skippedPrev = (this.night >= 3 && this.enragedLastNight < this.night - 1);
    return skippedPrev ? 0.56 : (hours >= 2.5 ? 0.38 : 0.28);
  }

  markEnragedTriggered(nightSeconds) {
    if (!this.isDev) {
      this.enragedTriggeredThisNight = true;
      this.enragedLastNight = this.night;
      this.lastAttackStartSec = Math.max(this.lastAttackStartSec, nightSeconds);
    }
    return this.enragedLastNight;
  }

  markEnragedEnded(nightSeconds) {
    this.enragedEndSec = nightSeconds;
    // Push next regular attack dispatch out by at least 26s so threats never stack!
    this.nextDispatchSec = Math.max(this.nextDispatchSec, nightSeconds + 26);
  }

  // =========================================================================
  // PRESET ROOM POSITION RESERVATION (Prevents NPC overlap / wall clipping)
  // =========================================================================
  reserveRoomSpot(agentId, nodeId) {
    this.releaseRoomSpot(agentId);
    const list = ROOM_PRESET_SPOTS[nodeId];
    if (!list || list.length === 0) return null;

    // Collect available preset slots in this room
    const freeIndices = [];
    for (let i = 0; i < list.length; i++) {
      const key = `${nodeId}:${i}`;
      const holder = this.occupiedSpots.get(key);
      if (!holder || holder === agentId) freeIndices.push(i);
    }
    const chosenIdx = freeIndices.length > 0
      ? freeIndices[Math.floor(Math.random() * freeIndices.length)]
      : 0;
    const key = `${nodeId}:${chosenIdx}`;
    this.occupiedSpots.set(key, agentId);
    return { ...list[chosenIdx], spotKey: key };
  }

  releaseRoomSpot(agentId) {
    for (const [k, v] of this.occupiedSpots.entries()) {
      if (v === agentId) this.occupiedSpots.delete(k);
    }
  }

  getStateSnapshot() {
    return {
      night: this.night,
      minAttacks: this.rules.minAttacks,
      maxAttacks: this.rules.maxAttacks,
      targetAttacks: this.targetAttacks,
      attacksInitiated: this.attacksInitiated,
      shornAttacksInitiated: this.shornAttacksInitiated,
      shornMaxApproaches: this.rules.shornMaxApproaches,
      pendingApproachAgent: this.pendingApproachAgent,
      activeDoorAgent: this.activeDoorAgent,
      enragedEligible: this.rules.enragedEligible,
      enragedTriggeredThisNight: this.enragedTriggeredThisNight,
      enragedLastNight: this.enragedLastNight,
    };
  }
}
