import { Platform, type ViewStyle } from 'react-native';
import { colors } from '@/styles/theme';

/** Pressable state as delivered on all platforms (hovered/focused only exist on web). */
export interface InteractionState {
  pressed: boolean;
  hovered?: boolean;
  focused?: boolean;
}

/** Visible keyboard focus ring on web; no-op on native. */
export function focusRing(state: InteractionState, offset = 2): ViewStyle | null {
  if (Platform.OS !== 'web' || !state.focused) return null;
  return {
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineColor: colors.focusRing,
    outlineOffset: offset,
  } as ViewStyle;
}

export const webCursor = (Platform.OS === 'web' ? { cursor: 'pointer' } : {}) as ViewStyle;
