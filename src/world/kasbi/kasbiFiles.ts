/** Files of the town map live in public/world; the version makes browsers fetch a new build of the map. */
const VERSION = 5;
export const asset = (name: string) => `/world/${name}?v=${VERSION}`;
