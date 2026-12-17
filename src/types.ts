export interface Input {
  throttle: boolean
  left: boolean
  right: boolean
  nitro: boolean
}

export interface Equipment {
  shocks: number
  tires: number
  acceleration: number
  topSpeed: number
}

export interface State {
  equipment: Equipment
  x: number
  y: number
  z: number
  ground: number
  vz: number
  speed: number
  facing: number
  travel: number
  nitros: number
  airborne: boolean
  boost: number
  hits: number
  tick: number
  slip: number
  drifting: boolean
  gravity: number
  hang: number
  slope: number
  priorSlope: number
  nitroHeld: boolean
  stun: number
}

export interface Wall {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface World {
  spawn: { x: number, y: number, heading: number }
  sample(x: number, y: number): { height: number, terrain: number }
  collide(x: number, y: number, nx: number, ny: number): {
    x: number, y: number, nx: number, ny: number, wall: number
  } | null
}
