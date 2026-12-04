export type NavGroupId = 'home' | 'deals' | 'models' | 'portfolio' | 'more';

export type WorkspaceView =
  | 'home'
  | 'guide'
  // Group 1: Deals
  | 'pipeline'
  | 'deal-rooms'
  | 'ic'
  | 'founder-portal'
  // Group 2: Models & Forensics
  | 'term-sheet'
  | 'fund-lab'
  | 'forensics'
  // Group 3: Portfolio
  | 'portfolio'
  | 'interventions'
  // Group 4: More (Graph, Memory, Operations, Admin)
  | 'decision-graph'
  | 'studio'
  | 'memory'
  | 'providers'
  | 'integrations'
  | 'evals'
  | 'architecture'
  | 'settings';
