export type BookFormatKey = 'pdf' | 'epub' | 'doc';

export type BookFormatSizes = Partial<Record<BookFormatKey, string>>;

export function bookFormatKey(format: string): BookFormatKey | null {
  const f = format.toLowerCase();
  if (f === 'pdf') return 'pdf';
  if (f === 'epub') return 'epub';
  if (f === 'docx' || f === 'doc') return 'doc';
  return null;
}

export function sizesFromBookFiles(
  files:
    | Array<{ format: string; file_size_text?: string | null }>
    | undefined
    | null
): { formatSizes: BookFormatSizes; fileSize: string } {
  const formatSizes: BookFormatSizes = {};
  for (const file of files ?? []) {
    const key = bookFormatKey(file.format);
    const text = typeof file.file_size_text === 'string' ? file.file_size_text.trim() : '';
    if (key && text) formatSizes[key] = text;
  }
  const fileSize = formatSizes.pdf || formatSizes.epub || formatSizes.doc || '';
  return { formatSizes, fileSize };
}
