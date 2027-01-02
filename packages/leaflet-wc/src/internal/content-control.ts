import { Control, type ControlOptions, DomEvent } from "leaflet";

/** A control that shows an element, and keeps the events in it from the map. */
export class ContentControl extends Control {
  readonly #content: HTMLElement;

  constructor(content: HTMLElement, options?: Partial<ControlOptions>) {
    super(options);
    this.#content = content;
    DomEvent.disableClickPropagation(content);
    DomEvent.disableScrollPropagation(content);
  }

  override onAdd(): HTMLElement {
    return this.#content;
  }
}
