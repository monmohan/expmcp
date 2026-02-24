import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const DATA_PATH = new URL("../data/bookmarks.json", import.meta.url);

export interface Bookmark {
  id: string;
  url: string;
  title: string;
  tags: string[];
  createdAt: string;
}

function load(): Bookmark[] {
  try {
    return JSON.parse(readFileSync(DATA_PATH, "utf-8"));
  } catch {
    return [];
  }
}

function save(bookmarks: Bookmark[]): void {
  const filePath = DATA_PATH.pathname;
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(bookmarks, null, 2) + "\n");
}

export function addBookmark(url: string, title: string, tags: string[]): Bookmark {
  const bookmarks = load();
  const bookmark: Bookmark = {
    id: crypto.randomUUID(),
    url,
    title,
    tags,
    createdAt: new Date().toISOString(),
  };
  bookmarks.push(bookmark);
  save(bookmarks);
  return bookmark;
}

export function listBookmarks(): Bookmark[] {
  return load();
}

export function searchBookmarks(query: string): Bookmark[] {
  const q = query.toLowerCase();
  return load().filter(
    (b) =>
      b.title.toLowerCase().includes(q) ||
      b.url.toLowerCase().includes(q) ||
      b.tags.some((t) => t.toLowerCase().includes(q)),
  );
}

export function deleteBookmark(id: string): boolean {
  const bookmarks = load();
  const index = bookmarks.findIndex((b) => b.id === id);
  if (index === -1) return false;
  bookmarks.splice(index, 1);
  save(bookmarks);
  return true;
}
