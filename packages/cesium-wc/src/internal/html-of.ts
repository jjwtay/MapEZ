/** Text as HTML. */
export function htmlOf(text: string): string {
  const element = document.createElement("span");
  element.textContent = text;
  return element.innerHTML;
}
