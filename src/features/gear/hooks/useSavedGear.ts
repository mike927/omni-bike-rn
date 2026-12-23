import { useSavedGearStore } from '../../../store/savedGearStore';

export function useSavedGear() {
  const savedBike = useSavedGearStore((state) => state.savedBike);
  const savedHrSource = useSavedGearStore((state) => state.savedHrSource);
  const removeBike = useSavedGearStore((state) => state.removeBike);
  const removeHr = useSavedGearStore((state) => state.removeHr);

  return {
    savedBike,
    savedHrSource,
    forgetBike: removeBike,
    forgetHr: removeHr,
  };
}
