import CheckRounded from '@mui/icons-material/CheckRounded';
import { Box } from '@mui/material';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { Theme } from '@/contracts/settings';

// The system preview combines the same scene in both palettes.
function Landscape({ night, half = false }: { night: boolean; half?: boolean }) {
  const sky = useId();
  const hills = useId();
  const lake = useId();
  return (
    <svg
      viewBox="0 0 192 112"
      preserveAspectRatio="xMidYMid slice"
      width="100%"
      height="100%"
      style={{ position: 'absolute', inset: 0, clipPath: half ? 'inset(0 0 0 50%)' : undefined }}
    >
      <defs>
        <linearGradient id={sky} x2="0" y2="1">
          <stop stopColor={night ? '#07253a' : '#69c6c3'} />
          <stop offset="1" stopColor={night ? '#5fbbb4' : '#fffae0'} />
        </linearGradient>
        <linearGradient id={lake} x2="0" y2="1">
          <stop stopColor={night ? '#296e79' : '#a6d7c9'} />
          <stop offset="1" stopColor={night ? '#0b3846' : '#388e85'} />
        </linearGradient>
        <g id={hills}>
          <path fill={night ? '#246374' : '#90ccc5'} d="M0 37 20 26 32 33 57 18 128 48 157 32 172 38 192 29V70H0Z" />
          <path fill={night ? '#174658' : '#53aca5'} d="M0 32 17 43 26 40 54 54 120 62 154 42 168 45 192 34V71H0Z" />
          <path fill={night ? '#0b3440' : '#268479'} d="M0 42 36 59 74 54 132 65 162 55 179 47 192 49V73H0Z" />
          <path fill={night ? '#08222e' : '#155c55'} d="M0 54 29 63 80 78H0ZM192 52 163 67 106 78H192Z" />
          <path fill={night ? '#041920' : '#0c403f'} d="M0 63 3 54 7 67 11 60 14 69 18 55 22 70 25 64 28 72 31 65 34 73 40 70 60 78H0ZM192 64 188 54 184 68 180 59 176 71 174 66 170 72 167 62 163 73 159 70 139 78H192Z" />
        </g>
      </defs>
      <rect width="192" height="78" fill={`url(#${sky})`} />
      {night && (
        <>
          <path d="M15 12h1M29 20h1M66 9h1M118 14h1M136 6h1M180 19h1M106 7h1" stroke="#fff" opacity=".5" />
          <circle cx="162" cy="15" r="6" fill="#fffde8" />
        </>
      )}
      <use href={`#${hills}`} />
      <rect y="78" width="192" height="34" fill={`url(#${lake})`} />
      <use href={`#${hills}`} transform="translate(0 156) scale(1 -1)" opacity=".45" />
      <path d="M0 79h52M141 79h51M25 94h26M165 86h27M5 103h42M124 99h29" stroke="#fff" opacity=".19" />
      <rect x="43" y="25" width="106" height="66" rx="5" fill="#051a23" opacity=".14" />
      <rect x="43" y="22" width="106" height="66" rx="5" fill={night ? '#202730' : '#fbfcfe'} opacity=".94" />
      <path d="M48 22H75V88H48Q43 88 43 83V27Q43 22 48 22Z" fill={night ? '#0d1119' : '#b1c8d9'} opacity=".46" />
      <circle cx="50" cy="28" r="2" fill="#fd665e" />
      <circle cx="56" cy="28" r="2" fill="#ffbf3b" />
      <circle cx="62" cy="28" r="2" fill="#33c66a" />
      <g fill={night ? '#d5e1f1' : '#2d3b4c'} opacity=".18">
        <rect x="49" y="38" width="20" height="5" rx="2" />
        <rect x="49" y="47" width="17" height="5" rx="2" />
        <rect x="49" y="56" width="19" height="5" rx="2" />
        <rect x="49" y="65" width="14" height="5" rx="2" />
        <rect x="82" y="38" width="45" height="8" rx="3" />
        <rect x="82" y="51" width="56" height="6" rx="3" />
        <rect x="82" y="62" width="49" height="6" rx="3" />
      </g>
    </svg>
  );
}

interface Props {
  value: Theme;
  disabled: boolean;
  onChange: (theme: Theme) => void;
}

export function ThemePreviews({ value, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const name = useId();
  const choices = [
    ['system', t('settings.display.themeSystem')],
    ['light', t('settings.display.themeLight')],
    ['dark', t('settings.display.themeDark')],
  ] as const;
  return (
    <Box
      role="radiogroup"
      aria-label={t('settings.display.theme')}
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1.5 }}
    >
      {choices.map(([mode, label]) => (
        <Box
          component="label"
          key={mode}
          sx={{
            position: 'relative',
            textAlign: 'center',
            fontSize: 13,
            fontWeight: 550,
            cursor: disabled ? 'default' : 'pointer',
            opacity: disabled ? 0.55 : 1,
            '& input:focus-visible + span': {
              outline: '2px solid',
              outlineColor: 'primary.main',
              outlineOffset: 2,
            },
            '&:hover span': disabled ? undefined : { borderColor: 'primary.main' },
          }}
        >
          <input
            type="radio"
            name={name}
            value={mode}
            checked={mode === value}
            disabled={disabled}
            onChange={() => onChange(mode)}
            style={{
              position: 'absolute', margin: 0, opacity: 0, inset: 0, width: '100%', height: '100%', cursor: 'inherit',
            }}
          />
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              position: 'relative',
              display: 'block',
              aspectRatio: '12 / 7',
              overflow: 'hidden',
              borderRadius: '9px',
              border: value === mode ? '2px solid' : '1px solid',
              borderColor: value === mode ? 'primary.main' : 'divider',
              mb: 0.5,
              pointerEvents: 'none',
            }}
          >
            <Landscape night={mode === 'dark'} />
            {mode === 'system' && <Landscape night half />}
            {value === mode && (
              <CheckRounded
                sx={{
                  position: 'absolute',
                  bottom: 5,
                  right: 5,
                  bgcolor: (theme) => theme.palette.mode === 'dark' ? 'primary.dark' : 'primary.main',
                  color: 'common.white',
                  borderRadius: '50%',
                  p: '2px',
                  fontSize: 19,
                }}
              />
            )}
          </Box>
          {label}
        </Box>
      ))}
    </Box>
  );
}
