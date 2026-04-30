import matter from 'gray-matter';
import fs from 'node:fs';

export interface ParsedFrontmatter {
  name?: string;
  description?: string;
  license?: string;
  compatibility?: string;
  'user-invocable'?: boolean;
  'disable-model-invocation'?: boolean;
  'allowed-tools'?: string[];
}

export function parseFrontmatter(filePath: string): ParsedFrontmatter {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const result = matter(content);
    return result.data as ParsedFrontmatter;
  } catch {
    return {};
  }
}
