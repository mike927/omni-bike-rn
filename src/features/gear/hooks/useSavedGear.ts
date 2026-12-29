import { useSavedGearStore } from '../../../store/savedGearStore';

export function useSavedGear() {
  const isGearLoaded = useSavedGearStore((state) => state.hydrated);
  const hasGearReadFailed = useSavedGearStore((state) => state.hasGearReadFailed);
  const savedBike = useSavedGearStore((state) => state.savedBike);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const removeBike = useSavedGearStore((state) => state.removeBike);
  const removeHr = useSavedGearStore((state) => state.removeHr);

  return {
    isGearLoaded,
    hasGearReadFailed,
    savedBike,
    savedHrSource,
    forgetBike: removeBike,
    forgetHr: removeHr,
  };
}
