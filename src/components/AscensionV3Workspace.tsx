'use client';

// MeridianVC — Project Ascension V4
// Unified 10-Tab Deal Room Workspace (delegates cleanly to DealRoomV4Workspace
// while maintaining backward-compatible AscensionV3Workspace exports).

import React from 'react';
import {
  DealRoomV4Workspace,
  type DealRoomTabId,
  type DealRoomV4WorkspaceProps,
} from './DealRoomV4Workspace';

export type AscensionV3WorkspaceProps = DealRoomV4WorkspaceProps;
export type { DealRoomTabId };

export function AscensionV3Workspace(props: AscensionV3WorkspaceProps) {
  return <DealRoomV4Workspace {...props} />;
}
