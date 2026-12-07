import type { Vehicle } from './simulation';
import type { TrafficState } from './traffic-network';

export const NUMERIC_FIELDS=['stopCause','commandedSpeed','speed','velocity','acceleration','steering','indicator','leg','s','offset','targetOffset','waiting','stopTime','stoppedAt','approachTime','approachLane','decisionAt','desiredSpeed','targetSpeed','travelled','reservation','tailClearance','lateralVelocity','blockerId','passingId','reservationOffset','junctionRetryAt'] as const satisfies readonly (keyof Vehicle)[];
export const TRAFFIC_STATES:TrafficState[]=['driving','following','passing','red-light','yielding','stop-sign','exit-blocked','arriving'];
// ID, pose, state, braking, all numeric decision state. NaN represents undefined.
export const STRIDE=8+NUMERIC_FIELDS.length;
