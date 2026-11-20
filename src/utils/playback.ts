/**
 * Clamps a resume position to the media's real duration.
 *
 * A stored position can be stale (the title was re-encoded, or the position
 * came from a different source with a different runtime), so seeking blindly
 * could land past the end and show a black screen. Positions very close to the
 * end are clamped just short of it so the final seconds stay watchable.
 */
export function clampResumeTime(startTime: number, duration: number): number {
  if (!Number.isFinite(startTime) || startTime <= 0) return 0;
  if (!Number.isFinite(duration) || duration <= 0) return startTime;
  return Math.max(0, Math.min(startTime, duration - 2));
}
