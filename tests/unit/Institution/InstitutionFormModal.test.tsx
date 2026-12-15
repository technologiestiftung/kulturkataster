import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InstitutionFormModal } from "@/components/Institution/InstitutionFormModal";
import {
	createInstitution,
	updateInstitution,
} from "@/server/actions/institutions";
import { showSuccessToast } from "@/lib/utils/feedbackToast";
import { INSTITUTION_PERMISSION_FIELDS } from "@/types/institution";

const closeModalMock = vi.fn();
const addInstitutionMock = vi.fn();
const upsertInstitutionMock = vi.fn();
let mockAccountCategories: Array<Record<string, unknown>> = [];
let mockUsers: Array<Record<string, unknown>> = [];
let mockGroups: Array<Record<string, unknown>> = [];
let mockInstitutionFieldPermissions: {
	read: string[];
	create: string[];
	update: string[];
	delete: string[];
	download: string[];
	pinned: string[];
} = {
	read: [],
	create: [],
	update: [],
	delete: [],
	download: [],
	pinned: [],
};
let mockInstitutionStoreCategories: Array<Record<string, unknown>> | null =
	null;
let lastFormConfig: {
	onSubmit: (data: Record<string, unknown>) => void | Promise<void>;
	onChange?: (data: Record<string, unknown>) => void;
	fields?: Array<Record<string, unknown>>;
	initialValues?: Record<string, unknown>;
} | null = null;

const findFieldByName = (
	fields: Array<Record<string, unknown>> | undefined,
	name: string,
): Record<string, unknown> | undefined => {
	if (!fields) return undefined;
	for (const field of fields) {
		if (field.name === name) return field;
		const nested = Array.isArray(field.fields)
			? findFieldByName(field.fields as Array<Record<string, unknown>>, name)
			: undefined;
		if (nested) return nested;
	}
	return undefined;
};

vi.mock("react-i18next", () => ({
	useTranslation: () => ({
		t: (key: string, options?: { defaultValue?: string }) =>
			({
				"enumMap.field_names.owner_type.options.none": "Keine Angabe",
				"enumMap.field_names.shared_use_allowed.options.none": "Keine Angabe",
			})[key] ??
			options?.defaultValue ??
			key,
	}),
}));

vi.mock("@/components/Modals/useRoutedModalClose", () => ({
	useRoutedModalClose: () => closeModalMock,
}));

vi.mock("@/components/Modals/Modal", () => ({
	Modal: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/ui/dialog", () => ({
	DialogTitle: ({ children }: { children: React.ReactNode }) => (
		<div>{children}</div>
	),
}));

vi.mock("@/components/FormWrapper", () => ({
	FormWrapper: ({
		config,
	}: {
		config: {
			onSubmit: (data: Record<string, unknown>) => void | Promise<void>;
			onChange?: (data: Record<string, unknown>) => void;
			fields?: Array<Record<string, unknown>>;
			initialValues?: Record<string, unknown>;
		};
	}) => {
		lastFormConfig = config;
		return (
			<div>
				<button
					type="button"
					onClick={() =>
						void config.onSubmit({
							name: "New Institution",
							parent_organization: "Kultur Trägerverein",
							source: "Bezirksamt Mitte",
							groupIds: ["10"],
							tagIds: ["7", "new:Jazz"],
							userIds: ["user-1"],
							categoryIds: ["1"],
							utilization_status: "in_use",
							"address.streetLine": "Main 1",
							"address.city": "Berlin",
							"address.zip": "10115",
							"address.lat": "52.5",
							"address.lng": "13.4",
							legal_form: "e.V.",
							website: "https://example.com",
							email: "contact@example.com",
							phone: "+49 30 123",
							owner_type: "public",
							owner_name: "Eigentümer GmbH",
							rental_contract_type: "limited_lease",
							rental_contract_end: "2030-12-31",
							funding_type: "institutional_funding",
							funding_sources: [
								{
									source_name: "state_berlin",
									description: "Landesmittel",
								},
							],
							protection_status: "long_term_secured",
							protection_status_info: "Status bestätigt",
							protection_status_internal_notes:
								"Interne Hinweise zum Sicherungsstatus",
							shared_use_allowed: true,
							shared_use_info: "Raum ist grundsätzlich für Dritte nutzbar.",
							shared_use_equipment: "Tische, Stühle",
							shared_use_audience: "Proben und Lesungen",
							shared_use_availability: "Mo-Fr 10:00-18:00",
							shared_use_contact_person: "Kontakt: +49 30 222",
							accessibility: "Aufzug vorhanden",
							cost: "Miete je Nutzung",
							established_since: "2009-01-01",
							established_until: "2036-12-31",
							closing_reason: "Kein Schließungsgrund",
							area: "550",
							capacity: "320",
							number_of_rooms: "9",
							notes: "Öffentliche Notiz",
							internal_notes: "Interne Notiz",
							contact_person_first_name: "Anna",
							contact_person_last_name: "Beispiel",
							contact_person_email: "contact@example.com",
							contact_person_phone: "+49 30 654321",
						})
					}
				>
					submit-form
				</button>
			</div>
		);
	},
}));

vi.mock("@/server/actions/institutions", () => ({
	createInstitution: vi.fn(),
	updateInstitution: vi.fn(),
}));

vi.mock("@/server/actions/tags", () => ({
	getTags: vi.fn(async () => [{ id: 7, name: "Kunst" }]),
}));

vi.mock("@/lib/utils/feedbackToast", () => ({
	showSuccessToast: vi.fn(),
}));

vi.mock("@/lib/hooks/useInstitutionPrivateFieldResolver", () => ({
	useInstitutionPrivateFieldResolver: () => ({
		isPrivateField: () => false,
	}),
}));

vi.mock("@/lib/utils/institutionFieldAccess", async (importOriginal) => ({
	...(await importOriginal<
		typeof import("@/lib/utils/institutionFieldAccess")
	>()),
	applyInstitutionFieldAccess: ({ fields }: { fields: unknown }) => fields,
}));

vi.mock("@/lib/store/accountStore", () => ({
	useAccountStore: (
		selector: (state: {
			addInstitution: (item: unknown) => void;
			upsertInstitution: (item: unknown) => void;
			users: Array<Record<string, unknown>>;
			groups: Array<Record<string, unknown>>;
			institutionFieldPermissions: {
				read: string[];
				create: string[];
				update: string[];
				delete: string[];
				download: string[];
				pinned: string[];
			};
			categories: Array<Record<string, unknown>>;
		}) => unknown,
	) =>
		selector({
			addInstitution: addInstitutionMock,
			upsertInstitution: upsertInstitutionMock,
			users: mockUsers,
			groups: mockGroups,
			institutionFieldPermissions: mockInstitutionFieldPermissions,
			categories: mockAccountCategories,
		}),
}));

vi.mock("@/lib/store/institutionStore", () => ({
	useInstitutionStore: (
		selector: (state: {
			categories: Array<Record<string, unknown>> | null;
		}) => unknown,
	) =>
		selector({
			categories: mockInstitutionStoreCategories,
		}),
}));

vi.mock("next/navigation", () => ({
	useRouter: () => ({ refresh: vi.fn() }),
}));

const mockedCreateInstitution = vi.mocked(createInstitution);

const grantAllFieldsExcept = (excluded: string[] = []) => {
	const fields = INSTITUTION_PERMISSION_FIELDS.filter(
		(field) => !excluded.includes(field),
	);
	mockInstitutionFieldPermissions = {
		read: [...INSTITUTION_PERMISSION_FIELDS],
		create: fields,
		update: fields,
		delete: [],
		download: [],
		pinned: [],
	};
};
const mockedUpdateInstitution = vi.mocked(updateInstitution);
const mockedShowSuccessToast = vi.mocked(showSuccessToast);

describe("InstitutionFormModal", () => {
	beforeEach(() => {
		closeModalMock.mockReset();
		addInstitutionMock.mockReset();
		upsertInstitutionMock.mockReset();
		mockAccountCategories = [
			{ id: 1, key: "cat-a", parent_category_id: null },
			{ id: 2, key: "cat-b", parent_category_id: 1 },
		];
		mockUsers = [
			{
				id: "user-1",
				first_name: "Ada",
				last_name: "Lovelace",
				email: "ada@example.com",
			},
			{
				id: "user-2",
				first_name: null,
				last_name: null,
				email: "mail-only@example.com",
			},
		];
		mockGroups = [{ id: 10, name: "Admin Gruppe" }];
		mockInstitutionFieldPermissions = {
			read: [],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};
		mockInstitutionStoreCategories = [
			{
				id: 1,
				key: "cat-a",
				parent_category_id: null,
				child_categories: [{ id: 2, key: "cat-b", parent_category_id: 1 }],
			},
		];
		lastFormConfig = null;
		mockedCreateInstitution.mockReset();
		mockedUpdateInstitution.mockReset();
		mockedShowSuccessToast.mockReset();

		mockedCreateInstitution.mockResolvedValue({
			ok: true,
			data: {
				id: 1,
				name: "New Institution",
			},
		} as never);
		mockedUpdateInstitution.mockResolvedValue({
			ok: true,
			data: {
				id: 2,
				name: "Updated Institution",
			},
		} as never);
	});

	it("uses profile contact details as submission contact fallback", () => {
		render(
			<InstitutionFormModal
				mode="create"
				permissionContext="submission"
				routePath="/account/submissions/11/edit"
				profile={
					{
						first_name: "Test",
						last_name: "User",
						email: "test.user@example.com",
						phone: "+49 30 000000",
					} as never
				}
			/>,
		);

		expect(lastFormConfig?.initialValues).toEqual(
			expect.objectContaining({
				contact_person_first_name: "Test",
				contact_person_last_name: "User",
				contact_person_email: "test.user@example.com",
				contact_person_phone: "+49 30 000000",
			}),
		);
	});

	it("does not overwrite existing submission contact details with profile fallback", () => {
		render(
			<InstitutionFormModal
				mode="create"
				permissionContext="submission"
				routePath="/account/submissions/11/edit"
				institution={
					{
						name: "Draft Institution",
						contact_person: {
							first_name: "Existing",
							last_name: "Contact",
							email: "existing@example.com",
							phone: "+49 30 654321",
						},
					} as never
				}
				profile={
					{
						first_name: "Test",
						last_name: "User",
						email: "test.user@example.com",
						phone: "+49 30 000000",
					} as never
				}
			/>,
		);

		expect(lastFormConfig?.initialValues).toEqual(
			expect.objectContaining({
				contact_person_first_name: "Existing",
				contact_person_last_name: "Contact",
				contact_person_email: "existing@example.com",
				contact_person_phone: "+49 30 654321",
			}),
		);
	});

	it("creates a new institution", async () => {
		grantAllFieldsExcept();
		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedCreateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({
					name: "New Institution",
					categoryIds: [1],
					parent_organization: "Kultur Trägerverein",
					source: "Bezirksamt Mitte",
					utilization_status: "in_use",
					address: expect.objectContaining({
						street: "Main",
						street_number: "1",
						city: "Berlin",
						zipcode: "10115",
						lat: 52.5,
						lng: 13.4,
					}),
					website: "https://example.com",
					email: "contact@example.com",
					phone: "+49 30 123",
					legal_form: "e.V.",
					owner_type: "public",
					owner_name: "Eigentümer GmbH",
					rental_contract_type: "limited_lease",
					rental_contract_end: expect.any(Date),
					funding_type: "institutional_funding",
					funding_sources: [
						{
							source_name: "state_berlin",
							description: "Landesmittel",
						},
					],
					protection_status: "long_term_secured",
					protection_status_info: "Status bestätigt",
					protection_status_internal_notes:
						"Interne Hinweise zum Sicherungsstatus",
					shared_use_allowed: true,
					shared_use_equipment: "Tische, Stühle",
					shared_use_audience: "Proben und Lesungen",
					shared_use_availability: "Mo-Fr 10:00-18:00",
					shared_use_contact_person: "Kontakt: +49 30 222",
					accessibility: "Aufzug vorhanden",
					cost: "Miete je Nutzung",
					area: 550,
					capacity: 320,
					number_of_rooms: 9,
					notes: "Öffentliche Notiz",
					internal_notes: "Interne Notiz",
					contact_person_first_name: "Anna",
					contact_person_last_name: "Beispiel",
					contact_person_email: "contact@example.com",
					contact_person_phone: "+49 30 654321",
				}),
			);
		});
		expect(addInstitutionMock).toHaveBeenCalledTimes(1);
		expect(mockedShowSuccessToast).toHaveBeenCalledTimes(1);
		expect(closeModalMock).toHaveBeenCalledTimes(1);
	});

	it("shows user and group assignment fields in institution forms", () => {
		mockInstitutionFieldPermissions = {
			read: ["groups", "users"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		expect(findFieldByName(lastFormConfig?.fields, "groupIds")).toMatchObject({
			fieldMetaKey: "groups",
			type: "multiselect",
			options: [{ value: "10", label: "Admin Gruppe" }],
		});
		expect(findFieldByName(lastFormConfig?.fields, "userIds")).toMatchObject({
			fieldMetaKey: "users",
			type: "multiselect",
			options: expect.arrayContaining([
				expect.objectContaining({
					value: "user-1",
					label: "Ada Lovelace",
				}),
				expect.objectContaining({
					value: "user-2",
					label: "mail-only@example.com",
				}),
			]),
		});
	});

	it("builds the assignment section when one assignment field is readable", () => {
		mockInstitutionFieldPermissions = {
			read: ["users"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		expect(findFieldByName(lastFormConfig?.fields, "userIds")).toBeDefined();
		expect(findFieldByName(lastFormConfig?.fields, "groupIds")).toBeUndefined();
	});

	it("does not show assignment fields in submission forms", () => {
		mockInstitutionFieldPermissions = {
			read: ["groups", "users"],
			create: ["groups", "users"],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				permissionContext="submission"
				routePath="/account/institutions/new"
			/>,
		);

		expect(findFieldByName(lastFormConfig?.fields, "groupIds")).toBeUndefined();
		expect(findFieldByName(lastFormConfig?.fields, "userIds")).toBeUndefined();
	});

	it("submits assignments when the current action can change those fields", async () => {
		mockInstitutionFieldPermissions = {
			read: ["groups", "users"],
			create: ["groups", "users"],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedCreateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({
					groupIds: [10],
					userIds: ["user-1"],
				}),
			);
		});
	});

	it("does not submit unreadable assignment fields even when the action permission exists", async () => {
		mockInstitutionFieldPermissions = {
			read: ["users"],
			create: ["groups", "users"],
			update: [],
			delete: ["groups"],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedCreateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({
					userIds: ["user-1"],
				}),
			);
		});
		expect(mockedCreateInstitution).toHaveBeenCalledWith(
			expect.not.objectContaining({
				groupIds: expect.anything(),
			}),
		);
	});

	it("shows tags read-only without the tags change permission and does not submit them", async () => {
		mockInstitutionFieldPermissions = {
			read: ["tags"],
			create: [],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		await waitFor(() => {
			expect(findFieldByName(lastFormConfig?.fields, "tagIds")).toMatchObject({
				fieldMetaKey: "tags",
				type: "multiselect",
				disabled: true,
				multiselectCreateOption: undefined,
				options: [{ value: "7", label: "Kunst" }],
			});
		});

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => expect(mockedCreateInstitution).toHaveBeenCalled());
		expect(mockedCreateInstitution).toHaveBeenCalledWith(
			expect.not.objectContaining({ tagIds: expect.anything() }),
		);
	});

	it("lets users with the tags permission pick and add tags", async () => {
		mockInstitutionFieldPermissions = {
			read: ["tags"],
			create: ["tags"],
			update: [],
			delete: [],
			download: [],
			pinned: [],
		};

		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		expect(findFieldByName(lastFormConfig?.fields, "tagIds")).toMatchObject({
			disabled: false,
			multiselectCreateOption: expect.objectContaining({
				onCreate: expect.any(Function),
			}),
		});

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedCreateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({ tagIds: [7], newTagNames: ["Jazz"] }),
			);
		});
	});

	it("updates an existing institution", async () => {
		grantAllFieldsExcept();
		render(
			<InstitutionFormModal
				mode="edit"
				institution={
					{
						id: 2,
						name: "Existing",
						address: { id: 9 },
						categories: [],
					} as never
				}
				routePath="/account/institutions/2/edit"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedUpdateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({
					id: 2,
					name: "New Institution",
					parent_organization: "Kultur Trägerverein",
					source: "Bezirksamt Mitte",
					utilization_status: "in_use",
					address: expect.objectContaining({
						id: 9,
						street: "Main",
						street_number: "1",
						city: "Berlin",
						zipcode: "10115",
						lat: 52.5,
						lng: 13.4,
					}),
					website: "https://example.com",
					email: "contact@example.com",
					phone: "+49 30 123",
					legal_form: "e.V.",
					owner_type: "public",
					owner_name: "Eigentümer GmbH",
					rental_contract_type: "limited_lease",
					rental_contract_end: expect.any(Date),
					funding_type: "institutional_funding",
					funding_sources: [
						{
							source_name: "state_berlin",
							description: "Landesmittel",
						},
					],
					protection_status: "long_term_secured",
					protection_status_info: "Status bestätigt",
					protection_status_internal_notes:
						"Interne Hinweise zum Sicherungsstatus",
					shared_use_allowed: true,
					shared_use_equipment: "Tische, Stühle",
					shared_use_audience: "Proben und Lesungen",
					shared_use_availability: "Mo-Fr 10:00-18:00",
					shared_use_contact_person: "Kontakt: +49 30 222",
					accessibility: "Aufzug vorhanden",
					cost: "Miete je Nutzung",
					area: 550,
					capacity: 320,
					number_of_rooms: 9,
					notes: "Öffentliche Notiz",
					internal_notes: "Interne Notiz",
					contact_person_first_name: "Anna",
					contact_person_last_name: "Beispiel",
					contact_person_email: "contact@example.com",
					contact_person_phone: "+49 30 654321",
				}),
			);
		});
		expect(upsertInstitutionMock).toHaveBeenCalledTimes(1);
		expect(mockedShowSuccessToast).toHaveBeenCalledTimes(1);
		expect(closeModalMock).toHaveBeenCalledTimes(1);
	});

	it("does not submit fields the role may only read, so the update is not rejected", async () => {
		grantAllFieldsExcept(["culture_index_global"]);
		render(
			<InstitutionFormModal
				mode="edit"
				institution={
					{
						id: 2,
						name: "Existing",
						address: { id: 9 },
						categories: [],
					} as never
				}
				routePath="/account/institutions/2/edit"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => expect(mockedUpdateInstitution).toHaveBeenCalled());
		const payload = mockedUpdateInstitution.mock.calls[0]?.[0];
		expect(payload).not.toHaveProperty("culture_index_global");
		expect(payload).toMatchObject({ id: 2, website: "https://example.com" });
	});

	it("falls back to grouped account categories when the public category store is empty", () => {
		mockInstitutionStoreCategories = null;

		render(
			<InstitutionFormModal
				mode="edit"
				institution={
					{
						id: 2,
						name: "Existing",
						address: { id: 9 },
						categories: [],
					} as never
				}
				routePath="/account/institutions/2/edit"
			/>,
		);

		const categoryField = findFieldByName(
			lastFormConfig?.fields,
			"categoryFilters",
		);

		expect(categoryField?.filterPanel).toMatchObject({
			categoryGroups: [
				{
					id: 1,
					key: "cat-a",
					child_categories: [{ id: 2, key: "cat-b", parent_category_id: 1 }],
				},
			],
		});
	});

	it("allows clearing owner type through the select null option", () => {
		render(
			<InstitutionFormModal
				mode="edit"
				institution={
					{
						id: 2,
						name: "Existing",
						address: { id: 9 },
						categories: [],
						owner_type: "private",
					} as never
				}
				routePath="/account/institutions/2/edit"
			/>,
		);

		const ownerTypeField = findFieldByName(
			lastFormConfig?.fields,
			"owner_type",
		);

		expect(ownerTypeField).toMatchObject({
			type: "select",
			allowNullOption: true,
			nullOptionLabel: "Keine Angabe",
		});
	});

	it("does not flag the edited institution itself as duplicate when validator receives partial form data", () => {
		render(
			<InstitutionFormModal
				mode="edit"
				institution={
					{
						id: 2,
						name: "Existing",
						address: {
							id: 9,
							street: "Main",
							street_number: "1",
							zipcode: "10115",
							city: "Berlin",
						},
						categories: [],
					} as never
				}
				routePath="/account/institutions/2/edit"
			/>,
		);

		lastFormConfig?.onChange?.({
			name: "Existing",
			"address.streetLine": "Main 1",
			"address.city": "Berlin",
			"address.zip": "10115",
		});

		const basicSection = lastFormConfig?.fields?.[0] as
			| { fields?: Array<Record<string, unknown>> }
			| undefined;
		const nameField = basicSection?.fields?.find(
			(field) => field.name === "name",
		) as
			| {
					validators?: Array<
						(
							value: unknown,
							formData: Record<string, unknown>,
						) => string | undefined
					>;
			  }
			| undefined;
		const duplicateValidator = nameField?.validators?.[0];

		expect(typeof duplicateValidator).toBe("function");
		expect(
			duplicateValidator?.("Existing", {
				name: "Existing",
				"address.streetLine": "Main 1",
				"address.city": "Berlin",
				"address.zip": "10115",
			}),
		).toBeUndefined();
	});

	it("includes protection status internal notes in the form config", () => {
		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		const field = findFieldByName(
			lastFormConfig?.fields as Array<Record<string, unknown>> | undefined,
			"protection_status_internal_notes",
		);

		expect(field).toEqual(
			expect.objectContaining({
				name: "protection_status_internal_notes",
				type: "textarea",
			}),
		);
	});

	it("shared_use_allowed field uses boolean option values, not strings", () => {
		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		const field = findFieldByName(
			lastFormConfig?.fields as Array<Record<string, unknown>> | undefined,
			"shared_use_allowed",
		);

		expect(field).toBeDefined();
		const options = field?.options as Array<{ value: unknown }> | undefined;
		expect(options).toBeDefined();
		expect(options?.map((o) => o.value)).toEqual([true, false]);
		expect(field).toMatchObject({
			allowNullOption: true,
			nullOptionLabel: "Keine Angabe",
		});
	});

	it("shared_use_allowed condition triggers on boolean true, not string", () => {
		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		const detailsSection = findFieldByName(
			lastFormConfig?.fields as Array<Record<string, unknown>> | undefined,
			"shared_use_details",
		);

		expect(detailsSection).toBeDefined();
		const condition = detailsSection?.condition as
			| ((data: Record<string, unknown>) => boolean)
			| undefined;

		expect(condition?.({ shared_use_allowed: true })).toBe(true);
		expect(condition?.({ shared_use_allowed: false })).toBe(false);
		expect(condition?.({ shared_use_allowed: "yes" })).toBe(false);
	});

	it("submits shared_use_allowed as boolean true to the server action", async () => {
		grantAllFieldsExcept();
		render(
			<InstitutionFormModal
				mode="create"
				routePath="/account/institutions/new"
			/>,
		);

		fireEvent.click(screen.getByRole("button", { name: "submit-form" }));

		await waitFor(() => {
			expect(mockedCreateInstitution).toHaveBeenCalledWith(
				expect.objectContaining({
					shared_use_allowed: true,
				}),
			);
		});
	});
});
