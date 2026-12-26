import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import {
  Box,
  Button,
  ClickAwayListener,
  Divider,
  FormControlLabel,
  Paper,
  Popper,
  Switch,
  Typography,
} from '@mui/material';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface LocalHistoryMenuProps {
  enabled: boolean;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onClear: () => void;
}

export function LocalHistoryMenu({ enabled, busy, onToggle, onClear }: LocalHistoryMenuProps) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const open = Boolean(anchor);
  const id = useId();
  const dismiss = () => {
    setAnchor(null);
    anchor?.focus();
  };

  return (
    <ClickAwayListener onClickAway={() => setAnchor(null)}>
      <Box
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') dismiss();
        }}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setAnchor(null);
        }}
      >
        <Button
          variant="outlined"
          size="small"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={(event) => setAnchor(open ? null : event.currentTarget)}
          startIcon={<StorageRoundedIcon />}
          endIcon={<ExpandMoreRoundedIcon />}
          sx={{ color: 'text.primary', borderColor: 'divider', minHeight: 34, whiteSpace: 'nowrap' }}
        >
          {t('trends.localOnly.button')}
        </Button>
        <Popper
          open={open}
          disablePortal
          anchorEl={anchor}
          placement="bottom-end"
          sx={{ zIndex: (theme) => theme.zIndex.appBar, pt: 1 }}
        >
          <Paper
            id={id}
            role="group"
            aria-label={t('trends.localOnly.title')}
            elevation={4}
            sx={{ p: 2, width: 300, maxWidth: '100cqw', border: 1, borderColor: 'divider' }}
          >
            <FormControlLabel
              label={t('trends.collection.label')}
              labelPlacement="start"
              sx={{ width: '100%', m: 0, justifyContent: 'space-between' }}
              control={
                <Switch
                  checked={enabled}
                  disabled={busy}
                  onChange={(event) => onToggle(event.target.checked)}
                />
              }
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              {t('trends.localOnly.description')}
            </Typography>
            <Divider sx={{ my: 1.5 }} />
            <Button
              color="error"
              variant="outlined"
              size="small"
              startIcon={<DeleteOutlineRoundedIcon />}
              disabled={busy}
              onClick={() => {
                dismiss();
                onClear();
              }}
            >
              {t('trends.clear.button')}
            </Button>
          </Paper>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
}
