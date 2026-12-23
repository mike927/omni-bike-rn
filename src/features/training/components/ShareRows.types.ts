import type { ReactNode } from 'react';

import type { ShareRowView } from '../screens/trainingSummaryViewModel';

export interface ShareRowItem {
  readonly key: string;
  readonly name: string;
  /** The provider glyph, already coloured. */
  readonly icon: ReactNode;
  readonly view: ShareRowView;
  readonly onPress: () => void | Promise<void>;
}
