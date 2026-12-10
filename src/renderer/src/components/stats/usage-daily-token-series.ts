export type UsageDailyTokenSeries<T> = {
  key: string
  label: string
  className: string
  dotClassName?: string
  value: (entry: T) => number
  /** Defaults to `value`; lets a segment drawn as a part still report its provider total. */
  tooltipValue?: (entry: T) => number
}
