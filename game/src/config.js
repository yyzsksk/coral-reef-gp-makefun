// Coral Reef Grand Prix — shared tuning numbers and the entry list.
// One job: hold every constant the other files agree on, so the physics,
// the AI and the renderer never drift apart.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const RACE_LAPS = 3;
export const FIELD_SIZE = 6; // the player plus five rival drivers

// Track geometry, in world pixels. The road is a closed ribbon around a
// centreline; HALF_WIDTH is the drivable half of that ribbon.
export const TRACK_HALF_WIDTH = 62;
export const SAMPLE_STEP = 10; // centreline samples are about this far apart

// Player car behaviour. Speeds are world pixels per second; the HUD turns
// them into km/h with SPEED_TO_KMH so the numbers feel like a real car.
export const SPEED_TO_KMH = 0.62;
export const ENGINE_ACCEL = 285;
export const BRAKE_ACCEL = 430;
export const REVERSE_ACCEL = 120;
export const MAX_FORWARD_SPEED = 445;
export const MAX_REVERSE_SPEED = 95;
export const OFFTRACK_MAX_SPEED = 150;
export const STEER_RATE = 2.65; // radians per second at full lock, scaled by speed

// The six entrants. Each rival gets its own silhouette colour, top speed and
// temperament, so the field reads at a glance and races differently per car.
export const ENTRANTS = [
  { name: 'YOU', car: 'Reef Shark', colour: '#ffcf3f', trim: '#17324a', topSpeed: 445, aggression: 0.5, skill: 1.0 },
  { name: 'M. OKAFOR', car: 'Dune Viper', colour: '#e2492f', trim: '#2b0f0a', topSpeed: 438, aggression: 0.8, skill: 0.97 },
  { name: 'L. MARSH', car: 'Palm Comet', colour: '#37b6ff', trim: '#0d2436', topSpeed: 441, aggression: 0.45, skill: 0.95 },
  { name: 'T. IBRAHIM', car: 'Sirocco', colour: '#f4f1e6', trim: '#7a1f1f', topSpeed: 435, aggression: 0.65, skill: 0.93 },
  { name: 'A. PETROVA', car: 'Night Heron', colour: '#8a5cf6', trim: '#170b33', topSpeed: 440, aggression: 0.55, skill: 0.96 },
  { name: 'J. CALDERA', car: 'Cactus Jack', colour: '#2fbf71', trim: '#0c2e1c', topSpeed: 433, aggression: 0.9, skill: 0.91 },
];

export const COUNTDOWN_SECONDS = 3.2;
