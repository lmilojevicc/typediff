import type { JSX } from "preact";

interface IconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function SearchIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="11" cy="11" r="7" vectorEffect="non-scaling-stroke" />
      <path d="m20 20-3.5-3.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function StarIcon({
  size = 16,
  strokeWidth = 1.5,
  filled = false,
  className,
}: IconProps & { filled?: boolean }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <polygon
        points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function PlusIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 5v14M5 12h14" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function CheckIcon({
  size = 16,
  strokeWidth = 2,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 12.5 9.5 17 19 7.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function CloseIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M18 6 6 18M6 6l12 12" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function SunIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="4" vectorEffect="non-scaling-stroke" />
      <path
        d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function MoonIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function SlidersIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 6h3M11 6h9M4 12h9M17 12h3M4 18h5M13 18h7"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx="9" cy="6" r="2" vectorEffect="non-scaling-stroke" />
      <circle cx="15" cy="12" r="2" vectorEffect="non-scaling-stroke" />
      <circle cx="11" cy="18" r="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function UploadIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 15V4M7 9l5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function ColumnsIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="2"
        vectorEffect="non-scaling-stroke"
      />
      <path d="M12 4v16" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ArrowLeftIcon({
  size = 14,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M15 6l-6 6 6 6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ArrowRightIcon({
  size = 14,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M9 6l6 6-6 6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function CopyIcon({
  size = 14,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="9"
        y="9"
        width="11"
        height="11"
        rx="2"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function MenuIcon({
  size = 18,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 7h16M4 12h16M4 17h16" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function GripIcon({ size = 14, className }: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

export function RowsIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="2"
        vectorEffect="non-scaling-stroke"
      />
      <path d="M3 12h18" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Stacked full-width rows: Browse's list layout. */
export function ListIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="4" width="18" height="7" rx="2" vectorEffect="non-scaling-stroke" />
      <rect x="3" y="13" width="18" height="7" rx="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Four tiles: Browse's grid layout. */
export function GridIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="3" y="4" width="8" height="7" rx="2" vectorEffect="non-scaling-stroke" />
      <rect x="13" y="4" width="8" height="7" rx="2" vectorEffect="non-scaling-stroke" />
      <rect x="3" y="13" width="8" height="7" rx="2" vectorEffect="non-scaling-stroke" />
      <rect x="13" y="13" width="8" height="7" rx="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function TableIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="2"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M3 9.5h18M3 15h18M9 4v16"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function TerminalIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="3"
        y="4"
        width="18"
        height="16"
        rx="2"
        vectorEffect="non-scaling-stroke"
      />
      <path d="m7 9 3 3-3 3M13 15h4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ChevronIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="m9 6 6 6-6 6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PinIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
  filled = false,
}: IconProps & { filled?: boolean }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M9 4h6l-1 5 3 3v2H7v-2l3-3-1-5Z"
        vectorEffect="non-scaling-stroke"
      />
      <path d="M12 14v6" fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function DropIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" vectorEffect="non-scaling-stroke" />
      <path d="M8.5 12h7" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function DownloadIcon({
  size = 14,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3v12" vectorEffect="non-scaling-stroke" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" vectorEffect="non-scaling-stroke" />
      <path d="M4 20h16" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function InfoIcon({
  size = 14,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="8.5" vectorEffect="non-scaling-stroke" />
      <path d="M12 11v5.5" vectorEffect="non-scaling-stroke" />
      <path d="M12 7.75v.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A capital T: one line of sample text. */
export function TypeIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M5 6V4h14v2M12 4v16M9 20h6" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Lines shortening down the box: a type scale from heading to paragraph. */
export function ScaleIcon({
  size = 16,
  strokeWidth = 1.5,
  className,
}: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 5h16M4 10h12M4 15h16M4 19h16"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** The Typediff mark: one T, sans on the left half and serif on the right. */
export function LogoMark({ size = 18, className }: Omit<IconProps, "strokeWidth">): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 5h10.25v4.5H5zM11.25 5h4v22h-4z" />
      <path d="M16.75 5H27v7h-1.1c-.3-2.1-1.3-3.3-3.4-3.5h-3.75v17H22V27h-5.25z" />
    </svg>
  );
}
