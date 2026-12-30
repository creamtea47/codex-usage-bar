import { Box, FormControlLabel, Switch, Typography } from '@mui/material';
import { useId } from 'react';

export function SwitchRow({
  label,
  detail,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <FormControlLabel
      labelPlacement="start"
      sx={{ m: 0, width: '100%', justifyContent: 'space-between', gap: 1, minHeight: 38 }}
      label={
        <Box component="span">
          <Typography variant="body2" component="span" sx={{ display: 'block', fontSize: 14, fontWeight: 600 }}>
            {label}
          </Typography>
          {detail && (
            <Typography
              component="span"
              id={id}
              variant="caption"
              sx={{ display: 'block', color: 'text.secondary' }}
            >
              {detail}
            </Typography>
          )}
        </Box>
      }
      control={
        <Switch
          sx={{ mr: -0.75 }}
          checked={checked}
          disabled={disabled}
          slotProps={{ input: { 'aria-label': label, 'aria-describedby': detail ? id : undefined } }}
          onChange={(_, next) => onChange(next)}
        />
      }
    />
  );
}
