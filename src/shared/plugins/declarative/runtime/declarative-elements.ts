/** JSX element factory for the guest `mio` module. Elements are plain data until rendered. */

export const MIO_ELEMENT = Symbol.for('mio.declarative.element')
export const Fragment = Symbol.for('mio.declarative.fragment')

export type MioProps = Record<string, unknown>
/** Loosely typed on purpose: author-facing prop types live in the published `mio` typings. */
export type MioComponent = (props: MioProps) => unknown
export type MioElementType = string | typeof Fragment | MioComponent

export type MioElement = {
  readonly $$typeof: typeof MIO_ELEMENT
  readonly type: MioElementType
  readonly props: MioProps
  readonly key: string | undefined
}

export function isMioElement(value: unknown): value is MioElement {
  return (
    typeof value === 'object' &&
    value !== null &&
    '$$typeof' in value &&
    value.$$typeof === MIO_ELEMENT
  )
}

function createElement(type: MioElementType, props: MioProps, key: unknown): MioElement {
  return Object.freeze({
    $$typeof: MIO_ELEMENT,
    type,
    props,
    key: key === undefined || key === null ? undefined : String(key)
  })
}

/** Automatic runtime (`jsx`/`jsxs`/`jsxDEV`): children arrive inside `props`. */
export function jsx(type: MioElementType, props: MioProps | null, key?: unknown): MioElement {
  const { key: propKey, ...rest } = props ?? {}
  return createElement(type, rest, key ?? propKey)
}

/** Classic runtime (`h`, `jsxFactory`): children arrive as trailing arguments. */
export function h(
  type: MioElementType,
  props: MioProps | null,
  ...children: unknown[]
): MioElement {
  const { key, ...rest } = props ?? {}
  if (children.length > 0) {
    rest.children = children.length === 1 ? children[0] : children
  }
  return createElement(type, rest, key)
}
