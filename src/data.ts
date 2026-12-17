import tables from './generated/tables.json' with { type: 'json' }

export const physics: Record<string, number[]> = tables.physics
export const track: Record<string, number[]> = tables.track
export const economy = tables.economy
