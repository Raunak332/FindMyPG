import React from 'react';
import Feather from '@expo/vector-icons/Feather';
import { colors } from '@/styles/theme';

export type IconName = React.ComponentProps<typeof Feather>['name'];

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
}

/** App-wide icon set: Feather (consistent 2px stroke, works on iOS, Android and web). */
export function Icon({ name, size = 20, color = colors.text }: IconProps) {
  return <Feather name={name} size={size} color={color} />;
}
