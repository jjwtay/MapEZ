import { isRecord } from "./is-record.js";

/** An object of an answer, of which nothing is known. */
export type Values = Readonly<Record<string, unknown>>;

export const numberOf = (value: unknown, otherwise: number): number =>
  typeof value === "number" ? value : otherwise;

export const recordOf = (value: unknown): Values => (isRecord(value) ? value : {});

export const recordsOf = (value: unknown): readonly Values[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

/** The text of HTML, which some services have links in. */
export const textOf = (html: unknown): string =>
  typeof html === "string"
    ? new DOMParser().parseFromString(html, "text/html").body.textContent.trim()
    : "";
