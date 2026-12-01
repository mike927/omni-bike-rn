import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState, type ComponentType } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppPreferencesStore } from '../../../store/appPreferencesStore';
import { useSavedGearStore } from '../../../store/savedGearStore';
import { ActionButton } from '../../../ui/components/ActionButton';
import { noir, noirLayout } from '../../../ui/theme';
import { OnboardingProgressBar } from '../components/OnboardingProgressBar';
import { Page1BikeIllustration } from '../illustrations/Page1BikeIllustration';
import { Page2HrIllustration } from '../illustrations/Page2HrIllustration';
import { Page3StartIllustration } from '../illustrations/Page3StartIllustration';

type IllustrationComponent = ComponentType<{ readonly testID?: string }>;

interface OnboardingPage {
  readonly headline: string;
  readonly subtitle: string;
  readonly Illustration: IllustrationComponent;
  readonly illustrationTestID: string;
  readonly primaryLabel: string;
  readonly secondaryLabel: string | null;
}

const BOTTOM_PADDING = 24;

const ONBOARDING_PAGES: readonly OnboardingPage[] = [
  {
    headline: 'See your ride in real time',
    subtitle: 'Pair your FTMS Smart Bike to stream live speed, power, cadence, and distance.',
    Illustration: Page1BikeIllustration,
    illustrationTestID: 'onboarding-illustration-bike',
    primaryLabel: 'Search for Smart Bike',
    secondaryLabel: 'Skip',
  },
  {
    headline: 'Train to your heart rate',
    subtitle: 'Connect a Bluetooth chest strap or another compatible heart-rate sensor.',
    Illustration: Page2HrIllustration,
    illustrationTestID: 'onboarding-illustration-hr',
    primaryLabel: 'Pair Device',
    secondaryLabel: 'Skip',
  },
  {
    headline: "One tap and you're riding",
    subtitle: 'Saved gear reconnects automatically, so your next workout starts from Home.',
    Illustration: Page3StartIllustration,
    illustrationTestID: 'onboarding-illustration-start',
    primaryLabel: 'Finish',
    secondaryLabel: null,
  },
];

export function getOnboardingPageWidth(windowWidth: number): number {
  return Math.max(windowWidth, 320);
}

export function getOnboardingPageIndex(offsetX: number, pageWidth: number): number {
  return Math.round(offsetX / pageWidth);
}

export function OnboardingScreen() {
  const router = useRouter();
  const scrollViewRef = useRef<Animated.ScrollView | null>(null);
  const { width } = useWindowDimensions();
  const completeOnboarding = useAppPreferencesStore((s) => s.completeOnboarding);
  const savedBike = useSavedGearStore((s) => s.savedBike);
  const savedHrSource = useSavedGearStore((s) => s.savedHrSource);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const previousGearRef = useRef({ bike: savedBike, hr: savedHrSource });
  const pageWidth = getOnboardingPageWidth(width);

  const scrollX = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  // Equality guard dedupes writes from programmatic scrollTo + onMomentumScrollEnd.
  const goToPage = useCallback(
    (nextPageIndex: number) => {
      scrollViewRef.current?.scrollTo({ x: nextPageIndex * pageWidth, animated: true });
      setCurrentPageIndex((current) => (current === nextPageIndex ? current : nextPageIndex));
    },
    [pageWidth],
  );

  useFocusEffect(
    useCallback(() => {
      const prev = previousGearRef.current;
      if (currentPageIndex === 0 && !prev.bike && savedBike) {
        goToPage(1);
      } else if (currentPageIndex === 1 && !prev.hr && savedHrSource) {
        goToPage(2);
      }
      previousGearRef.current = { bike: savedBike, hr: savedHrSource };
    }, [currentPageIndex, savedBike, savedHrSource, goToPage]),
  );

  const isLastPage = currentPageIndex === ONBOARDING_PAGES.length - 1;
  const currentPage = ONBOARDING_PAGES[currentPageIndex] ?? ONBOARDING_PAGES[0];
  if (!currentPage) {
    return null;
  }

  const handleDone = async () => {
    await completeOnboarding();
    router.replace('/');
  };

  const handlePrimaryAction = () => {
    if (currentPageIndex === 0) {
      router.push('/onboarding-gear-setup?target=bike');
      return;
    }
    if (currentPageIndex === 1) {
      router.push('/onboarding-gear-setup?target=hr');
      return;
    }
    void handleDone();
  };

  const handleSecondaryAction = () => {
    if (isLastPage) return;
    goToPage(currentPageIndex + 1);
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.safeArea}>
      <View style={styles.topBar}>
        <OnboardingProgressBar total={ONBOARDING_PAGES.length} scrollX={scrollX} pageWidth={pageWidth} />
      </View>

      <Animated.ScrollView
        ref={scrollViewRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(event) => {
          const nextPageIndex = getOnboardingPageIndex(event.nativeEvent.contentOffset.x, pageWidth);
          setCurrentPageIndex((current) => (current === nextPageIndex ? current : nextPageIndex));
        }}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}>
        {ONBOARDING_PAGES.map((page, index) => (
          <OnboardingPageContent
            key={page.headline}
            page={page}
            index={index}
            scrollX={scrollX}
            pageWidth={pageWidth}
          />
        ))}
      </Animated.ScrollView>

      <View style={[styles.bottomActions, { paddingBottom: BOTTOM_PADDING }]}>
        <ActionButton scheme="noir" label={currentPage.primaryLabel} onPress={handlePrimaryAction} fullWidth />
        {currentPage.secondaryLabel ? (
          <ActionButton
            scheme="noir"
            variant="ghost"
            label={currentPage.secondaryLabel}
            onPress={handleSecondaryAction}
            fullWidth
          />
        ) : (
          <View style={styles.secondarySlotSpacer} />
        )}
      </View>
    </SafeAreaView>
  );
}

interface OnboardingPageContentProps {
  readonly page: OnboardingPage;
  readonly index: number;
  readonly scrollX: SharedValue<number>;
  readonly pageWidth: number;
}

function OnboardingPageContent({ page, index, scrollX, pageWidth }: OnboardingPageContentProps) {
  const illustrationStyle = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.value / pageWidth - index);
    return {
      opacity: interpolate(distance, [0, 1], [1, 0], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(distance, [0, 1], [1, 0.96], Extrapolation.CLAMP) }],
    };
  });

  // Tighter input range than the illustration so text "trails" into focus.
  const textStyle = useAnimatedStyle(() => {
    const distance = Math.abs(scrollX.value / pageWidth - index);
    return {
      opacity: interpolate(distance, [0, 0.5], [1, 0], Extrapolation.CLAMP),
      transform: [{ translateY: interpolate(distance, [0, 0.5], [0, 16], Extrapolation.CLAMP) }],
    };
  });

  return (
    <View style={[styles.page, { width: pageWidth }]}>
      <Animated.View style={[styles.illustration, illustrationStyle]}>
        <page.Illustration testID={page.illustrationTestID} />
      </Animated.View>
      <Animated.View style={[styles.textBlock, textStyle]}>
        <Text style={styles.headline} numberOfLines={2}>
          {page.headline}
        </Text>
        <Text style={styles.subtitle} numberOfLines={3}>
          {page.subtitle}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: noir.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 16,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'stretch',
  },
  page: {
    paddingHorizontal: 24,
    paddingTop: 24,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 36,
  },
  textBlock: {
    alignItems: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 448,
  },
  headline: {
    color: noir.ink,
    fontSize: 30,
    fontWeight: '700',
    lineHeight: 36,
    letterSpacing: -0.6,
    textAlign: 'center',
    minHeight: 72,
  },
  subtitle: {
    color: noir.ink2,
    fontSize: 16,
    lineHeight: 26,
    textAlign: 'center',
    minHeight: 78,
  },
  illustration: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomActions: {
    paddingHorizontal: 24,
    paddingTop: 16,
    gap: 12,
  },
  secondarySlotSpacer: {
    height: noirLayout.actionHeight,
  },
});
