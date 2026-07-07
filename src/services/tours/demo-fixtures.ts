/** Marker prefix on tour demo brain dumps for idempotent re-fetch. */
export const TOUR_DEMO_DUMP_MARKER = "[[kyro-tour-demo]]";

export const TOUR_DEMO_GOAL_TITLE = "[Tour demo] Get life admin under control";

export const TOUR_DEMO_UNLOAD_TEXT = `Okay brain dump time I guess… I keep forgetting to call the dentist and my mom's birthday is next Sunday and I need a gift idea. Also I had this random thought about an app that splits chores with roommates fairly?? And I really want to learn basic cooking so I stop ordering takeout every night. Oh and I made it to the gym once this week which felt huge.`;

export const TOUR_DEMO_FOLLOW_UP_TITLE = "Call dentist about cleaning";

export type TourDemoItemFixture = {
  content: string;
  classification:
    | "goal"
    | "task"
    | "reminder"
    | "journal_entry"
    | "memory"
    | "idea"
    | "none";
  suggested_title: string;
  reasoning: string;
  suggest_reminder_at?: string | null;
  action_status: "pending" | "auto_applied";
};

export const TOUR_DEMO_ITEMS: TourDemoItemFixture[] = [
  {
    content: "random thought about an app that splits chores with roommates fairly",
    classification: "idea",
    suggested_title: "Roommate chore-splitting app",
    reasoning: "Sounds like a product idea worth saving to Ideas.",
    action_status: "pending",
  },
  {
    content: "keep forgetting to call the dentist",
    classification: "task",
    suggested_title: TOUR_DEMO_FOLLOW_UP_TITLE,
    reasoning: "Quick admin task — pick when you want to do it.",
    action_status: "pending",
  },
  {
    content: "mom's birthday is next Sunday need a gift idea",
    classification: "reminder",
    suggested_title: "Mom's birthday gift",
    reasoning: "Time-sensitive — I'll remind you before Sunday.",
    action_status: "pending",
  },
  {
    content: "learn basic cooking so I stop ordering takeout every night",
    classification: "goal",
    suggested_title: "Learn basic cooking",
    reasoning: "Bigger ambition — could become a goal with milestones.",
    action_status: "pending",
  },
  {
    content: "made it to the gym once this week which felt huge",
    classification: "journal_entry",
    suggested_title: "Gym win this week",
    reasoning: "Reflective moment — good for your journal.",
    action_status: "pending",
  },
];

export const TOUR_DEMO_TASK_TITLES = [
  "[Tour demo] Reply to landlord email",
  "[Tour demo] Sort laundry pile",
] as const;

export const TOUR_DEMO_REMINDER_CONTENT =
  "[Tour demo] Water the plants — Kyro can email you when it's due";
