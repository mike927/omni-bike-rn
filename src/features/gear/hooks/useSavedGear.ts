import { useSavedGearStore } from '../../../store/savedGearStore';

export function useSavedGear() {
  const savedBike = useSavedGearStore((s) => s.savedBike);
  const savedHrSource = useSavedGearStore((s) => s.savedHrSource);
  const removeBike = useSavedGearStore((s) => s.removeBike);
  const removeHr = useSavedGearStore((s) => s.removeHr);

  return {
    savedBike,
    savedHrSource,
    forgetBike: removeBike,
    forgetHr: removeHr,
  };
}
