export type ContractShape =
  | StringConstructor | NumberConstructor | BooleanConstructor
  | string | number | boolean | null
  | readonly [ContractShape]
  | { readonly [key: string]: ContractShape };

export type ContractValue<S> = S extends StringConstructor ? string
  : S extends NumberConstructor ? number
  : S extends BooleanConstructor ? boolean
  : S extends readonly [infer T] ? readonly ContractValue<T>[]
  : S extends object ? { readonly [K in keyof S]: ContractValue<S[K]> }
  : S;

export interface Contract<S extends ContractShape> {
  /** Returns a frozen projection. A mismatch throws a TraverseError with a field path. */
  check(value: unknown): ContractValue<S>;
}

export function contract<const S extends ContractShape>(shape: S): Contract<S>;
