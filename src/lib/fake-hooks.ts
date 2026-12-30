/**
 * Calls a function component outside React, with plain stand-ins for the
 * hooks, so a test can reach the key handlers it builds without a DOM. State
 * starts at the values given (in call order) or at its own initial value,
 * and effects are collected for the test to run, not run on their own.
 * It reads React's internals, so an update of React can break these tests alone.
 */
import * as React from "react";
import type { ReactElement, ReactNode } from "react";

type Effect = () => void | (() => void);
type Context = { _currentValue: unknown };

const internals = (React as unknown as Record<string, { H: unknown }>)
  .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;

export function callComponent<P>(
  component: (props: P) => ReactNode,
  props: P,
  states: unknown[] = [],
): { tree: ReactNode; effects: Effect[] } {
  const effects: Effect[] = [];
  let next = 0;
  const initial = (value: unknown) => (typeof value === "function" ? value() : value);
  const dispatcher = {
    readContext: (context: Context) => context._currentValue,
    use: (usable: Context) => usable._currentValue,
    useContext: (context: Context) => context._currentValue,
    useCallback: <T>(callback: T) => callback,
    useMemo: <T>(make: () => T) => make(),
    useRef: <T>(current: T) => ({ current }),
    useState: (value: unknown) => {
      const at = next++;
      return [at < states.length ? states[at] : initial(value), () => {}];
    },
    useReducer: (_reduce: unknown, arg: unknown, init?: (arg: unknown) => unknown) => [
      init ? init(arg) : arg,
      () => {},
    ],
    useEffect: (effect: Effect) => {
      effects.push(effect);
    },
    useLayoutEffect: (effect: Effect) => {
      effects.push(effect);
    },
    useInsertionEffect: () => {},
    useImperativeHandle: () => {},
    useDebugValue: () => {},
    useDeferredValue: <T>(value: T) => value,
    useTransition: () => [false, (run: () => void) => run()],
    useSyncExternalStore: (_subscribe: unknown, snapshot: () => unknown) => snapshot(),
    useId: () => ":fake:",
    useOptimistic: <T>(value: T) => [value, () => {}],
    useEffectEvent: <T>(callback: T) => callback,
  };
  const previous = internals.H;
  internals.H = dispatcher;
  try {
    return { tree: component(props), effects };
  } finally {
    internals.H = previous;
  }
}

/** The first element in a returned tree, children included, that passes the test. */
export function findElement(
  node: ReactNode,
  test: (element: ReactElement<Record<string, unknown>>) => boolean,
): ReactElement<Record<string, unknown>> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, test);
      if (found) return found;
    }
    return undefined;
  }
  if (!React.isValidElement<Record<string, unknown>>(node)) return undefined;
  if (test(node)) return node;
  return findElement(node.props.children as ReactNode, test);
}

/** A keydown as a handler sees it, with the modifiers held and a record of what it cancelled. */
export function fakeKey(
  key: string,
  held: Partial<Record<"altKey" | "ctrlKey" | "metaKey" | "shiftKey", boolean>> = {},
  extra: Record<string, unknown> = {},
) {
  const event = {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      event.defaultPrevented = true;
    },
    ...held,
    ...extra,
  };
  return event;
}
