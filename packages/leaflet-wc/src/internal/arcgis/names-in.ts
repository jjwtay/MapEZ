/** The names in a list that is separated by commas, if there is one. */
export const namesIn = (list: string | undefined): readonly string[] | undefined =>
  list
    ?.split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "");
