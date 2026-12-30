import AddRoundedIcon from '@mui/icons-material/AddRounded';
import RemoveRoundedIcon from '@mui/icons-material/RemoveRounded';
import { Box, IconButton } from '@mui/material';
import { useState } from 'react';

interface NumberStepperProps {
  label: string;
  decrement: string;
  increment: string;
  unit?: string | ((value: number) => string);
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  rejectOutOfRange?: boolean;
  onSave: (value: number) => Promise<boolean>;
}

/** Keep drafts local until blur or Enter. The confirmed value wins after a failed save. */
export function NumberStepper({
  label,
  decrement,
  increment,
  unit,
  value,
  min,
  max,
  disabled,
  rejectOutOfRange,
  onSave,
}: NumberStepperProps) {
  const [edit, setEdit] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const current = Number(edit || value);
  const save = async (text: string) => {
    const rounded = Math.round(Number(text));
    const next = Math.min(max, Math.max(min, rounded));
    if (pending || disabled) return;
    if (!text.trim() || !Number.isFinite(rounded) || next === value || (rejectOutOfRange && next !== rounded)) {
      setEdit(null);
      return;
    }
    setEdit(String(next));
    setPending(true);
    try {
      await onSave(next);
    } finally {
      setPending(false);
      setEdit(null);
    }
  };
  const change = (delta: number) => (
    <IconButton
      size="small"
      aria-label={delta < 0 ? decrement : increment}
      onMouseDown={(event) => event.preventDefault()}
      disabled={disabled || pending || (delta < 0 ? current <= min : current >= max)}
      onClick={() => void save(String(current + delta))}
      sx={{
        height: '100%',
        width: 33,
        borderRadius: 0,
        bgcolor: 'action.hover',
        color: 'text.primary',
        '&:hover': { bgcolor: 'action.selected' },
      }}
    >
      {delta < 0 ? <RemoveRoundedIcon fontSize="small" /> : <AddRoundedIcon fontSize="small" />}
    </IconButton>
  );
  return (
    <Box
      sx={{
        display: 'flex',
        width: 152,
        maxWidth: '100%',
        height: 31,
        boxSizing: 'border-box',
        alignItems: 'center',
        border: 1,
        borderColor: 'divider',
        borderRadius: '7px',
        overflow: 'hidden',
        '&:focus-within': { borderColor: 'primary.main' },
      }}
    >
      {change(-1)}
      <Box
        component="label"
        sx={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          gap: 0.5,
          fontSize: 14,
          fontVariantNumeric: 'tabular-nums',
          color: disabled || pending ? 'text.disabled' : 'text.primary',
          cursor: disabled || pending ? 'default' : 'text',
        }}
      >
        <Box
          component="input"
          type="number"
          min={min}
          max={max}
          step={1}
          aria-label={label}
          value={edit ?? value}
          disabled={disabled || pending}
          onChange={(event) => setEdit(event.currentTarget.value)}
          onBlur={(event) => void save(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setEdit(null);
            }
          }}
          sx={{
            font: 'inherit',
            color: 'inherit',
            bgcolor: 'transparent',
            border: 0,
            outline: 0,
            p: 0,
            width: unit ? `${Math.max(1, String(edit ?? value).length)}ch` : '100%',
            minWidth: 0,
            textAlign: 'center',
            appearance: 'textfield',
            '&::-webkit-inner-spin-button, &::-webkit-outer-spin-button': { WebkitAppearance: 'none' },
          }}
        />
        {typeof unit === 'function' ? unit(current) : unit}
      </Box>
      {change(1)}
    </Box>
  );
}
