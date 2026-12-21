import { describe, expect, it } from "vitest";
import { groupChildrenByParent } from "./group-children";

describe("groupChildrenByParent", () => {
  const parents = [
    { id: "p1", name: "First" },
    { id: "p2", name: "Second" },
    { id: "p3", name: "Third" },
  ];

  it("attaches children to their parent and keeps parent order", () => {
    const children = [
      { parent_id: "p2", value: "b1" },
      { parent_id: "p1", value: "a1" },
      { parent_id: "p2", value: "b2" },
    ];

    const result = groupChildrenByParent(
      parents,
      children,
      (child) => child.parent_id,
      (child) => ({ value: child.value }),
    );

    expect(result).toEqual([
      { id: "p1", name: "First", items: [{ value: "a1" }] },
      {
        id: "p2",
        name: "Second",
        items: [{ value: "b1" }, { value: "b2" }],
      },
      { id: "p3", name: "Third", items: [] },
    ]);
  });

  it("gives parents with no children an empty items array", () => {
    const result = groupChildrenByParent(
      [{ id: "only" }],
      [],
      (child: { parent_id: string }) => child.parent_id,
      (child) => child,
    );

    expect(result).toEqual([{ id: "only", items: [] }]);
  });

  it("ignores children whose parent is not present", () => {
    const result = groupChildrenByParent(
      [{ id: "p1" }],
      [{ parent_id: "missing", value: 1 }],
      (child) => child.parent_id,
      (child) => child.value,
    );

    expect(result).toEqual([{ id: "p1", items: [] }]);
  });

  it("supports numeric parent ids", () => {
    const result = groupChildrenByParent(
      [{ id: 1 }, { id: 2 }],
      [
        { section_id: 2, specification: "s", value: "v" },
        { section_id: 1, specification: "t", value: "w" },
      ],
      (child) => child.section_id,
      (child) => ({ specification: child.specification, value: child.value }),
    );

    expect(result).toEqual([
      { id: 1, items: [{ specification: "t", value: "w" }] },
      { id: 2, items: [{ specification: "s", value: "v" }] },
    ]);
  });
});
