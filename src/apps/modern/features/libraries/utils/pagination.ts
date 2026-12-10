/**
 * Utility function to get the 1-based page number that contains the start index.
 */
export const getPageNumber = (index: number, pageSize: number) => (
    Math.floor(index / pageSize) + 1
);

/**
 * Utility function to get the number of pages. An empty result still has one page.
 */
export const getPageCount = (total: number, pageSize: number) => (
    Math.max(1, Math.ceil(total / pageSize))
);

/**
 * Utility function to get the start index of a 1-based page number.
 */
export const getPageStartIndex = (page: number, pageSize: number) => (
    (page - 1) * pageSize
);

/**
 * Utility function to parse a typed page number and clamp it to the available pages.
 * Returns undefined when the value is not a whole number.
 */
export const parsePageNumber = (value: string, pageCount: number) => {
    const page = value.trim();
    if (!/^\d+$/.test(page)) return undefined;

    return Math.min(Math.max(Number.parseInt(page, 10), 1), pageCount);
};
