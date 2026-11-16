// Category hierarchy helpers. Categories use parent_id; gender subcategories
// (Men / Women / Kids) are children with `gender` set, served at
// /categories/<main>/<gender>.

export const GENDERS = ['men', 'women', 'kids'];

export const isTopLevel = (c, all = []) => !c.parent_id || !all.some((p) => p.id === c.parent_id);

/** Main categories (plus children whose parent is missing/inactive, so nothing disappears). */
export const topLevelCategories = (all = []) => all.filter((c) => isTopLevel(c, all));

/** Men / Women / Kids children of a category, in that order. */
export const genderChildren = (all = [], parentId) =>
  GENDERS.map((g) => all.find((c) => c.parent_id === parentId && c.gender === g)).filter(Boolean);

/** A category id plus its direct children (used to list a main category's products). */
export const withChildren = (all = [], id) => (id ? [id, ...all.filter((c) => c.parent_id === id).map((c) => c.id)] : []);

/** Public URL. Gender subcategories use the nested form when the parent is known. */
export function categoryPath(c, all = []) {
  if (!c) return '/categories';
  if (c.gender) {
    const parentSlug = c.parent?.slug || all.find((p) => p.id === c.parent_id)?.slug;
    if (parentSlug) return `/categories/${parentSlug}/${c.gender}`;
  }
  return `/categories/${c.slug}`;
}

/** Parents followed by their children: [{ category, depth }] — for selects and admin lists. */
export function categoryTree(all = []) {
  const out = [];
  for (const parent of topLevelCategories(all)) {
    out.push({ category: parent, depth: 0 });
    all
      .filter((c) => c.parent_id === parent.id)
      .sort((a, b) => (GENDERS.indexOf(a.gender) + 1 || 9) - (GENDERS.indexOf(b.gender) + 1 || 9) || a.sort_order - b.sort_order)
      .forEach((c) => out.push({ category: c, depth: 1 }));
  }
  return out;
}
