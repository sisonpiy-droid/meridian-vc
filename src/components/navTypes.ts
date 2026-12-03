export type NavGroupId = 'deals' | 'research' | 'portfolio' | 'admin';

export type WorkspaceView =
  | 'guide'
  // Group 1: Deals
  | 'deal-rooms'
  | 'ic'
  | 'founder-portal'
  // Group 2: Research & Decisions
  | 'forensics'
  | 'decision-graph'
  | 'studio'
  // Group 3: Portfolio
  | 'portfolio'
  | 'interventions'
  | 'fund-lab'
  // Group 4: Knowledge & Administration
  | 'memory'
  | 'providers'
  | 'integrations'
  | 'evals'
  | 'architecture'
  | 'settings';
