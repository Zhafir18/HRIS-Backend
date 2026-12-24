/** Pattern for (I)LIKE that finds the text itself, also when it has % or _ in it. */
export const containsPattern = (text: string): string =>
  `%${text.replace(/[\\%_]/g, '\\$&')}%`;
