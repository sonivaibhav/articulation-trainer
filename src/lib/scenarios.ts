import type { FrameworkId, RoundPlan, Scenario, ScenarioCategory } from "./types";
import { getFramework } from "./frameworks";

export const CATEGORY_LABELS: Record<ScenarioCategory, string> = {
  updates: "Status updates",
  asks: "Asks and escalations",
  "bad-news": "Bad news and risk",
  recommendations: "Recommendations",
  pushback: "Pushback",
  stories: "Stories and interviews",
  pitches: "Pitches and vision",
  people: "Feedback and people",
  presence: "Introductions and presence",
};

export const CATEGORY_ORDER: ScenarioCategory[] = [
  "updates",
  "asks",
  "bad-news",
  "recommendations",
  "pushback",
  "stories",
  "pitches",
  "people",
  "presence",
];

type Row = [
  id: string,
  category: ScenarioCategory,
  framework: FrameworkId,
  title: string,
  situation: string,
  task: string,
  curveball: string,
];

/**
 * The built-in scenario library. Ids are stable: they are stored with past
 * sessions and used to avoid repeating a scenario too soon.
 */
const ROWS: Row[] = [
  // ---- Status updates -------------------------------------------------
  [
    "upd-launch-status", "updates", "bluf", "Where are we on the launch?",
    "Your VP stops you in the hallway and asks where the launch stands. You are one week behind because a vendor integration slipped, and you have a recovery plan.",
    "Give the status so they could repeat it to the CEO.",
    "So do we hit the date or not? Yes or no.",
  ],
  [
    "upd-quarter-recap", "updates", "wsn", "Your quarter in two minutes",
    "You have two minutes at the leadership meeting to summarise your team's quarter: two clear wins and one miss.",
    "Summarise the quarter and what it means for the next one.",
    "What is the one number I should remember from that?",
  ],
  [
    "upd-metric-drop", "updates", "wsn", "Explain the metric drop",
    "A key weekly metric fell 8% last week. You found the cause: a bug that was fixed yesterday. Your director wants to understand.",
    "Explain what happened and where things stand now.",
    "How do we know it will not happen again?",
  ],
  [
    "upd-handover", "updates", "pyramid", "Handover before time off",
    "You are away for two weeks from tomorrow. A colleague is covering for you and has five minutes now.",
    "Brief them on the three things that matter while you are out.",
    "If I can only keep one of those moving, which one?",
  ],
  [
    "upd-customer-escalation", "updates", "bluf", "Customer escalation update",
    "A major customer escalated a billing error last week. You fixed the root cause and issued a credit. Your director asks for an update.",
    "Update them on the customer and what is still open.",
    "Is this customer still at risk of leaving?",
  ],
  [
    "upd-budget-check", "updates", "bluf", "Budget check-in",
    "You are 15% over budget on contractor spend with one quarter to go. Finance asks for a status in the monthly review.",
    "Give the budget status and how you will land the year.",
    "What would you cut first to get back on plan?",
  ],
  [
    "upd-meeting-recap", "updates", "bluf", "Recap for an absent boss",
    "Your boss missed this morning's planning meeting. They have two minutes between calls.",
    "Tell them what was decided and what needs their input.",
    "Did anyone disagree with that decision?",
  ],
  [
    "upd-first-90-days", "updates", "pyramid", "Your first 90 days",
    "You are three months into a new role. Your manager's manager asks how it is going.",
    "Summarise what you have learned, what you have changed and what comes next.",
    "What has surprised you most?",
  ],

  // ---- Asks and escalations -------------------------------------------
  [
    "ask-headcount", "asks", "bluf", "Ask for two more people",
    "Your team cannot deliver the committed roadmap at its current size. You need two more people and you have a slot with your VP.",
    "Make the ask.",
    "What happens if I can only give you one?",
  ],
  [
    "ask-extension", "asks", "bluf", "Ask for more time",
    "A deliverable due Friday needs another week to be done properly. The stakeholder is senior and impatient.",
    "Ask for the extension and say what they get in return.",
    "What can you give me by Friday, then?",
  ],
  [
    "ask-tool-budget", "asks", "psb", "Ask for budget for a tool",
    "A tool that costs 40,000 a year would save your team about ten hours a week. Your director controls the budget.",
    "Ask them to approve it.",
    "Why can we not build this ourselves?",
  ],
  [
    "ask-unblock", "asks", "bluf", "Escalate a blocker",
    "Another team's work has been stuck for three weeks and now blocks your launch. You are escalating to the VP you both report to.",
    "Escalate it without blaming anyone.",
    "Have you spoken to their lead directly?",
  ],
  [
    "ask-decision", "asks", "pyramid", "Force a decision",
    "The executive team must choose: ship on time with fewer features, or slip a month for the full scope. They keep deferring.",
    "Lay out the choice and ask for a decision today.",
    "Which would you choose if this were your company?",
  ],
  [
    "ask-promotion", "asks", "prep", "Make the case for your promotion",
    "It is your annual review. You believe you have been working at the next level for a year.",
    "Make the case for your promotion.",
    "What is your biggest gap for that level?",
  ],
  [
    "ask-deprioritise", "asks", "bluf", "Ask to drop something",
    "Your team is committed to three projects and can deliver two well. Your manager has not noticed yet.",
    "Ask to drop or delay one, and say which.",
    "What does dropping it cost us?",
  ],
  [
    "ask-sponsor", "asks", "psb", "Ask for an executive sponsor",
    "You run a cross-team initiative that keeps stalling because nobody senior owns it. You have ten minutes with an executive you barely know.",
    "Ask them to sponsor it.",
    "What exactly would you need from me each month?",
  ],

  // ---- Bad news and risk ----------------------------------------------
  [
    "bad-launch-slip", "bad-news", "bluf", "The launch will slip",
    "The launch will slip three weeks because the security review failed. You are telling the leadership team this afternoon.",
    "Deliver the news and the plan.",
    "Who is accountable for this?",
  ],
  [
    "bad-incident", "bad-news", "wsn", "Incident summary",
    "A 40-minute outage hit your most important customer flow this morning. It is resolved. The executive staff meeting starts now.",
    "Brief them on the incident.",
    "How much did this cost us?",
  ],
  [
    "bad-missed-target", "bad-news", "wsn", "You missed the target",
    "Your team missed its quarterly target by 12%. Your boss's boss asks you to explain.",
    "Explain the miss and what changes.",
    "Why should I believe next quarter will be different?",
  ],
  [
    "bad-resignation", "bad-news", "bluf", "A key person is leaving",
    "Your most senior team member resigned today and leaves in two weeks. Your VP does not know yet.",
    "Tell your VP and share your plan.",
    "Could we have seen this coming?",
  ],
  [
    "bad-early-risk", "bad-news", "bluf", "Flag a risk early",
    "You see a one-in-three chance that a supplier will deliver late. Nothing has gone wrong yet.",
    "Raise the risk with your director without sounding alarmist.",
    "What do you want me to do about it today?",
  ],
  [
    "bad-own-mistake", "bad-news", "wsn", "Own a mistake",
    "You sent a pricing email to the wrong customer segment yesterday. About 400 customers saw a price that is not theirs.",
    "Tell your manager what happened and how you are fixing it.",
    "How did this get past review?",
  ],
  [
    "bad-stop-project", "bad-news", "prep", "Recommend stopping a project",
    "Your team has spent six months on a project. The data now says it will not reach its goals.",
    "Recommend stopping it.",
    "What do we tell the people who built it?",
  ],

  // ---- Recommendations ------------------------------------------------
  [
    "rec-vendor", "recommendations", "pyramid", "Recommend a vendor",
    "You evaluated three vendors over the last month. The steering committee wants your recommendation.",
    "Recommend one and say why.",
    "What is the biggest risk with your pick?",
  ],
  [
    "rec-build-buy", "recommendations", "prep", "Build or buy",
    "Your team could build an internal tool in four months or buy one that covers 80% of the need today.",
    "Take a position and defend it.",
    "What do we lose with the missing 20%?",
  ],
  [
    "rec-one-bet", "recommendations", "prep", "Only one gets funded",
    "Leadership can fund one of your three proposals next year and asks which one.",
    "Pick one and make the case.",
    "What do we lose by not doing the other two?",
  ],
  [
    "rec-hire", "recommendations", "prep", "Recommend a hire",
    "You interviewed two finalists for an important role. The hiring manager wants your view before deciding.",
    "Recommend one candidate.",
    "What is your one concern about them?",
  ],
  [
    "rec-kill-meeting", "recommendations", "psb", "Replace a meeting",
    "Your team's weekly status meeting takes an hour and rarely changes a decision.",
    "Propose replacing it with something better.",
    "What if people stop talking to each other?",
  ],
  [
    "rec-price", "recommendations", "pyramid", "Recommend a price increase",
    "You believe your product or service is under-priced by about 10%.",
    "Recommend the increase to the people who own the number.",
    "How many customers will we lose?",
  ],
  [
    "rec-office-days", "recommendations", "prep", "Give your honest view",
    "Your CEO asks for your honest opinion on moving from two office days a week to four.",
    "Give your view and the reason behind it.",
    "If we do it anyway, how do we make it work?",
  ],
  [
    "rec-ai-rollout", "recommendations", "pyramid", "Roll out an AI assistant",
    "Your department is deciding whether to give everyone an AI assistant this quarter.",
    "Recommend whether to do it, and how.",
    "What is the risk to our data?",
  ],

  // ---- Pushback -------------------------------------------------------
  [
    "push-late-request", "pushback", "prep", "Say no to a late request",
    "A senior stakeholder wants a new feature added two weeks before launch.",
    "Say no and offer an alternative.",
    "So you are telling me it is impossible?",
  ],
  [
    "push-disagree-boss", "pushback", "prep", "Disagree with your boss",
    "In a meeting, your boss proposes cutting testing time to hit a date. You think that is a mistake.",
    "Disagree, respectfully and clearly, in the room.",
    "We have done it before and it was fine. What is different now?",
  ],
  [
    "push-estimate", "pushback", "pyramid", "Defend your estimate",
    "An executive says your six-month estimate is far too long.",
    "Defend it.",
    "What could you deliver in three months?",
  ],
  [
    "push-scope", "pushback", "bluf", "Stop the scope creep",
    "A project has gained four new requirements since kickoff and the date has not moved. The sponsor is in the room.",
    "Name the problem and ask for a trade-off.",
    "Which of the four would you cut?",
  ],
  [
    "push-flaw", "pushback", "prep", "Raise a flaw in a popular idea",
    "Everyone in the room loves a new idea. You see a serious flaw in it.",
    "Raise the flaw without killing the energy.",
    "Do you have a better idea?",
  ],
  [
    "push-decline", "pushback", "bluf", "Decline extra work",
    "A peer asks you to take over their project while they move to something new. You do not have the capacity.",
    "Decline clearly and stay on good terms.",
    "Can you take at least part of it?",
  ],
  [
    "push-unfair", "pushback", "prep", "Answer unfair criticism",
    "In a review, a director says your team never delivers on time. Your record says otherwise.",
    "Respond calmly, with facts.",
    "Then why does it feel that way to everyone else?",
  ],

  // ---- Stories and interviews -----------------------------------------
  [
    "story-ambiguity", "stories", "star", "Leading through ambiguity",
    "An interviewer asks: tell me about a time you had to lead when the goal was unclear.",
    "Tell one real story from your own work.",
    "What would you do differently now?",
  ],
  [
    "story-failure", "stories", "star", "A failure you own",
    "An interviewer asks: tell me about your biggest professional failure.",
    "Tell the story and what you took from it.",
    "How do I know you would not repeat it?",
  ],
  [
    "story-conflict", "stories", "star", "A conflict with a colleague",
    "An interviewer asks: tell me about a serious disagreement with a colleague and how it ended.",
    "Tell the story fairly.",
    "What would the other person say about it?",
  ],
  [
    "story-influence", "stories", "star", "Influence without authority",
    "An interviewer asks: tell me about a time you got something done without having the authority to demand it.",
    "Tell one real story.",
    "How do you know it was your influence and not luck?",
  ],
  [
    "story-proud", "stories", "star", "Your proudest result",
    "A senior leader you admire asks what you are proudest of in your career so far.",
    "Tell the story behind one result.",
    "What part of that was the team and what part was you?",
  ],
  [
    "story-incomplete-data", "stories", "star", "A call with incomplete data",
    "An interviewer asks: tell me about a decision you had to make without enough information.",
    "Tell the story and how you decided.",
    "What would have changed your mind?",
  ],
  [
    "story-changed-mind", "stories", "star", "A time you changed your mind",
    "An interviewer asks: tell me about a time you were wrong and changed your position.",
    "Tell the story.",
    "What did it cost you to admit it?",
  ],

  // ---- Pitches and vision ---------------------------------------------
  [
    "pitch-elevator", "pitches", "psb", "The elevator question",
    "You step into an elevator with your CEO, who asks what you are working on.",
    "Answer before the doors open again.",
    "Why does that matter to the company?",
  ],
  [
    "pitch-new-idea", "pitches", "psb", "Pitch one idea",
    "You have one idea that would make your team or product meaningfully better. Leadership gives you two minutes.",
    "Pitch it.",
    "What would it cost?",
  ],
  [
    "pitch-vision", "pitches", "pyramid", "Your team's direction for next year",
    "At the annual planning session each lead presents where their team is going.",
    "Present your team's direction for next year.",
    "What are you choosing not to do?",
  ],
  [
    "pitch-skeptic", "pitches", "psb", "Sell to a sceptic",
    "A potential customer already uses a competitor and gives you two minutes to say why they should switch.",
    "Make the case for your product or service.",
    "We are happy with what we have. Why take the risk?",
  ],
  [
    "pitch-kickoff", "pitches", "wsn", "Open a kickoff",
    "You are opening the kickoff of a project with twenty people who do not all know why they are there.",
    "Say why this matters, what success looks like and what you need from them.",
    "What worries you most about this project?",
  ],
  [
    "pitch-reorg", "pitches", "wsn", "Announce a change",
    "You are reorganising your team into two smaller groups starting next month. People are nervous.",
    "Announce the change to the team.",
    "Is anyone losing their job?",
  ],
  [
    "pitch-invest", "pitches", "psb", "Ask for investment",
    "You are asking a budget committee to fund a new initiative for one year.",
    "Pitch the initiative and the return.",
    "When will we know whether it is working?",
  ],

  // ---- Feedback and people --------------------------------------------
  [
    "ppl-interrupting", "people", "wsn", "Give hard feedback",
    "A strong performer on your team keeps interrupting colleagues in meetings. People have started to stay quiet.",
    "Give them the feedback.",
    "I do not think I do that. Can you give me an example?",
  ],
  [
    "ppl-no-promotion", "people", "wsn", "No promotion this cycle",
    "Someone on your team expected a promotion this cycle and is not getting it.",
    "Tell them, and say what happens next.",
    "What exactly do I need to do to get it next time?",
  ],
  [
    "ppl-missed-deadlines", "people", "wsn", "Address missed deadlines",
    "A team member has missed three deadlines in a row. You like them and have avoided the conversation.",
    "Have the conversation.",
    "I have been overloaded. What do you expect me to do?",
  ],
  [
    "ppl-recognise", "people", "star", "Recognise someone well",
    "A teammate rescued a project last month. You are recognising them in front of the whole department.",
    "Tell the story of what they did and why it mattered.",
    "What should the rest of us copy from how they did it?",
  ],
  [
    "ppl-new-hire", "people", "pyramid", "Set expectations with a new hire",
    "A new hire starts today. You have their first one-to-one.",
    "Tell them what success looks like in their first three months.",
    "What is the fastest way to lose your trust?",
  ],
  [
    "ppl-ask-feedback", "people", "prep", "Ask for feedback on yourself",
    "You want honest feedback from a senior colleague who tends to be polite.",
    "Ask in a way that makes honesty easy.",
    "Are you sure you want the unfiltered version?",
  ],
  [
    "ppl-delegate", "people", "bluf", "Delegate something that matters",
    "You are handing an important piece of work to someone who has not done it before.",
    "Delegate it so they know the outcome, the limits and when to come back to you.",
    "How much freedom do I really have here?",
  ],

  // ---- Introductions and presence -------------------------------------
  [
    "pre-about-you", "presence", "pyramid", "Tell me about yourself",
    "A senior leader you have never met opens with: tell me about yourself.",
    "Answer in a way they will remember.",
    "What is one thing that is not on your CV?",
  ],
  [
    "pre-new-manager", "presence", "pyramid", "Introduce yourself as the new lead",
    "You are the new lead of a team that liked their previous one. This is your first team meeting.",
    "Introduce yourself.",
    "What is going to change now that you are here?",
  ],
  [
    "pre-what-team-does", "presence", "pyramid", "Explain what your team does",
    "A newly arrived executive asks what your team does.",
    "Explain it so they could explain it to someone else.",
    "How do you know whether you are doing it well?",
  ],
  [
    "pre-explain-simply", "presence", "wsn", "Explain something complex simply",
    "An executive outside your field needs to understand one technical concept from your work to make a decision.",
    "Explain the concept and why it matters to them.",
    "So what should I do with that information?",
  ],
  [
    "pre-meeting-open", "presence", "bluf", "Open a meeting you called",
    "You called a meeting with eight busy people. They are looking at you.",
    "Open it: why you are here, what you need to leave with and how you will use the time.",
    "Could this have been an email?",
  ],
  [
    "pre-panel-question", "presence", "prep", "A question on a panel",
    "You are on a panel and the moderator asks: what is the one thing most people get wrong in your field?",
    "Answer it.",
    "Can you give a concrete example?",
  ],
  [
    "pre-values", "presence", "prep", "What you stand for",
    "A new team member asks what matters most to you in how people work together.",
    "Answer with one principle and why you hold it.",
    "When did you last fall short of that yourself?",
  ],
];

export const SCENARIOS: Scenario[] = ROWS.map(
  ([id, category, framework, title, situation, task, curveball]) => ({
    id,
    category,
    framework,
    title,
    situation,
    task,
    curveball,
  }),
);

const BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]));

export function getScenario(id: string): Scenario | undefined {
  return BY_ID.get(id);
}

/** Follow-up questions used when the user brings their own topic. */
export const GENERIC_CURVEBALLS = [
  "Give me that in one sentence.",
  "What is the biggest risk in what you just said?",
  "What do you need from me?",
  "Why now?",
  "What happens if we do nothing?",
  "How will we know it worked?",
  "What would make you change your mind?",
];

/* ------------------------------------------------------------------ */
/* Deterministic picking                                               */
/* ------------------------------------------------------------------ */

/** Small string hash (FNV-1a) so the daily pick is stable for a given day. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface PickOptions {
  /** Local day, YYYY-MM-DD. */
  dateKey: string;
  /** Scenario ids used recently, newest first. */
  recentIds?: string[];
  /** Limit to these categories. Empty or missing means all. */
  categories?: ScenarioCategory[];
  /** Increase to get a different pick on the same day ("shuffle"). */
  salt?: number;
}

/**
 * Picks the scenario for a day. The same inputs always give the same pick, so
 * the home screen does not change every time it is opened. Recently used
 * scenarios are skipped while there are unused ones left.
 */
export function pickScenario(options: PickOptions): Scenario {
  const { dateKey, recentIds = [], categories = [], salt = 0 } = options;
  const allowed = categories.length
    ? SCENARIOS.filter((s) => categories.includes(s.category))
    : SCENARIOS;
  const pool = allowed.length ? allowed : SCENARIOS;

  // Skip as many recent scenarios as possible while leaving a real choice.
  const keepFresh = Math.max(0, Math.min(recentIds.length, pool.length - 3));
  const recent = new Set(recentIds.slice(0, keepFresh));
  const fresh = pool.filter((s) => !recent.has(s.id));
  const candidates = fresh.length ? fresh : pool;

  const index = hashString(`${dateKey}#${salt}`) % candidates.length;
  return candidates[index];
}

export function makeCustomScenario(topic: string, framework: FrameworkId, dateKey: string): Scenario {
  const clean = topic.trim().replace(/\s+/g, " ");
  const curveball = GENERIC_CURVEBALLS[hashString(`${dateKey}#${clean}`) % GENERIC_CURVEBALLS.length];
  return {
    id: `custom-${hashString(clean).toString(36)}`,
    category: "updates",
    framework,
    title: clean.length > 60 ? `${clean.slice(0, 57)}…` : clean,
    situation: "Your own topic. Picture the real person you will say this to.",
    task: clean,
    curveball,
    custom: true,
  };
}

/* ------------------------------------------------------------------ */
/* Session plan                                                        */
/* ------------------------------------------------------------------ */

export const ROUNDS_PER_SESSION = 3;

/** The short reset between two rounds, in seconds. It comes out of the next round's time. */
export const BREATHER_SEC = 15;

/** Length of the guided review at the end, in seconds. */
export const REVIEW_SEC = 180;

/**
 * Three rounds on one scenario: a first take, the same message again but
 * tighter, then a follow-up question to answer on the spot.
 *
 * The speaking block is exactly three times `roundSec`: rounds two and three
 * give up `BREATHER_SEC` each for the reset before them. With the defaults
 * that is 1 minute to prepare, 6 minutes of drills and 3 minutes of review.
 */
export function buildPlan(scenario: Scenario, roundSec: number): RoundPlan[] {
  const framework = getFramework(scenario.framework);
  const laterLimit = Math.max(30, roundSec - BREATHER_SEC);
  const roundTo5 = (value: number) => Math.round(value / 5) * 5;
  return [
    {
      index: 0,
      kind: "first",
      title: "First take",
      instruction: `Deliver it with ${framework.name}. Use the time you need.`,
      prompt: scenario.task,
      durationSec: roundSec,
      targetSec: roundSec,
    },
    {
      index: 1,
      kind: "sharpen",
      title: "Sharpen",
      instruction: "Same message, tighter. Fix the one thing from your first take.",
      prompt: scenario.task,
      durationSec: laterLimit,
      targetSec: Math.min(laterLimit, roundTo5((roundSec * 3) / 4)),
    },
    {
      index: 2,
      kind: "curveball",
      title: "Curveball",
      instruction: "They push back. Answer in your first sentence, then stop when you are done.",
      prompt: scenario.curveball,
      durationSec: laterLimit,
      targetSec: Math.min(60, laterLimit),
    },
  ];
}

/** Total length of a session in seconds for the given settings. */
export function sessionLengthSec(prepSec: number, roundSec: number): number {
  return prepSec + ROUNDS_PER_SESSION * roundSec + REVIEW_SEC;
}
