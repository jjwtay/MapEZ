/**
 * What web components need that own an object of a map library: options that are attributes and
 * properties, and that update the object in place. It knows no map library.
 *
 * @packageDocumentation
 * @module @mapez/element-core
 */
export { defineContent, returnContent, takeContent } from "./internal/content.js";
export { defineElements, type NamedElementClass } from "./internal/define-elements.js";
export { type EventsOf, ObjectElement } from "./internal/object-element.js";
export {
  defineOptions,
  keepObject,
  type OptionAccessors,
  type OptionSpec,
  type OptionSpecs,
} from "./internal/options.js";
export {
  isFiniteNumber,
  isLatLngTuple,
  type LatLngTuple,
  namesIn,
  parseBoolean,
  parseBooleanOrString,
  parseEnum,
  parseJson,
  parseLatLng,
  parseLatLngBounds,
  parseNumber,
  parseNumbers,
  type Parser,
  parseRecord,
  parseString,
  parseStringOrFalse,
  parseStringOrStrings,
} from "./internal/parsers.js";
export { isSyncable, SYNC, type Syncable, syncChildren } from "./internal/sync.js";
