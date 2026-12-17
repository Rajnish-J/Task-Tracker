import { flatten, listState } from "~/lib/ui/paging";

describe("paging helpers", () => {
  it("flattens pages in order", () => {
    expect(flatten([{ items: [1, 2], nextCursor: "a" }, { items: [3], nextCursor: null }])).toEqual([1, 2, 3]);
    expect(flatten(undefined)).toEqual([]);
  });
  it("picks the list state", () => {
    expect(listState({ isLoading: true, isError: false, count: 0 })).toBe("loading");
    expect(listState({ isLoading: false, isError: true, count: 0 })).toBe("error");
    expect(listState({ isLoading: false, isError: true, count: 5 })).toBe("ready");
    expect(listState({ isLoading: false, isError: false, count: 0 })).toBe("empty");
  });
});
