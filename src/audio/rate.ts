export const presets = { normal: 0.9, slow: 0.62 } as const
export const rateRange = { min: 0.5, max: 1.5, step: 0.01 }
export type Speed = keyof typeof presets | number

export function validRate(value: unknown): value is number {
  return typeof value === 'number' && value >= rateRange.min && value <= rateRange.max &&
    Number(value.toFixed(2)) === value
}

export function speechRate(speed: Speed) {
  return typeof speed === 'number' ? speed : presets[speed]
}
