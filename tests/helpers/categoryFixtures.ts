import type { ChildCategory } from "@/types/category";

export const makeChildCategory = (
	overrides: Pick<ChildCategory, "id" | "key"> & Partial<ChildCategory>,
): ChildCategory => ({
	created_at: new Date(0),
	updated_at: new Date(0),
	status: "active",
	description: null,
	icon: null,
	parent_category_id: null,
	...overrides,
});
