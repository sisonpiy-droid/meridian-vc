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
    what: 'One room per startup, holding its files, the figures found in them, your questions and your vote.',
    steps: ['Create a room', 'Upload the deck and accounts', 'Review, write the memo and vote'],
    needsSignIn: true,
  },
  ic: {
    title: 'Quick screen',
    what: 'A first opinion on a startup from a few notes, before you spend time on it.',
    steps: ['Paste the founder’s pitch', 'Correct any figures it picked up', 'Read the sums and what to ask next'],
  },
  'founder-portal': {
    title: 'Founder requests',
    what: 'Ask a founder for missing documents and send a private link to upload them.',
    steps: ['Choose the deal', 'Write what you need', 'Send the founder the link'],
    needsSignIn: true,
  },
  'term-sheet': {
    title: 'Term sheet calculator',
    what: 'Who owns what after a round, and who is paid what when the company is sold.',
    steps: ['Enter the round', 'Change the terms', 'Compare ownership and payouts'],
  },
  'fund-lab': {
    title: 'Fund planner',
    what: 'How many companies a fund can back, and what they must return to pay investors back.',
    steps: ['Enter the fund size', 'Set the number of deals and reserves', 'Read the results below'],
  },
  forensics: {
    title: 'Accounts review',
    what: 'Twenty checks on a company’s accounts, covering revenue, margins, cash and customers.',
    steps: ['Choose a deal room with files in it', 'Run the checks', 'Send open questions to the founder'],
    needsSignIn: true,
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
  'decision-graph': {
    title: 'Decision map',
    what: 'The evidence and assumptions behind each decision, and what changes when one of them turns out wrong.',
    needsSignIn: true,
  },
  studio: {
    title: 'Deep analysis',
    what: 'Advanced tools for one deal: compare documents, test the numbers, and argue the case from six angles.',
  },
  memory: {
    title: 'Past decisions',
    what: 'What your fund decided before and why, so you can check whether a new deal repeats an old mistake.',
    needsSignIn: true,
  },
  providers: { title: 'Connections', what: 'The outside services Meridian can use, and which ones are switched on.' },
  integrations: { title: 'Send to Slack or CRM', what: 'Send results to Slack, Affinity or Notion.' },
  // These are the older scored engine's results, not the deck check's.
  evals: { title: 'Test results', what: 'How the quick screen and portfolio checks score on test cases written for this project.' },
  architecture: { title: 'How it is built', what: 'A technical diagram of how the parts fit together.' },
  settings: { title: 'Settings', what: 'Your fund, your team and the optional AI model.' },
  guide: { title: 'How to use Meridian', what: 'Start here if this is your first visit.' },
};
