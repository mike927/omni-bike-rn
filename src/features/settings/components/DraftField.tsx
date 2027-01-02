import { useEffect, useState } from 'react';
import { StyleSheet, View, type TextInputProps } from 'react-native';

import { Text, TextInput } from '../../../ui/components/Text';
import { useIosAnnouncement } from '../../../ui/hooks/useIosAnnouncement';
import { noir, noirSurface } from '../../../ui/theme';

interface DraftFieldProps<Value extends string | number> {
  readonly label: string;
  readonly value: Value | null;
  readonly suffix?: string;
  readonly invalidMessage: string;
  readonly parse: (draft: string) => Value | null;
  readonly onCommit: (value: Value) => void;
  readonly inputProps: Pick<TextInputProps, 'keyboardType' | 'placeholder' | 'autoCapitalize' | 'autoCorrect'>;
}

function toDraft(value: string | number | null): string {
  return value === null ? '' : String(value);
}

export function DraftField<Value extends string | number>({
  label,
  value,
  suffix,
  invalidMessage,
  parse,
  onCommit,
  inputProps,
}: DraftFieldProps<Value>) {
  const [draft, setDraft] = useState(toDraft(value));
  const [error, setError] = useState<string | null>(null);
  useIosAnnouncement(error);

  useEffect(() => {
    setDraft(toDraft(value));
    // A committed change (Clear, Clear All, or a provider sync) supersedes any
    // pending validation error on the now-updated field.
    setError(null);
  }, [value]);

  const handleChange = (nextDraft: string) => {
    setError(null);
    setDraft(nextDraft);
  };

  const handleBlur = () => {
    const committedDraft = toDraft(value);
    if (draft === committedDraft) {
      setError(null);
      return;
    }
    const parsed = parse(draft);
    // Blur never clears the field, only the explicit Clear button does. Empty or
    // invalid drafts revert to the last committed value so a stray tap mid-edit can't
    // wipe a saved one; a non-empty *invalid* entry also surfaces a hint so the user
    // knows their input was rejected rather than silently dropped.
    if (parsed === null) {
      if (draft.trim().length > 0) {
        setError(invalidMessage);
      }
      setDraft(committedDraft);
      return;
    }
    setError(null);
    setDraft(toDraft(parsed));
    if (parsed !== value) {
      onCommit(parsed);
    }
  };

  return (
    <View>
      <View style={[styles.inputRow, error ? styles.inputRowError : null]}>
        <TextInput
          {...inputProps}
          value={draft}
          onChangeText={handleChange}
          onBlur={handleBlur}
          placeholderTextColor={noir.ink3}
          accessibilityLabel={label}
          style={styles.input}
        />
        {suffix ? <Text style={styles.inputSuffix}>{suffix}</Text> : null}
      </View>
      {error ? (
        <Text style={styles.fieldError} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    ...noirSurface.outline,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputRowError: {
    borderColor: noir.danger,
  },
  fieldError: {
    color: noir.dangerSoft,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    marginLeft: 2,
  },
  input: {
    flex: 1,
    color: noir.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  inputSuffix: {
    color: noir.ink3,
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
});
