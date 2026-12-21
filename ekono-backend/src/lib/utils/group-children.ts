/**
 * Attach a flat list of child rows to their parents, preserving the parent
 * order and each parent's child order. Parents without children receive an
 * empty `items` array; orphan children without a matching parent are ignored.
 */
export function groupChildrenByParent<
  TParent extends { id: string | number },
  TChild,
  TOutput,
>(
  parents: TParent[],
  children: TChild[],
  getParentId: (child: TChild) => string | number,
  mapChild: (child: TChild) => TOutput,
): Array<TParent & { items: TOutput[] }> {
  const childrenByParent = new Map<string | number, TOutput[]>();

  for (const parent of parents) {
    childrenByParent.set(parent.id, []);
  }

  for (const child of children) {
    const bucket = childrenByParent.get(getParentId(child));
    if (bucket !== undefined) {
      bucket.push(mapChild(child));
    }
  }

  return parents.map((parent) => ({
    ...parent,
    items: childrenByParent.get(parent.id) ?? [],
  }));
}
