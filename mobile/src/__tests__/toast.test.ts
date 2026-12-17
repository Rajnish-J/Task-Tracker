import { createToastQueue, runUndo, UNDO_EXPIRED_MESSAGE, type Toast } from "~/lib/ui/toast-store";

describe("toast queue", () => {
  it("shows one at a time and advances on dismiss", () => {
    let cur: Toast | null = null;
    const q = createToastQueue((t) => { cur = t; });
    const a = q.show({ message: "a" });
    q.show({ message: "b" });
    expect(cur!.message).toBe("a");
    q.dismiss(a);
    expect(cur!.message).toBe("b");
    q.dismiss();
    expect(cur).toBeNull();
  });
});

describe("runUndo", () => {
  it("returns null on success", async () => {
    const run = jest.fn().mockResolvedValue({});
    expect(await runUndo(run)).toBeNull();
    expect(run).toHaveBeenCalled();
  });
  it("maps an expired token", async () => {
    expect(await runUndo(() => Promise.reject({ code: "undo_expired" }))).toBe(UNDO_EXPIRED_MESSAGE);
  });
  it("surfaces other errors", async () => {
    expect(await runUndo(() => Promise.reject(new Error("boom")))).toBe("boom");
  });
});
