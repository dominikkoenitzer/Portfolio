/** The visitor counters get the path alone: a query can hold what somebody typed into the search. */
export const pathOnly = <Event extends { url: string }>(event: Event): Event => ({
  ...event,
  url: event.url.split(/[?#]/, 1)[0],
});
