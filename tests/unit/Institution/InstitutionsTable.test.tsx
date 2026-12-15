import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { InstitutionsTable } from "@/components/Institution/InstitutionsTable";
import { INSTITUTION_PERMISSION_FIELDS } from "@/types/institution";
import { useInstitutionStore } from "@/lib/store/institutionStore";

const pushMock = vi.fn();
const prefetchMock = vi.fn();
const dataTableMock = vi.fn();
const downloadModalMock = vi.fn();
const retryInitializeFilterCategoriesMock = vi.fn();
let mockTableDistricts: string[] = [];
let mockFilterCategoryGroups: Array<Record<string, unknown>> = [];
const readableInstitutionFields = [...INSTITUTION_PERMISSION_FIELDS];
let mockSubmissions: Array<Record<string, unknown>> = [];
let mockInstitutionFieldPermissions = {
	read: readableInstitutionFields,
	create: readableInstitutionFields,
	update: readableInstitutionFields,
	delete: [],
	download: readableInstitutionFields,
	pinned: ["status", "id", "name"],
};

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string, options?: { defaultValue?: string }) => {
			const normalizedKey = key.replace(/^content\./, "");
			return (
				options?.defaultValue ??
				{
					"institutionsTable.actions.addInstitution": "Kulturort hinzufügen",
					"institutionsTable.actions.claimInstitution": "Meine Orte anfragen",
					"filter.title": "Kulturorte filtern",
				}[normalizedKey] ??
				normalizedKey
			);
		},
	}),
}));

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: pushMock, prefetch: prefetchMock }),
	usePathname: () => "/de/account/institutions",
}));

vi.mock("@/lib/hooks/useLocalePath", () => ({
	useLocalePath: () => (path: string) => `/de${path}`,
}));

vi.mock("@/components/DataTable", () => ({
	DataTable: ({ config }: { config: unknown }) => {
		dataTableMock(config);
		return null;
	},
}));

vi.mock("@/components/Modals/Pages/DownloadModal", () => ({
	DownloadModal: (props: unknown) => {
		downloadModalMock(props);
		return null;
	},
}));

vi.mock("@/lib/store/accountStore", () => ({
	useAccountStore: (
		selector: (state: {
			institutions: Array<Record<string, unknown>>;
			submissions: Array<Record<string, unknown>>;
			institutionPermissions: {
				create: boolean;
				update: boolean;
				delete: boolean;
				createSubmission: boolean;
				reviewSubmission: boolean;
			};
			institutionFieldPermissions: {
				read: string[];
				create: string[];
				update: string[];
				delete: string[];
				download: string[];
				pinned: string[];
			};
			setActiveInstitutionEdit: (institution: unknown) => void;
		}) => unknown,
	) =>
		selector({
			institutions: [
				{
					id: 100,
					name: "Institution Alpha",
					status: "public",
					email: null,
					phone: null,
					website: null,
					parent_organization: null,
					address: null,
					categories: [],
					tags: [],
					users: [],
					groups: [],
					created_at: new Date("2025-01-01"),
					updated_at: new Date("2025-01-01"),
				},
			],
			submissions: mockSubmissions,
			institutionPermissions: {
				create: true,
				update: true,
				delete: false,
				createSubmission: true,
				reviewSubmission: true,
			},
			institutionFieldPermissions: mockInstitutionFieldPermissions,
			setActiveInstitutionEdit: vi.fn(),
		}),
}));

vi.mock("@/lib/store/institutionDraftStore", () => ({
	useInstitutionDraftStore: (
		selector: (state: {
			setDraft: (value: unknown) => void;
			setMode: (value: string) => void;
			setStepId: (value: string) => void;
			resetDraft: () => void;
		}) => unknown,
	) =>
		selector({
			setDraft: vi.fn(),
			setMode: vi.fn(),
			setStepId: vi.fn(),
			resetDraft: vi.fn(),
		}),
}));

vi.mock("@/lib/hooks/useInstitutionFilterCategories", () => ({
	useInstitutionFilterCategories: () => ({
		filterCategoryGroups: mockFilterCategoryGroups,
		flattenedCategories: [],
		isFilterCategoriesLoading: false,
		retryInitializeFilterCategories: retryInitializeFilterCategoriesMock,
	}),
}));

vi.mock("@/components/Filter/FilterPanel", () => ({
	FilterPanel: () => null,
}));

vi.mock("@/lib/hooks/useInstitutionTableFilters", () => ({
	useInstitutionTableFilters: (tableRows: unknown[]) => ({
		filters: {},
		setFilters: vi.fn(),
		districts: mockTableDistricts,
		filteredTableRows: tableRows,
		categoryCounts: {},
		subcategoryCounts: {},
		downloadableInstitutions: [
			{
				id: 100,
				name: "Institution Alpha",
				status: "public",
				email: null,
				phone: null,
				website: null,
				parent_organization: null,
				address: null,
				categories: [],
				tags: [],
				users: [],
				groups: [],
				created_at: new Date("2025-01-01"),
				updated_at: new Date("2025-01-01"),
			},
		],
	}),
}));

const initialInstitutionState = useInstitutionStore.getState();

describe("InstitutionsTable", () => {
	beforeEach(() => {
		pushMock.mockReset();
		prefetchMock.mockReset();
		dataTableMock.mockReset();
		downloadModalMock.mockReset();
		retryInitializeFilterCategoriesMock.mockReset();
		mockTableDistricts = [];
		mockFilterCategoryGroups = [];
		useInstitutionStore.setState(initialInstitutionState, true);
		mockSubmissions = [];
		mockInstitutionFieldPermissions = {
			read: readableInstitutionFields,
			create: readableInstitutionFields,
			update: readableInstitutionFields,
			delete: [],
			download: readableInstitutionFields,
			pinned: ["status", "id", "name"],
		};
	});

	it("configures search/filter, add and claim actions plus edit/review routing", () => {
		render(<InstitutionsTable />);

		expect(dataTableMock).toHaveBeenCalledTimes(1);
		const config = dataTableMock.mock.calls[0][0] as {
			searchable: boolean;
			searchPlaceholder: string;
			filterModal?: { triggerLabel: string };
			primaryButton?: { label: string; onClick: () => void };
			secondaryButton?: { onClick: () => void };
			rightButton?: { label: string; onClick: () => void };
			onEdit: (row: Record<string, unknown>) => void;
			onReview: (row: Record<string, unknown>) => void;
			getCanReview: (row: Record<string, unknown>) => boolean;
		};

		expect(config.searchable).toBe(true);
		expect(config.searchPlaceholder).toBe("Search institutions...");
		expect(config.filterModal?.triggerLabel).toBe("Kulturorte filtern");
		expect(config.primaryButton?.label).toBe("Kulturort hinzufügen");
		expect(config.secondaryButton).toBeDefined();
		expect(config.rightButton?.label).toBe("Liste herunterladen");

		config.primaryButton?.onClick();
		expect(pushMock).toHaveBeenCalledWith("/de/account/institutions/new");

		config.secondaryButton?.onClick();
		expect(pushMock).toHaveBeenCalledWith("/de/account/submissions/claim");

		config.onEdit({ rowKind: "institution", id: 100 });
		expect(pushMock).toHaveBeenCalledWith("/de/account/institutions/100/edit");

		config.onReview({
			rowKind: "submission",
			submissionType: "update",
			submissionId: 55,
		});
		expect(pushMock).toHaveBeenCalledWith("/de/account/submissions/55");
		expect(
			config.getCanReview({ rowKind: "submission", submissionType: "update" }),
		).toBe(true);
	});

	it("loads public districts when only the user's own row districts are known", () => {
		mockTableDistricts = ["Pankow"];
		mockFilterCategoryGroups = [{ id: 1, key: "cinema", child_categories: [] }];
		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			filterModal?: { content: () => ReactElement };
		};
		const content = config.filterModal?.content();
		if (content) render(content);

		expect(retryInitializeFilterCategoriesMock).toHaveBeenCalled();
	});

	it("hides the row kind filter unless the feature flag is enabled", () => {
		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			toolbarContent?: unknown;
			data: Array<{ rowKind: string }>;
		};

		expect(config.toolbarContent).toBeUndefined();
		expect(config.data.map((row) => row.rowKind)).toEqual(["institution"]);
	});

	it("filters table rows by submissions, institutions, or both when enabled", () => {
		mockSubmissions = [
			{
				id: 55,
				entity_type: "institution",
				type: "update",
				status: "approval_pending",
				data: { name: "Submission Beta" },
				created_at: new Date("2025-01-02"),
				updated_at: new Date("2025-01-02"),
			},
		];

		render(<InstitutionsTable showRowKindFilter />);

		const initialConfig = dataTableMock.mock.calls.at(-1)?.[0] as {
			toolbarContent: ReactElement<{ onChange: (value: string) => void }>;
			data: Array<{ rowKind: string; id: number; name?: string }>;
		};

		expect(initialConfig.toolbarContent).toBeDefined();
		expect(initialConfig.data.map((row) => row.rowKind)).toEqual([
			"submission",
			"institution",
		]);

		act(() => {
			initialConfig.toolbarContent.props.onChange("submissions");
		});

		const submissionConfig = dataTableMock.mock.calls.at(-1)?.[0] as {
			data: Array<{ rowKind: string; id: number; name?: string }>;
			toolbarContent: ReactElement<{ onChange: (value: string) => void }>;
		};
		expect(submissionConfig.data.map((row) => row.rowKind)).toEqual([
			"submission",
		]);
		expect(submissionConfig.data[0]?.name).toBe("Submission Beta");

		act(() => {
			submissionConfig.toolbarContent.props.onChange("institutions");
		});

		const institutionConfig = dataTableMock.mock.calls.at(-1)?.[0] as {
			data: Array<{ rowKind: string; id: number; name?: string }>;
		};
		expect(institutionConfig.data.map((row) => row.rowKind)).toEqual([
			"institution",
		]);
		expect(institutionConfig.data[0]?.name).toBe("Institution Alpha");

		act(() => {
			submissionConfig.toolbarContent.props.onChange("all");
		});

		const allConfig = dataTableMock.mock.calls.at(-1)?.[0] as {
			data: Array<{ rowKind: string }>;
		};
		expect(allConfig.data.map((row) => row.rowKind)).toEqual([
			"submission",
			"institution",
		]);
	});

	it("renders zero numeric table values as a dash", () => {
		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				accessorKey?: string;
				cell?: (args: {
					row: { original: Record<string, unknown> };
				}) => unknown;
			}>;
		};
		const areaColumn = config.columns.find(
			(column) => column.accessorKey === "area",
		);

		expect(areaColumn?.cell).toBeDefined();

		render(
			<>
				{areaColumn?.cell?.({
					row: {
						original: {
							area: 0,
						},
					},
				})}
			</>,
		);

		expect(screen.getByText("—")).toBeInTheDocument();
	});

	it("renders tag names instead of tag ids", () => {
		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				cell?: (args: {
					row: { original: Record<string, unknown> };
				}) => unknown;
			}>;
		};
		const tagsColumn = config.columns.find((column) => column.id === "tags");

		expect(tagsColumn?.cell).toBeDefined();

		render(
			<>
				{tagsColumn?.cell?.({
					row: {
						original: {
							tags: [
								{ id: 12, name: "barrier-free" },
								{ id: 34, name: "late-night" },
							],
						},
					},
				})}
			</>,
		);

		expect(screen.getByText("barrier-free, late-night")).toBeInTheDocument();
	});

	it("orders table columns by readable field permission order", () => {
		mockInstitutionFieldPermissions = {
			read: ["email", "name", "status"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: ["status", "name"],
		};

		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				accessorKey?: string;
			}>;
		};
		const columnIds = config.columns.map(
			(column) => column.id ?? column.accessorKey,
		);

		expect(columnIds).toEqual(["email", "name", "status", "type"]);
	});

	it("pins permission columns from the RBAC pinned field list", () => {
		mockInstitutionFieldPermissions = {
			read: ["status", "id", "name", "email"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: ["status", "id"],
		};

		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				accessorKey?: string;
				meta?: { pin?: "left" };
			}>;
		};
		const pinByColumn = Object.fromEntries(
			config.columns.map((column) => [
				column.id ?? column.accessorKey,
				column.meta?.pin,
			]),
		);

		expect(pinByColumn.status).toBe("left");
		expect(pinByColumn.type).toBe("left");
		expect(pinByColumn.id).toBe("left");
		expect(pinByColumn.name).toBeUndefined();
		expect(pinByColumn.email).toBeUndefined();
	});

	it("keeps the synthetic type column without requiring institution field permission", () => {
		mockInstitutionFieldPermissions = {
			read: ["status", "name"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: ["status", "name"],
		};

		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				accessorKey?: string;
			}>;
		};
		const columnIds = config.columns.map(
			(column) => column.id ?? column.accessorKey,
		);

		expect(columnIds).toEqual(expect.arrayContaining(["status", "type"]));
	});

	it("passes only downloadable filtered institutions to the download modal", () => {
		render(<InstitutionsTable />);

		expect(downloadModalMock).toHaveBeenCalledTimes(1);
		const props = downloadModalMock.mock.calls[0][0] as {
			data: Array<{ id: number }>;
		};

		expect(props.data.map((institution) => institution.id)).toEqual([100]);
	});

	it("omits table columns for institution fields without read permission", () => {
		mockInstitutionFieldPermissions = {
			read: ["name", "status"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				accessorKey?: string;
				meta?: { exportKey?: string | string[] };
			}>;
		};
		const columnIds = config.columns.map(
			(column) => column.id ?? column.accessorKey,
		);

		expect(columnIds).toEqual(expect.arrayContaining(["status", "name"]));
		expect(columnIds).not.toEqual(expect.arrayContaining(["type", "id"]));
		expect(columnIds).not.toEqual(
			expect.arrayContaining([
				"email",
				"owner_type",
				"address.street",
				"category",
				"subcategory",
				"tags",
				"area",
			]),
		);
	});

	it("shows only readable address and contact person subfield columns", () => {
		mockInstitutionFieldPermissions = {
			read: [
				"name",
				"address.city",
				"address.cultural_area",
				"contact_person.email",
			],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(<InstitutionsTable />);

		const config = dataTableMock.mock.calls[0][0] as {
			columns: Array<{
				id?: string;
				accessorKey?: string;
			}>;
		};
		const columnIds = config.columns.map(
			(column) => column.id ?? column.accessorKey,
		);

		expect(columnIds).toEqual(
			expect.arrayContaining([
				"name",
				"address.city",
				"address.cultural_area",
				"contact_person_email",
			]),
		);
		expect(columnIds).not.toEqual(
			expect.arrayContaining([
				"address.street",
				"address.zipcode",
				"address.district",
				"phone",
				"contact_person_name",
				"contact_person_phone",
			]),
		);
	});
});
