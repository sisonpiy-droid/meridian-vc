import type { WorkspaceView } from './navTypes';

export interface ViewInfo {
  /** Short name used in menus and as the page title. */
  title: string;
  /** One sentence: what this page is for. */
  what: string;
  steps?: string[];
  /** Everything on the page is saved to an account, so it is useless signed out. */
  needsSignIn?: boolean;
}

export const VIEW_INFO: Record<Exclude<WorkspaceView, 'home'>, ViewInfo> = {
  pipeline: {
    title: 'Deal pipeline',
    what: 'Every startup you are looking at, from first call to signed deal.',
    steps: ['Add a startup', 'Move it along as talks progress', 'If you pass, note why'],
  },
  'deal-rooms': {
    title: 'Deal rooms',
    what: 'One room per startup: its files, what does not match, your questions to the founder, the memo and the vote.',
    steps: ['Create a room', 'Upload the deck and accounts', 'Review, write the memo and vote'],
    needsSignIn: true,
  },
  ic: {
    title: 'Quick screen',
    what: 'A first opinion on a startup from a few notes, before you spend time on it.',
    steps: ['Paste the founder’s pitch', 'Correct any figures it picked up', 'Read the sums and what to ask next'],
  },
  'term-sheet': {
    title: 'Term sheet calculator',
    what: 'Who owns what after a round, and who is paid what when the company is sold.',
    steps: ['Enter the round', 'Change the terms', 'Compare ownership and payouts'],
  },
  portfolio: {
    title: 'Portfolio',
    what: 'The companies you have invested in, and which of them are off plan.',
    steps: ['Add a company', 'Paste the founder’s update email', 'See what changed against the plan'],
  },
  interventions: {
    title: 'Follow-ups',
    what: 'What you decided to do when a company slipped, and whether it worked.',
    steps: ['Add a company', 'Propose an action', 'Record what happened'],
    needsSignIn: true,
  },
  memory: {
    title: 'Past decisions',
    what: 'What your fund decided before and why, so you can check whether a new deal repeats an old mistake.',
    needsSignIn: true,
  },
  integrations: { title: 'Slack and CRM', what: 'Send results to Slack, Affinity or Notion.' },
  settings: { title: 'Settings', what: 'Your fund, your team and the optional AI model.' },
  guide: { title: 'How to use Meridian', what: 'Start here if this is your first visit.' },
};
