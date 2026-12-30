import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import languages from '../../../../locales/manifest.json';
import { Text } from '../../../ui/components/Text';
import { listCatalogTags } from '../../../ui/localization';
import { noir, noirLayout, noirSurface, noirTypography } from '../../../ui/theme';
import { useAppPreferencesStore } from '../../../store/appPreferencesStore';

const options = listCatalogTags(__DEV__);

export function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const selectLanguage = useAppPreferencesStore((state) => state.persistLanguage);
  const [expanded, setExpanded] = useState(false);
  if (options.length < 2) {
    return null;
  }

  const label = t('settings.language');
  const current = options.find((tag) => tag === i18n.resolvedLanguage) ?? 'en';
  const language = languages[current];

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: language.name }}
        accessibilityState={{ expanded }}
        accessibilityActions={Platform.OS === 'android' ? [{ name: expanded ? 'collapse' : 'expand' }] : undefined}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'expand' || nativeEvent.actionName === 'collapse') {
            setExpanded(nativeEvent.actionName === 'expand');
          }
        }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [styles.row, styles.trigger, pressed && styles.pressed]}>
        <Text style={styles.title}>{label}</Text>
        <View style={styles.choice}>
          <Text accessible={false} style={styles.flag}>
            {language.flag}
          </Text>
          <Text style={styles.value}>{language.name}</Text>
          <Ionicons accessible={false} name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={noir.ink2} />
        </View>
      </Pressable>
      {expanded ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={label}>
          {options.map((tag) => {
            const checked = tag === current;
            const { name, flag } = languages[tag];
            return (
              <Pressable
                key={tag}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ checked }}
                onPress={() => {
                  setExpanded(false);
                  selectLanguage(tag);
                }}
                style={({ pressed }) => [styles.row, styles.option, pressed && styles.pressed]}>
                <Text accessible={false} style={styles.flag}>
                  {flag}
                </Text>
                <Text style={[styles.title, checked && styles.selected]}>{name}</Text>
                {checked ? <Ionicons accessible={false} name="checkmark" size={21} color={noir.indigoSoft} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...noirSurface.panel, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: noirLayout.actionHeight,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  trigger: { flexWrap: 'wrap' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  title: { ...noirTypography.rowTitle, flexGrow: 1, flexShrink: 1 },
  flag: { fontSize: 22 },
  value: { ...noirTypography.rowTitle, flexShrink: 1, color: noir.ink2 },
  option: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: noir.hairline },
  selected: { color: noir.indigoSoft },
  pressed: { backgroundColor: noir.iconSurface },
});
