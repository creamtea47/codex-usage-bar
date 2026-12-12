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
          <Typography variant="body2" component="span" sx={{ display: 'block', fontWeight: 650 }}>
            {label}
          </Typography>
          {detail && (
            <Typography
              component="span"
              id={id}
              variant="caption"
              color="text.secondary"
              sx={{ display: 'block' }}
            >
              {detail}
            </Typography>
          )}
        </Box>
      }
      control={
        <Switch
          checked={checked}
          disabled={disabled}
          slotProps={{ input: { 'aria-label': label, 'aria-describedby': detail ? id : undefined } }}
          onChange={(_, next) => onChange(next)}
        />
      }
    />
  );
}
