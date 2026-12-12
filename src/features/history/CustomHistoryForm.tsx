import { Box, Button, DialogActions, DialogContent } from '@mui/material';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DesktopDatePicker } from '@mui/x-date-pickers/DesktopDatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { enUS, zhCN } from '@mui/x-date-pickers/locales';
import type { DateValidationError, PickerChangeHandlerContext } from '@mui/x-date-pickers/models';
import dayjs, { type Dayjs } from 'dayjs';
import 'dayjs/locale/zh-cn';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { languageForFormatting, type TrendsTranslationKey } from './chartData';
import {
  defaultCustomHistoryDates,
  validateCustomHistoryDates,
  type CustomHistoryDateIssue,
} from './historyRange';

export interface CustomHistoryDates {
  start: Date;
  end: Date;
}

interface Props {
  appliedDates: CustomHistoryDates | null;
  now: () => Date;
  onCancel: () => void;
  onApply: (dates: CustomHistoryDates, applyInstant: Date) => void;
}

function pickerIssue(error: DateValidationError): CustomHistoryDateIssue | null {
  if (error === null) return null;
  if (error === 'disableFuture' || error === 'maxDate') return 'future';
  return 'invalidEnd';
}

function customIssueKey(issue: CustomHistoryDateIssue): TrendsTranslationKey {
  if (issue === 'future') return 'trends.custom.error.future';
  if (issue === 'reversed') return 'trends.custom.error.reversed';
  if (issue === 'emptyToday') return 'trends.custom.error.emptyToday';
  if (issue === 'missingStart' || issue === 'missingEnd') return 'trends.custom.error.required';
  return 'trends.custom.error.invalid';
}

export default function CustomHistoryForm({ appliedDates, now, onCancel, onApply }: Props) {
  const { t, i18n } = useTranslation();
  const language = languageForFormatting(i18n.resolvedLanguage ?? i18n.language);
  const [initialCustomDates] = useState(() => appliedDates ?? defaultCustomHistoryDates(now()));
  const [draftStart, setDraftStart] = useState<Dayjs | null>(() => dayjs(initialCustomDates.start));
  const [draftEnd, setDraftEnd] = useState<Dayjs | null>(() => dayjs(initialCustomDates.end));
  const [startPickerError, setStartPickerError] = useState<DateValidationError>(null);
  const [endPickerError, setEndPickerError] = useState<DateValidationError>(null);

  const draftValidation = validateCustomHistoryDates(
    draftStart?.toDate() ?? null,
    draftEnd?.toDate() ?? null,
    now(),
  );
  const derivedPickerIssue = pickerIssue(startPickerError) ?? pickerIssue(endPickerError);
  const customIssue = derivedPickerIssue ?? draftValidation.issue;
  const customHelperText = customIssue ? t(customIssueKey(customIssue)) : ' ';

  const applyCustomRange = () => {
    const applyInstant = now();
    const start = draftStart?.toDate() ?? null;
    const end = draftEnd?.toDate() ?? null;
    const validation = validateCustomHistoryDates(start, end, applyInstant);
    if (!start || !end || !validation.valid || startPickerError || endPickerError) return;
    onApply({ start, end }, applyInstant);
  };

  return (
    <>
      <DialogContent sx={{ pt: 0 }}>
        <LocalizationProvider
          dateAdapter={AdapterDayjs}
          adapterLocale={language === 'zh-CN' ? 'zh-cn' : 'en'}
          localeText={
            (language === 'zh-CN' ? zhCN : enUS).components.MuiLocalizationProvider.defaultProps.localeText
          }
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))',
              gap: 2,
              pt: 0.5,
            }}
          >
            <DesktopDatePicker
              label={t('trends.custom.startLabel')}
              value={draftStart}
              onChange={(value, context: PickerChangeHandlerContext<DateValidationError>) => {
                setDraftStart(value);
                setStartPickerError(context.validationError);
              }}
              onError={setStartPickerError}
              maxDate={dayjs(now())}
              timezone="system"
              autoFocus
              slotProps={{
                textField: {
                  id: 'custom-history-start-date',
                  fullWidth: true,
                  size: 'small',
                  error: customIssue !== null,
                  helperText: customHelperText,
                },
              }}
            />
            <DesktopDatePicker
              label={t('trends.custom.endLabel')}
              value={draftEnd}
              onChange={(value, context: PickerChangeHandlerContext<DateValidationError>) => {
                setDraftEnd(value);
                setEndPickerError(context.validationError);
              }}
              onError={setEndPickerError}
              maxDate={dayjs(now())}
              timezone="system"
              slotProps={{
                textField: {
                  id: 'custom-history-end-date',
                  fullWidth: true,
                  size: 'small',
                  error: customIssue !== null,
                  helperText: ' ',
                },
              }}
            />
          </Box>
        </LocalizationProvider>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t('trends.custom.cancel')}</Button>
        <Button variant="contained" disabled={customIssue !== null} onClick={applyCustomRange}>
          {t('trends.custom.apply')}
        </Button>
      </DialogActions>
    </>
  );
}
