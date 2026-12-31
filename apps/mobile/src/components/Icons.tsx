import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { mirrored } from '../lib/language';

/**
 * The web app's stroke icons (apps/web/src/components/Icons.tsx), same 24px grid and paths, so a
 * section looks the same on both. Decorative: the control around an icon carries its label (an Svg is never focusable on its own;
 * react-native-svg turns aria-hidden into props the browser rejects, so none is set).
 */
type IconProps = { size?: number; color: string; strokeWidth?: number };

function Icon({
  size = 18,
  color,
  strokeWidth = 2,
  mirror = false,
  children,
}: IconProps & { children: ReactNode; mirror?: boolean }) {
  return (
    <Svg
      style={mirror ? mirrored() : undefined}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2z" />
  </Icon>
);

export const CalendarIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="5" width="18" height="16" rx="2" />
    <Path d="M16 3v4M8 3v4M3 10h18" />
  </Icon>
);

export const SuitcaseIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="2" y="7" width="20" height="14" rx="2" />
    <Path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
  </Icon>
);

export const BulbIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z" />
  </Icon>
);

export const WalletIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="6" width="18" height="14" rx="2" />
    <Path d="M3 10h18M16 15h2" />
  </Icon>
);

export const EyeIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <Circle cx="12" cy="12" r="3" />
  </Icon>
);

export const EyeOffIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.6M6.6 6.6C3.6 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6" />
    <Path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
  </Icon>
);

export const CheckIcon = (p: IconProps) => (
  <Icon strokeWidth={2.2} {...p}>
    <Path d="M5 12l5 5 9-10" />
  </Icon>
);

export const ChevronUpIcon = (p: IconProps) => (
  <Icon strokeWidth={2.4} {...p}>
    <Path d="M6 15l6-6 6 6" />
  </Icon>
);

export const PlusIcon = (p: IconProps) => (
  <Icon strokeWidth={2.2} {...p}>
    <Path d="M12 5v14M5 12h14" />
  </Icon>
);

export const AlertIcon = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="12" cy="12" r="10" />
    <Path d="M12 8v4M12 16h.01" />
  </Icon>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Icon strokeWidth={2.2} {...p}>
    <Path d="M6 9l6 6 6-6" />
  </Icon>
);

/** Back and forward chevrons point along the reading direction (right to left in Hebrew). */
export const ChevronLeftIcon = (p: IconProps) => (
  <Icon mirror {...p}>
    <Path d="M15 6l-6 6 6 6" />
  </Icon>
);

export const ExternalIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </Icon>
);

/** A route or a map, as on the web; a pin is one place. */
export const MapIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" />
  </Icon>
);

export const PinIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
    <Circle cx="12" cy="9.5" r="2.5" />
  </Icon>
);

export const CloseIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const TrashIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  </Icon>
);

export const PencilIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
  </Icon>
);

export const UploadIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
  </Icon>
);

// Phone-only (booking import): the camera and the gallery, in the same 24px stroke style.
export const CameraIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
    <Circle cx="12" cy="13" r="3.5" />
  </Icon>
);

export const ImageIcon = (p: IconProps) => (
  <Icon {...p}>
    <Rect x="3" y="3" width="18" height="18" rx="2" />
    <Circle cx="9" cy="9" r="2" />
    <Path d="M21 15l-5-5L5 21" />
  </Icon>
);

export const UsersIcon = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="9" cy="8" r="3.5" />
    <Path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" />
  </Icon>
);
export const BellIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4" />
  </Icon>
);
export const ShareIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </Icon>
);
export const ChevronRightIcon = (p: IconProps) => (
  <Icon strokeWidth={2.2} mirror {...p}>
    <Path d="M9 6l6 6-6 6" />
  </Icon>
);
/** How days are planned (pace and getting around). */
export const SlidersIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <Circle cx="16" cy="7" r="2" />
    <Circle cx="10" cy="17" r="2" />
  </Icon>
);
export const SearchIcon = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="11" cy="11" r="7" />
    <Path d="M20 20l-4-4" />
  </Icon>
);
/** Your settings (the Your trips header). */
export const SettingsIcon = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="12" cy="12" r="3" />
    <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Icon>
);

export const SparkleIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <Path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z" />
  </Icon>
);
export const SendIcon = (p: IconProps) => (
  <Icon {...p} mirror>
    <Path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);
export const StopIcon = ({ size = 18, color }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
  </Svg>
);
/** Filled, like the web's rating star. */
export const StarIcon = ({ size = 18, color }: IconProps) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <Path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" />
  </Svg>
);
export const LockIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M7 11h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2z" />
    <Path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Icon>
);
export const PhoneIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />
  </Icon>
);

export const SunIcon = (p: IconProps) => (
  <Icon {...p}>
    <Circle cx="12" cy="12" r="4" />
    <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Icon>
);

export const MoonIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
  </Icon>
);

export const CloudIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M7 19a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 10.5a4.3 4.3 0 0 1-.5 8.5z" />
  </Icon>
);

export const FogIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M4 8h13M7 12h13M4 16h11M18 16h2" />
  </Icon>
);

export const RainIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M7 15a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 6.5a4.3 4.3 0 0 1-.5 8.5M8 18l-1 3M12.5 18l-1 3M17 18l-1 3" />
  </Icon>
);

/** Rain for a part of the day. */
export const ShowersIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M6.5 17a4.3 4.3 0 0 1-.5-8.6A5.2 5.2 0 0 1 15.8 10a3.6 3.6 0 0 1-.4 7M8.5 19.5l-.8 2.5M13.5 19.5l-.8 2.5M14.6 5.2a3.6 3.6 0 0 1 4.8 4.6M16 1.5v.5M21 4l.4-.4M22.5 9H23" />
  </Icon>
);
export const SnowIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5" />
  </Icon>
);

/** Filled, so the day to look out for stands out by its form. */
export const StormIcon = (p: IconProps) => (
  <Icon {...p}>
    <Path
      d="M7 14a4.4 4.4 0 0 1-.6-8.7A5.4 5.4 0 0 1 17 6.4a3.9 3.9 0 0 1 .1 7.6z"
      fill={p.color}
    />
    <Path d="M13.5 17l-3 2.8h3.6l-2.6 2.7" />
  </Icon>
);
