// Shared by the API and the online editor. Existing multipart notes keep
// their original slots. A legacy single note remains at slot zero.
export function extensionQuestions(q: { extension: string; parts: string[] }): string[] {
  if (q.parts.length) return [q.extension, ...q.parts];
  const blocks = q.extension.trim().split(/\r?\n(?:[ \t]*\r?\n)+/);
  // answer_drafts and answer_files accept part 0 through 12.
  if (blocks.length < 2 || blocks.length > 13) return [q.extension];
  const prompts: string[] = [];
  for (const [i, block] of blocks.entries()) {
    const prefix = (i + 1) + '. ';
    if (!block.startsWith(prefix) || !block.slice(prefix.length).trim()) return [q.extension];
    prompts.push(block.slice(prefix.length).trim());
  }
  return prompts;
}
