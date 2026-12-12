export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight';

export interface Exercise {
  id: string;
  name: string;
  equipment: Equipment;
  /** Smallest sensible load jump in kg. Dumbbells are per hand. */
  increment: number;
  muscles: string;
  cues: string[];
  /** Interchangeable options if the gym lacks equipment or something feels wrong. */
  alternatives?: string[];
  /** Weight entry label, e.g. "per hand" for dumbbells, "added" for weighted pull-ups. */
  loadNote?: string;
}

const list: Exercise[] = [
  // ---------- Bench family ----------
  {
    id: 'bench',
    name: 'Bench press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Chest, front delts, triceps',
    cues: [
      'Eyes under the bar. Squeeze the shoulder blades together and down, then keep them pinned for the whole set.',
      'Feet flat and planted. Build a moderate arch you can repeat every rep; glutes stay on the bench.',
      'Grip so forearms are vertical at the bottom (for most people, index or middle finger near the ring marks).',
      'Unrack with straight arms, let the bar settle over the shoulders, then take a big breath and brace.',
      'Lower under control to the lower chest or sternum, elbows slightly tucked (roughly 45 to 70 degrees).',
      'Touch, then press back and up toward the face while driving the feet into the floor. Lock out before the next breath.',
      'Competition style means a brief motionless pause on the chest. Pause your top singles and test attempts.'
    ]
  },
  {
    id: 'paused_bench',
    name: 'Paused bench press (2 count)',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Chest, front delts, triceps',
    cues: [
      'Same setup and grip as your competition bench.',
      'Lower to the same touch point, then hold the bar motionless on the chest for a slow "one, two".',
      'Stay tight during the pause: no sinking, no lost arch, no relaxed lats.',
      'Press hard off the chest. The goal is position and strength from a dead stop, not grinding reps.'
    ],
    alternatives: ['spoto_press', 'bench']
  },
  {
    id: 'spoto_press',
    name: 'Spoto press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Chest, front delts, triceps',
    cues: [
      'Competition grip and setup.',
      'Stop the bar 2 to 3 cm above the chest and hold for one second without touching.',
      'Press from the hover. Use this as a swap for the paused bench if you want a fresh stimulus after a plateau.'
    ],
    alternatives: ['paused_bench']
  },
  {
    id: 'cg_bench',
    name: 'Close-grip bench press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Triceps, chest, front delts',
    cues: [
      'Grip about one hand width narrower than competition grip (roughly shoulder width). Not so narrow that wrists bend.',
      'Same tight upper back and leg drive as the bench.',
      'Touch slightly lower on the chest with elbows more tucked; finish with a hard lockout.'
    ],
    alternatives: ['larsen_press', 'floor_press']
  },
  {
    id: 'larsen_press',
    name: 'Larsen press (feet up)',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Chest, triceps, front delts',
    cues: [
      'Competition grip, legs extended and off the floor, minimal arch.',
      'No leg drive, so the upper body has to stay stable on its own.',
      'Use about 85 to 90% of what you would use for the same reps on the regular bench.'
    ],
    alternatives: ['cg_bench']
  },
  {
    id: 'floor_press',
    name: 'Floor press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Triceps, chest',
    cues: [
      'Lie on the floor in a rack with the bar set low.',
      'Lower until the upper arms touch the floor, pause briefly, press to lockout.'
    ],
    alternatives: ['cg_bench']
  },
  {
    id: 'incline_db',
    name: 'Incline dumbbell press',
    equipment: 'dumbbell',
    increment: 2,
    loadNote: 'per hand',
    muscles: 'Upper chest, front delts, triceps',
    cues: [
      'Bench at 30 degrees. Shoulder blades back and down like the bench press.',
      'Lower until you feel a stretch in the chest, elbows slightly in front of the torso.',
      'Press up and slightly in. Leave the reps in reserve that the RPE target asks for.'
    ],
    alternatives: ['incline_bb', 'machine_chest_press']
  },
  {
    id: 'incline_bb',
    name: 'Incline barbell press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Upper chest, front delts, triceps',
    cues: ['Bench at 30 degrees, slightly narrower grip than flat bench.', 'Touch the upper chest, press back over the shoulders.'],
    alternatives: ['incline_db']
  },
  {
    id: 'machine_chest_press',
    name: 'Machine chest press',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Chest, front delts, triceps',
    cues: ['Handles level with mid chest.', 'Controlled stretch, smooth press, no bouncing at the bottom.'],
    alternatives: ['incline_db']
  },

  // ---------- Shoulders ----------
  {
    id: 'db_ohp',
    name: 'Seated dumbbell shoulder press',
    equipment: 'dumbbell',
    increment: 2,
    loadNote: 'per hand',
    muscles: 'Front and side delts, triceps',
    cues: [
      'Bench upright or one notch back. Ribs down, glutes on the seat.',
      'Lower the dumbbells to about ear height, then press up without clanging them together.'
    ],
    alternatives: ['machine_shoulder_press', 'ohp']
  },
  {
    id: 'ohp',
    name: 'Standing overhead press',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Front and side delts, triceps',
    cues: ['Grip just outside shoulders, glutes and abs braced.', 'Press in a straight line, head through at lockout.'],
    alternatives: ['db_ohp']
  },
  {
    id: 'machine_shoulder_press',
    name: 'Machine shoulder press',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Front and side delts, triceps',
    cues: ['Seat so the handles start near shoulder height.', 'Press smoothly to just short of a hard lockout.'],
    alternatives: ['db_ohp']
  },
  {
    id: 'lateral_raise',
    name: 'Dumbbell lateral raise',
    equipment: 'dumbbell',
    increment: 1,
    loadNote: 'per hand',
    muscles: 'Side delts',
    cues: [
      'Slight forward lean, soft elbows.',
      'Raise out to the side until the arms are about parallel to the floor, lead with the elbows.',
      'Lower slowly. Light weight, strict reps, no swinging.'
    ],
    alternatives: ['cable_lateral_raise']
  },
  {
    id: 'cable_lateral_raise',
    name: 'Cable lateral raise',
    equipment: 'cable',
    increment: 1.25,
    muscles: 'Side delts',
    cues: ['Cable at hand height, working arm crossing in front of the body.', 'Raise to shoulder height, lower under control.'],
    alternatives: ['lateral_raise']
  },
  {
    id: 'rear_delt_fly',
    name: 'Reverse pec deck',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Rear delts, mid traps',
    cues: [
      'Handles at shoulder height, chest against the pad.',
      'Sweep the arms back in a wide arc, think "hands far away", pause briefly, return slowly.'
    ],
    alternatives: ['face_pull', 'db_rear_delt_fly']
  },
  {
    id: 'db_rear_delt_fly',
    name: 'Bent-over dumbbell rear delt fly',
    equipment: 'dumbbell',
    increment: 1,
    loadNote: 'per hand',
    muscles: 'Rear delts',
    cues: ['Hinge until the torso is near parallel, soft elbows.', 'Raise out to the side, pinkies slightly up, no torso swing.'],
    alternatives: ['rear_delt_fly', 'face_pull']
  },
  {
    id: 'face_pull',
    name: 'Cable face pull',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Rear delts, external rotators, mid traps',
    cues: ['Rope at forehead height.', 'Pull toward the face, elbows high, finish with knuckles pointing back.'],
    alternatives: ['rear_delt_fly']
  },

  // ---------- Back ----------
  {
    id: 'cs_row',
    name: 'Chest-supported row',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Lats, rhomboids, mid traps, rear delts',
    cues: [
      'Chest on the pad the whole set so the lower back does not help.',
      'Pull the elbows back past the torso, squeeze the shoulder blades together for a beat.',
      'A strong upper back gives the bench a stable base: control every rep.'
    ],
    alternatives: ['bb_row', 'seal_row', 'tbar_row']
  },
  {
    id: 'bb_row',
    name: 'Barbell row',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Lats, rhomboids, traps, rear delts, spinal erectors',
    cues: ['Hinge to about 45 degrees, flat back, brace.', 'Pull to the lower ribs, no hip thrust to start the rep.'],
    alternatives: ['cs_row', 'seal_row']
  },
  {
    id: 'seal_row',
    name: 'Seal row',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Lats, rhomboids, mid traps',
    cues: ['Lie face down on a raised bench.', 'Row the bar to the bench underside, full stretch at the bottom.'],
    alternatives: ['cs_row']
  },
  {
    id: 'tbar_row',
    name: 'T-bar row',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Lats, rhomboids, traps',
    cues: ['Chest on the pad if your machine has one.', 'Drive elbows back, pause at the top.'],
    alternatives: ['cs_row']
  },
  {
    id: 'lat_pulldown',
    name: 'Lat pulldown',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Lats, biceps, lower traps',
    cues: [
      'Grip just outside shoulder width, thighs locked under the pad.',
      'Lean back slightly, pull the bar to the upper chest by driving the elbows down.',
      'Full stretch at the top on every rep.'
    ],
    alternatives: ['pullup', 'single_arm_pulldown']
  },
  {
    id: 'pullup',
    name: 'Pull-up (weighted if needed)',
    equipment: 'bodyweight',
    increment: 2.5,
    loadNote: 'added load',
    muscles: 'Lats, biceps, lower traps',
    cues: ['Dead hang start, shoulders down first.', 'Pull until the chin clears the bar. Add weight when you exceed the rep range.'],
    alternatives: ['lat_pulldown']
  },
  {
    id: 'single_arm_pulldown',
    name: 'Single-arm cable pulldown',
    equipment: 'cable',
    increment: 1.25,
    muscles: 'Lats',
    cues: ['Kneel or sit facing the cable.', 'Pull the elbow down to the hip, let the arm reach up fully on the way back.'],
    alternatives: ['lat_pulldown']
  },
  {
    id: 'cable_row',
    name: 'Seated cable row (neutral grip)',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Lats, rhomboids, mid traps',
    cues: ['Chest tall, slight forward reach at the start.', 'Pull to the belly button, pause, return under control.'],
    alternatives: ['cs_row', 'db_row']
  },
  {
    id: 'db_row',
    name: 'One-arm dumbbell row',
    equipment: 'dumbbell',
    increment: 2,
    loadNote: 'per hand',
    muscles: 'Lats, rhomboids',
    cues: ['One hand and knee on the bench, flat back.', 'Pull the dumbbell toward the hip, full stretch at the bottom.'],
    alternatives: ['cable_row']
  },

  // ---------- Arms ----------
  {
    id: 'oh_triceps_ext',
    name: 'Overhead cable triceps extension',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Triceps (long head emphasis)',
    cues: [
      'Rope attachment, face away from the stack, staggered stance.',
      'Let the elbows bend fully behind the head for a deep stretch, then extend to lockout.'
    ],
    alternatives: ['skull_crusher', 'db_oh_ext']
  },
  {
    id: 'db_oh_ext',
    name: 'Overhead dumbbell triceps extension',
    equipment: 'dumbbell',
    increment: 2,
    muscles: 'Triceps',
    cues: ['Hold one dumbbell with both hands overhead.', 'Lower behind the head, elbows pointing up, extend fully.'],
    alternatives: ['oh_triceps_ext']
  },
  {
    id: 'skull_crusher',
    name: 'EZ-bar skull crusher',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Triceps',
    cues: ['Lower the bar toward the forehead or just behind the head.', 'Elbows stay roughly in place, extend to lockout.'],
    alternatives: ['oh_triceps_ext', 'pushdown']
  },
  {
    id: 'pushdown',
    name: 'Triceps pushdown',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Triceps',
    cues: ['Elbows pinned at your sides.', 'Push to full lockout and squeeze, let the forearms come up to about parallel.'],
    alternatives: ['skull_crusher', 'dips']
  },
  {
    id: 'dips',
    name: 'Dips',
    equipment: 'bodyweight',
    increment: 2.5,
    loadNote: 'added load',
    muscles: 'Triceps, chest, front delts',
    cues: ['Upright torso for triceps.', 'Only go as deep as your shoulders tolerate comfortably.'],
    alternatives: ['pushdown']
  },
  {
    id: 'ez_curl',
    name: 'EZ-bar curl',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Biceps',
    cues: ['Upper arms still, no hip swing.', 'Full extension at the bottom, squeeze at the top.'],
    alternatives: ['db_curl', 'cable_curl']
  },
  {
    id: 'db_curl',
    name: 'Incline dumbbell curl',
    equipment: 'dumbbell',
    increment: 1,
    loadNote: 'per hand',
    muscles: 'Biceps (long head)',
    cues: ['Bench at 45 to 60 degrees, arms hanging straight down.', 'Curl without letting the elbows drift forward.'],
    alternatives: ['ez_curl']
  },
  {
    id: 'cable_curl',
    name: 'Cable curl',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Biceps',
    cues: ['Elbows by your sides.', 'Smooth curl, slow lowering.'],
    alternatives: ['ez_curl']
  },
  {
    id: 'hammer_curl',
    name: 'Hammer curl',
    equipment: 'dumbbell',
    increment: 1,
    loadNote: 'per hand',
    muscles: 'Brachialis, brachioradialis (forearm), biceps',
    cues: ['Neutral grip, thumbs up.', 'Curl without swinging. This one does double duty for the forearms.'],
    alternatives: ['rope_hammer_curl']
  },
  {
    id: 'rope_hammer_curl',
    name: 'Rope hammer curl',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Brachialis, brachioradialis',
    cues: ['Rope on a low pulley, thumbs up.', 'Curl to the chest, lower under control.'],
    alternatives: ['hammer_curl']
  },
  {
    id: 'wrist_curl',
    name: 'Wrist curl + reverse wrist curl',
    equipment: 'dumbbell',
    increment: 1,
    loadNote: 'per hand',
    muscles: 'Forearm flexors and extensors',
    cues: [
      'Forearms on your thighs or a bench. One set is palms-up curls, then straight into palms-down.',
      'Log the palms-up weight. Full range, slow tempo.'
    ],
    alternatives: ['reverse_curl']
  },
  {
    id: 'reverse_curl',
    name: 'Reverse-grip EZ curl',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Brachioradialis, forearm extensors',
    cues: ['Overhand grip on an EZ bar.', 'Curl without letting the wrists bend back.'],
    alternatives: ['wrist_curl']
  },

  // ---------- Legs ----------
  {
    id: 'squat',
    name: 'Back squat',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Quads, glutes, adductors',
    cues: [
      'Bar on the upper back, hands as close as your shoulders allow, upper back tight.',
      'Big breath into the belly, brace, then sit down between the hips with knees tracking over the toes.',
      'Hit depth you can repeat (hip crease at or below the knee), drive up keeping the chest and hips rising together.'
    ],
    alternatives: ['safety_bar_squat', 'hack_squat']
  },
  {
    id: 'safety_bar_squat',
    name: 'Safety bar squat',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Quads, glutes, upper back',
    cues: ['Handles held lightly, chest up.', 'Same depth and bracing as the back squat. Kinder to sore shoulders after heavy bench.'],
    alternatives: ['squat']
  },
  {
    id: 'deadlift',
    name: 'Deadlift (conventional or sumo)',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Glutes, hamstrings, back, quads',
    cues: [
      'Use whichever stance you pull strongest and most comfortably with, then keep it for the whole program.',
      'Bar over mid foot, shins to the bar, lats tight ("protect the armpits"), brace.',
      'Push the floor away, keep the bar against the legs, finish by standing tall without leaning back.',
      'Reset briefly between reps. No bouncing.'
    ],
    alternatives: ['trap_bar_deadlift']
  },
  {
    id: 'trap_bar_deadlift',
    name: 'Trap bar deadlift',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Quads, glutes, hamstrings, back',
    cues: ['Stand centred, grip the handles, hips slightly lower than a conventional pull.', 'Drive up through the whole foot.'],
    alternatives: ['deadlift']
  },
  {
    id: 'rdl',
    name: 'Romanian deadlift',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Hamstrings, glutes',
    cues: [
      'Start standing. Soft knees, push the hips straight back, bar sliding down the thighs.',
      'Go as low as you can with a flat back (usually just below the knee), feel the hamstrings stretch.',
      'Squeeze the glutes to return. No touching the floor.'
    ],
    alternatives: ['db_rdl', 'good_morning']
  },
  {
    id: 'db_rdl',
    name: 'Dumbbell Romanian deadlift',
    equipment: 'dumbbell',
    increment: 2,
    loadNote: 'per hand',
    muscles: 'Hamstrings, glutes',
    cues: ['Same hinge as the barbell version, dumbbells close to the legs.'],
    alternatives: ['rdl']
  },
  {
    id: 'good_morning',
    name: 'Good morning',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Hamstrings, glutes, spinal erectors',
    cues: ['Bar on the upper back, soft knees.', 'Hinge until you feel the hamstrings, keep the back flat.'],
    alternatives: ['rdl']
  },
  {
    id: 'leg_press',
    name: 'Leg press',
    equipment: 'machine',
    increment: 5,
    muscles: 'Quads, glutes',
    cues: ['Feet mid platform, shoulder width.', 'Lower until the knees are well bent without the lower back peeling off the pad.'],
    alternatives: ['hack_squat', 'bulgarian_split_squat']
  },
  {
    id: 'hack_squat',
    name: 'Hack squat',
    equipment: 'machine',
    increment: 5,
    muscles: 'Quads, glutes',
    cues: ['Back flat on the pad, feet slightly forward.', 'Sink deep with control, drive up without locking out hard.'],
    alternatives: ['front_squat', 'leg_press', 'bulgarian_split_squat']
  },
  {
    id: 'front_squat',
    name: 'Front squat',
    equipment: 'barbell',
    increment: 2.5,
    muscles: 'Quads, upper back',
    cues: ['Bar on the front delts, elbows high.', 'Sit straight down, stay upright.'],
    alternatives: ['hack_squat']
  },
  {
    id: 'bulgarian_split_squat',
    name: 'Bulgarian split squat',
    equipment: 'dumbbell',
    increment: 2,
    loadNote: 'per hand',
    muscles: 'Quads, glutes',
    cues: ['Rear foot on a bench, front foot far enough forward that the heel stays down.', 'Log reps per leg.'],
    alternatives: ['leg_press']
  },
  {
    id: 'leg_curl',
    name: 'Seated or lying leg curl',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Hamstrings',
    cues: ['Knee joint lined up with the machine pivot.', 'Curl fully, pause, lower slowly. Seated version gives a better stretch if available.'],
    alternatives: ['nordic_curl']
  },
  {
    id: 'nordic_curl',
    name: 'Nordic curl (assisted)',
    equipment: 'bodyweight',
    increment: 0,
    muscles: 'Hamstrings',
    cues: ['Anchor the ankles, lower the body as slowly as you can, push back up with the hands.'],
    alternatives: ['leg_curl']
  },
  {
    id: 'leg_extension',
    name: 'Leg extension',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Quads',
    cues: ['Knee lined up with the pivot.', 'Extend fully, squeeze, lower under control.'],
    alternatives: ['sissy_squat']
  },
  {
    id: 'sissy_squat',
    name: 'Sissy squat (assisted)',
    equipment: 'bodyweight',
    increment: 0,
    muscles: 'Quads',
    cues: ['Hold a support, lean back as the knees travel forward.'],
    alternatives: ['leg_extension']
  },
  {
    id: 'hip_thrust',
    name: 'Barbell hip thrust',
    equipment: 'barbell',
    increment: 5,
    muscles: 'Glutes',
    cues: ['Upper back on a bench, bar padded over the hips.', 'Drive up until hips are level with the knees, chin tucked, pause at the top.'],
    alternatives: ['glute_bridge_machine']
  },
  {
    id: 'glute_bridge_machine',
    name: 'Machine hip thrust',
    equipment: 'machine',
    increment: 5,
    muscles: 'Glutes',
    cues: ['Same pattern as the barbell version.'],
    alternatives: ['hip_thrust']
  },
  {
    id: 'standing_calf',
    name: 'Standing calf raise',
    equipment: 'machine',
    increment: 5,
    muscles: 'Calves (gastrocnemius)',
    cues: ['Knees straight. Full stretch at the bottom with a one second pause, rise as high as possible.'],
    alternatives: ['leg_press_calf']
  },
  {
    id: 'leg_press_calf',
    name: 'Calf press on leg press',
    equipment: 'machine',
    increment: 5,
    muscles: 'Calves',
    cues: ['Balls of the feet on the platform edge, knees straight.', 'Full stretch, full squeeze.'],
    alternatives: ['standing_calf']
  },
  {
    id: 'seated_calf',
    name: 'Seated calf raise',
    equipment: 'machine',
    increment: 2.5,
    muscles: 'Calves (soleus)',
    cues: ['Knees bent under the pad.', 'Pause in the stretch, rise fully.'],
    alternatives: ['standing_calf']
  },

  // ---------- Core ----------
  {
    id: 'cable_crunch',
    name: 'Cable crunch',
    equipment: 'cable',
    increment: 2.5,
    muscles: 'Abs',
    cues: ['Kneel, rope by the head.', 'Curl the ribs toward the pelvis; the hips stay still.'],
    alternatives: ['weighted_crunch', 'ab_wheel']
  },
  {
    id: 'weighted_crunch',
    name: 'Weighted decline crunch',
    equipment: 'dumbbell',
    increment: 2.5,
    muscles: 'Abs',
    cues: ['Plate on the chest, curl up through the spine.'],
    alternatives: ['cable_crunch']
  },
  {
    id: 'hanging_leg_raise',
    name: 'Hanging knee or leg raise',
    equipment: 'bodyweight',
    increment: 0,
    muscles: 'Abs, hip flexors',
    cues: ['Dead hang, no swinging.', 'Curl the pelvis up at the top, not just the legs. Progress from knees to straight legs.'],
    alternatives: ['ab_wheel', 'cable_crunch']
  },
  {
    id: 'ab_wheel',
    name: 'Ab wheel rollout',
    equipment: 'bodyweight',
    increment: 0,
    muscles: 'Abs, core anti-extension',
    cues: ['From the knees, roll out only as far as you can keep the lower back from sagging.'],
    alternatives: ['hanging_leg_raise']
  }
];

export const EXERCISES: Record<string, Exercise> = Object.fromEntries(list.map((e) => [e.id, e]));

export function exerciseName(id: string): string {
  return EXERCISES[id]?.name ?? id;
}
