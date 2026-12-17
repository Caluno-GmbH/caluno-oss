interface Page<T> {
  items: T[];
  pagination: { hasMore: boolean };
}

const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/** Reads every page of a paginated "my …" query, bounded so a bad cursor can't loop forever. */
export async function collectAllPages<T>(
  fetchPage: (offset: number, limit: number) => Promise<Page<T>>,
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await fetchPage(page * PAGE_SIZE, PAGE_SIZE);
    items.push(...result.items);
    if (!result.pagination.hasMore) break;
  }
  return items;
}
