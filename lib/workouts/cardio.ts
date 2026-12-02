export const CARDIO_OPTIONS = ["Walking", "Running", "Treadmill", "Cycling", "Stationary bike", "Elliptical", "Rowing machine", "Stair climber", "Swimming", "Jump rope"] as const;
export function validCardioMinutes(value: number) { return Number.isFinite(value) && value > 0 && value <= 600; }
