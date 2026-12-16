"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { DialogTitle } from "@/components/ui/dialog";
import { Modal } from "@/components/Modals/Modal";
import { useRoutedModalClose } from "@/components/Modals/useRoutedModalClose";
import { FormWrapper } from "@/components/FormWrapper";
import { FormWrapperLoadingSkeleton } from "@/components/FormWrapper/FormWrapperLoadingSkeleton";
import type { FormWrapperConfig } from "@/components/FormWrapper";
import { useAccountStore } from "@/lib/store/accountStore";
import {
	createRole,
	deleteRole,
	getRoleById,
	getRoleFieldOrder,
	updateRole,
} from "@/server/actions/roles";
import type {
	Role,
	RoleActionErrorCode,
	RoleFieldOrderState,
	RoleTablePermissionInput,
} from "@/types/role";
import { INSTITUTION_PERMISSION_FIELDS } from "@/types/institution";
import type { Action } from "@/generated/prisma";
import type {
	PermissionAction,
	PermissionScope,
	TablePermissionValue,
} from "@/components/FormWrapper/types";
import { getSubmitLabel, toOptionalText } from "@/lib/utils/formUtils";
import { showSuccessToast } from "@/lib/utils/feedbackToast";
import { triggerAccountRefresh } from "@/components/Account/AccountAutoRefresh";

type RoleFormModalProps = {
	mode: "create" | "edit";
	roleId?: string;
	routePath?: string;
	returnTo?: string;
};

const INSTITUTION_FIELDS = INSTITUTION_PERMISSION_FIELDS;

const DEFAULT_FIELD_ORDER = [...INSTITUTION_FIELDS];
const DEFAULT_PINNED_FIELDS = ["status", "id", "name"] as const;

const formatFieldLabel = (value: string) =>
	value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const getPermissionFieldTranslationKey = (field: string) => {
	if (field.startsWith("address.")) {
		return field.replace("address.", "");
	}
	if (field.startsWith("contact_person.")) {
		return field.replace("contact_person.", "contact_person_");
	}
	return field;
};

const getRelationSectionId = (field: string) => {
	const separatorIndex = field.indexOf(".");
	return separatorIndex > 0 ? field.slice(0, separatorIndex) : null;
};

const getRelationShortLabel = (
	sectionId: string,
	t: (key: string, options?: { defaultValue?: string }) => string,
) => {
	if (sectionId === "address") {
		return t("content.roleFormModal.permissions.fields.sectionShort.address", {
			defaultValue: "Adr.",
		});
	}
	if (sectionId === "contact_person") {
		return t(
			"content.roleFormModal.permissions.fields.sectionShort.contact_person",
			{ defaultValue: "AP" },
		);
	}
	return undefined;
};

const getDialogTitle = (
	mode: RoleFormModalProps["mode"],
	t: (key: string) => string,
) =>
	mode === "create"
		? t("content.roleFormModal.dialog.title.create")
		: t("content.roleFormModal.dialog.title.edit");

const buildPermissionSnapshot = (
	resolvedRole: Role | undefined,
	tableTargets: { key: string; label: string }[],
) => {
	const tablePermissions = resolvedRole?.table_permissions ?? [];
	const fieldPermissions = resolvedRole?.field_permissions ?? [];
	const allowedTables = new Set(tableTargets.map((table) => table.key));

	const tableValue: Record<string, TablePermissionValue> = {};
	const tableMeta: Record<
		string,
		{ actions: Set<Action>; hasAll: boolean; hasOwn: boolean }
	> = {};
	const fieldValue: Record<string, Action[]> = {};
	for (const permission of tablePermissions) {
		if (!allowedTables.has(permission.table)) continue;
		if (!tableMeta[permission.table]) {
			tableMeta[permission.table] = {
				actions: new Set(),
				hasAll: false,
				hasOwn: false,
			};
		}
		const meta = tableMeta[permission.table];
		meta.actions.add(permission.action);
		if ((permission.scope ?? "own") === "all") {
			meta.hasAll = true;
		} else {
			meta.hasOwn = true;
		}
	}

	Object.entries(tableMeta).forEach(([table, meta]) => {
		tableValue[table] = {
			actions: Array.from(meta.actions) as PermissionAction[],
			scope: meta.hasAll && !meta.hasOwn ? "all" : "own",
		};
	});

	for (const permission of fieldPermissions) {
		if (!fieldValue[permission.field]) {
			fieldValue[permission.field] = [];
		}
		if (!fieldValue[permission.field].includes(permission.action)) {
			fieldValue[permission.field].push(permission.action);
		}
	}
	return { tableValue, fieldValue };
};

const getTableTargets = (t: (key: string) => string) => [
	{
		key: "institution",
		label: t("content.roleFormModal.permissions.tables.institution"),
	},
	{
		key: "submission",
		label: t("content.roleFormModal.permissions.tables.submission"),
	},
	{
		key: "entity_audit",
		label: t("content.roleFormModal.permissions.tables.entity_audit"),
		actions: ["read"] as PermissionAction[],
	},
	{ key: "user", label: t("content.roleFormModal.permissions.tables.user") },
	{ key: "group", label: t("content.roleFormModal.permissions.tables.group") },
	{ key: "role", label: t("content.roleFormModal.permissions.tables.role") },
	{
		key: "address",
		label: t("content.roleFormModal.permissions.tables.address"),
		actions: ["read"] as PermissionAction[],
	},
	{
		key: "category",
		label: t("content.roleFormModal.permissions.tables.category"),
	},
	{
		key: "answer",
		label: t("content.roleFormModal.permissions.tables.answer"),
		actions: ["read"] as PermissionAction[],
	},
];

const getActionLabels = (t: (key: string) => string) => ({
	read: t("enumMap.institution_action.read"),
	create: t("enumMap.institution_action.create"),
	update: t("enumMap.institution_action.update"),
	delete: t("enumMap.institution_action.delete"),
	download: t("enumMap.institution_action.download"),
});

const buildFieldSections = (
	t: (key: string, options?: { defaultValue?: string }) => string,
	fieldOrder: readonly string[],
	pinnedFields: ReadonlySet<string>,
) => {
	const orderByField = new Map(
		fieldOrder.map((field, index) => [field, index]),
	);
	return [
		{
			id: "all",
			title: "",
			fields: [...INSTITUTION_FIELDS]
				.sort(
					(left, right) =>
						(orderByField.get(left) ?? Number.MAX_SAFE_INTEGER) -
							(orderByField.get(right) ?? Number.MAX_SAFE_INTEGER) ||
						left.localeCompare(right),
				)
				.map((field) => {
					const sectionId = getRelationSectionId(field);
					const isRelationField = Boolean(sectionId);
					const translationKey = getPermissionFieldTranslationKey(field);
					return {
						key: field,
						label: t(`enumMap.field_names.${translationKey}.label`, {
							defaultValue: formatFieldLabel(translationKey),
						}),
						relationLabel:
							sectionId && isRelationField
								? t(
										`content.roleFormModal.permissions.fields.sections.${sectionId}`,
										{
											defaultValue: formatFieldLabel(sectionId),
										},
									)
								: undefined,
						relationShortLabel:
							sectionId && isRelationField
								? getRelationShortLabel(sectionId, t)
								: undefined,
						isRelationField,
						isPinned: pinnedFields.has(field),
					};
				}),
		},
	];
};

const mergeInstitutionFieldOrder = (fieldOrder: readonly string[]) => {
	const seen = new Set<string>();
	const orderedFields = fieldOrder.filter((field) => {
		if (!(INSTITUTION_FIELDS as readonly string[]).includes(field))
			return false;
		if (seen.has(field)) return false;
		seen.add(field);
		return true;
	});

	return [
		...orderedFields,
		...DEFAULT_FIELD_ORDER.filter((field) => !seen.has(field)),
	];
};

const normalizeRoleFieldOrderState = (
	fieldOrderState: RoleFieldOrderState,
): RoleFieldOrderState => {
	const fields = mergeInstitutionFieldOrder(fieldOrderState.fields);
	const pinnedFields = fieldOrderState.pinnedFields.filter((field) =>
		fields.includes(field),
	);
	return {
		fields,
		pinnedFields:
			pinnedFields.length > 0 ? pinnedFields : [...DEFAULT_PINNED_FIELDS],
	};
};

type UseResolvedRoleResult = {
	numericRoleId?: number;
	resolvedRole?: Role;
	isWaitingForRole: boolean;
	showNotFound: boolean;
};

const useResolvedRole = (
	mode: RoleFormModalProps["mode"],
	roleId: string | undefined,
	roles: Role[],
): UseResolvedRoleResult => {
	const [fetchedRole, setFetchedRole] = useState<Role | null>(null);
	const [isFetchingRole, setIsFetchingRole] = useState(false);
	const [hasFetchedRole, setHasFetchedRole] = useState(false);

	const numericRoleId = useMemo(() => {
		if (!roleId) return undefined;
		const parsed = Number(roleId);
		return Number.isFinite(parsed) ? parsed : undefined;
	}, [roleId]);

	const role = useMemo<Role | undefined>(() => {
		if (mode !== "edit" || !numericRoleId) return undefined;
		return roles.find((item) => item.id === numericRoleId);
	}, [mode, numericRoleId, roles]);

	useEffect(() => {
		if (mode !== "edit" || !numericRoleId || role || hasFetchedRole) return;

		let isMounted = true;
		setIsFetchingRole(true);
		void getRoleById(numericRoleId)
			.then((result) => {
				if (!isMounted) return;
				setFetchedRole(result ?? null);
			})
			.catch(() => {
				if (!isMounted) return;
				setFetchedRole(null);
			})
			.finally(() => {
				if (!isMounted) return;
				setHasFetchedRole(true);
				setIsFetchingRole(false);
			});

		return () => {
			isMounted = false;
		};
	}, [mode, numericRoleId, role, hasFetchedRole]);

	const resolvedRole = role ?? fetchedRole ?? undefined;
	const isWaitingForRole =
		mode === "edit" && !resolvedRole && (isFetchingRole || !hasFetchedRole);
	const showNotFound = mode === "edit" && !isWaitingForRole && !resolvedRole;

	return { numericRoleId, resolvedRole, isWaitingForRole, showNotFound };
};

const buildPermissionInputs = (data: Record<string, unknown>) => {
	const tablePermissionsValue =
		(data.tablePermissions as Record<
			string,
			TablePermissionValue | Action[]
		>) ?? {};
	const fieldPermissionsValue =
		(data.fieldPermissions as Record<string, Action[]>) ?? {};
	const normalizeScope = (value: unknown): PermissionScope =>
		value === "all" ? "all" : "own";
	const tablePermissionsInput: RoleTablePermissionInput[] = [];
	const defaultScope: PermissionScope = "own";
	Object.entries(tablePermissionsValue).forEach(([table, entry]) => {
		if (Array.isArray(entry)) {
			entry.forEach((action) => {
				tablePermissionsInput.push({
					table,
					action,
					scope: defaultScope,
				});
			});
			return;
		}
		entry.actions.forEach((action) => {
			tablePermissionsInput.push({
				table,
				action,
				scope: normalizeScope(entry.scope),
			});
		});
	});
	const fieldPermissionsInput = [
		...Object.entries(fieldPermissionsValue).flatMap(([field, actions]) =>
			actions.map((action) => ({
				table: "institution",
				field,
				action,
			})),
		),
	];

	return { tablePermissionsInput, fieldPermissionsInput };
};

const translateRoleFormError = (
	t: (key: string, options?: { defaultValue?: string }) => string,
	errorCode: RoleActionErrorCode,
) => {
	switch (errorCode) {
		case "nameTaken":
			return t("content.roleFormModal.errors.nameTaken");
		case "notFound":
			return t("content.roleFormModal.errors.notFound");
		case "forbidden":
			return t("content.roleFormModal.errors.forbidden", {
				defaultValue: "You are not allowed to change this role.",
			});
		case "systemRole":
			return t("content.roleFormModal.errors.systemRole", {
				defaultValue: "System roles cannot be deleted.",
			});
		default:
			return t("content.roleFormModal.errors.unexpected");
	}
};

const useRoleSubmit = (
	mode: RoleFormModalProps["mode"],
	numericRoleId: number | undefined,
	onClose: () => void,
	onSuccess: (mode: RoleFormModalProps["mode"]) => void,
	onError: (errorCode: RoleActionErrorCode) => void,
	fieldOrder: readonly string[],
) => {
	const router = useRouter();
	const [submitting, setSubmitting] = useState(false);
	const addRole = useAccountStore((state) => state.addRole);
	const upsertRole = useAccountStore((state) => state.upsertRole);

	const handleSubmit = async (data: Record<string, unknown>) => {
		if (submitting) return;
		setSubmitting(true);

		const description = toOptionalText(data.description);
		const { tablePermissionsInput, fieldPermissionsInput } =
			buildPermissionInputs(data);
		const fieldOrderInput = {
			table: "institution",
			fields: [...fieldOrder],
		};

		try {
			if (mode === "create") {
				const result = await createRole({
					name: String(data.name ?? ""),
					description,
					tablePermissions: tablePermissionsInput,
					fieldPermissions: fieldPermissionsInput,
					fieldOrder: fieldOrderInput,
				});
				if (!result.ok) {
					onError(result.error);
					return;
				}
				addRole(result.data);
			} else if (numericRoleId) {
				const result = await updateRole({
					id: numericRoleId,
					name: String(data.name ?? ""),
					description,
					tablePermissions: tablePermissionsInput,
					fieldPermissions: fieldPermissionsInput,
					fieldOrder: fieldOrderInput,
				});
				if (!result.ok) {
					onError(result.error);
					return;
				}
				if (result.data) {
					upsertRole(result.data);
				}
			}

			onSuccess(mode);
			onClose();
			// Refresh after navigating: a server-side revalidatePath would race the close (Next 16.4+)
			router.refresh();
			triggerAccountRefresh(["roles", "entityAudits"]);
		} catch {
			onError("unexpected");
		} finally {
			setSubmitting(false);
		}
	};

	return { handleSubmit, submitting };
};

const buildRoleFormConfig = ({
	mode,
	t,
	resolvedRole,
	submitting,
	permissionSnapshot,
	onSubmit,
	onCancel,
}: {
	mode: RoleFormModalProps["mode"];
	t: (key: string) => string;
	resolvedRole?: Role;
	submitting: boolean;
	permissionSnapshot: {
		tableValue: Record<string, TablePermissionValue>;
		fieldValue: Record<string, Action[]>;
	};
	onSubmit: (data: Record<string, unknown>) => void | Promise<void>;
	onCancel: () => void;
}): FormWrapperConfig => ({
	fields: [
		{
			name: "detailsSection",
			type: "section",
			fields: [
				{
					name: "name",
					label: t("content.roleFormModal.form.details.fields.name.label"),
					type: "text",
					required: true,
					placeholder: t(
						"content.roleFormModal.form.details.fields.name.placeholder",
					),
					layout: { span: "full" },
				},
				{
					name: "description",
					label: t(
						"content.roleFormModal.form.details.fields.description.label",
					),
					type: "textarea",
					placeholder: t(
						"content.roleFormModal.form.details.fields.description.placeholder",
					),
					layout: { span: "full" },
				},
			],
		},
	],

	onSubmit,
	showCancel: true,
	cancelLabel: t("content.roleFormModal.actions.cancel"),
	onCancel,
	submitLabel: getSubmitLabel(mode, submitting, {
		create: {
			default: t("content.roleFormModal.actions.create"),
			loading: t("content.roleFormModal.actions.creating"),
		},
		edit: {
			default: t("content.roleFormModal.actions.save"),
			loading: t("content.roleFormModal.actions.saving"),
		},
	}),
	initialValues: {
		name: resolvedRole?.name ?? "",
		description: resolvedRole?.description ?? "",
		tablePermissions: permissionSnapshot.tableValue,
		fieldPermissions: permissionSnapshot.fieldValue,
	},
});

const renderDialogBody = (
	isWaitingForRole: boolean,
	t: (key: string) => string,
	formConfig: FormWrapperConfig,
	resolvedRole: Role | undefined,
	mode: RoleFormModalProps["mode"],
	tableTargets: { key: string; label: string }[],
	actionLabels: Record<string, string>,
	fieldSections: {
		id: string;
		title: string;
		fields: {
			key: string;
			label: string;
			relationLabel?: string;
			relationShortLabel?: string;
			isRelationField?: boolean;
			isPinned?: boolean;
		}[];
	}[],
	onReorderFields: (fields: { key: string; label: string }[]) => void,
) => {
	if (isWaitingForRole) {
		return <FormWrapperLoadingSkeleton />;
	}

	return (
		<FormWrapper
			key={resolvedRole?.id ?? mode}
			config={{
				...formConfig,
				fields: [
					...formConfig.fields,
					{
						name: "permissionsSection",
						type: "section",
						title: t("content.roleFormModal.permissions.title"),
						fields: [
							{
								name: "tablePermissions",
								label: t("content.roleFormModal.permissions.table.title"),
								description: t(
									"content.roleFormModal.permissions.table.description",
								),
								type: "tablePermissions",
								tablePermissions: {
									tables: tableTargets,
									actionLabels,
									scopeLabel: t(
										"content.roleFormModal.permissions.scope.label",
									),
									scopeDescription: t(
										"content.roleFormModal.permissions.scope.description",
									),
									scopeOptions: [
										{
											value: "own",
											label: t("content.roleFormModal.permissions.scope.own"),
										},
										{
											value: "all",
											label: t("content.roleFormModal.permissions.scope.all"),
										},
									],
								},
								layout: { span: "full" },
							},
							{
								name: "fieldPermissions",
								label: t("content.roleFormModal.permissions.fields.title"),
								description: t(
									"content.roleFormModal.permissions.fields.description",
								),
								type: "fieldPermissions",
								fieldPermissions: {
									sections: fieldSections,
									actionLabels,
									fieldLabel: t(
										"content.roleFormModal.permissions.fields.columnLabel",
									),
									reorderable: true,
									reorderLabel: t(
										"content.roleFormModal.permissions.fields.reorderLabel",
									),
									onReorderFields: (_sectionId, nextFields) =>
										onReorderFields(nextFields),
								},
								layout: { span: "full" },
							},
						],
					},
				],
			}}
		/>
	);
};

export function RoleFormModal({
	mode,
	roleId,
	routePath,
	returnTo,
}: RoleFormModalProps) {
	const router = useRouter();
	const { t } = useTranslation();
	const roles = useAccountStore((state) => state.roles);
	const removeRoleFromStore = useAccountStore((state) => state.removeRole);
	const [isDeleting, setIsDeleting] = useState(false);
	const [showDeleteDialog, setShowDeleteDialog] = useState(false);
	const [deleteError, setDeleteError] = useState<{
		title: string;
		description: string;
	} | null>(null);
	const [submitError, setSubmitError] = useState<string | null>(null);

	const handleClose = useRoutedModalClose({ returnTo });

	const { numericRoleId, resolvedRole, isWaitingForRole, showNotFound } =
		useResolvedRole(mode, roleId, roles);
	const [fieldOrder, setFieldOrder] = useState<string[]>(DEFAULT_FIELD_ORDER);
	const [pinnedFields, setPinnedFields] = useState<string[]>([
		...DEFAULT_PINNED_FIELDS,
	]);
	const isFieldOrderDirtyRef = useRef(false);
	useEffect(() => {
		let isMounted = true;
		void getRoleFieldOrder("institution")
			.then((orderState) => {
				if (!isMounted || isFieldOrderDirtyRef.current) return;
				const normalizedOrderState = normalizeRoleFieldOrderState(orderState);
				setFieldOrder(normalizedOrderState.fields);
				setPinnedFields(normalizedOrderState.pinnedFields);
			})
			.catch(() => {
				if (!isMounted || isFieldOrderDirtyRef.current) return;
				setFieldOrder(DEFAULT_FIELD_ORDER);
				setPinnedFields([...DEFAULT_PINNED_FIELDS]);
			});

		return () => {
			isMounted = false;
		};
	}, []);
	const handleSuccess = (nextMode: RoleFormModalProps["mode"]) => {
		const keyPrefix =
			nextMode === "create"
				? "roleFormModal.feedback.create"
				: "roleFormModal.feedback.update";
		showSuccessToast(
			t(`content.${keyPrefix}.title`),
			t(`content.${keyPrefix}.description`),
		);
	};
	const { handleSubmit, submitting } = useRoleSubmit(
		mode,
		numericRoleId,
		handleClose,
		handleSuccess,
		(errorCode) => setSubmitError(translateRoleFormError(t, errorCode)),
		fieldOrder,
	);

	const tableTargets = useMemo(() => getTableTargets(t), [t]);
	const actionLabels = useMemo(() => getActionLabels(t), [t]);
	const pinnedFieldSet = useMemo(() => new Set(pinnedFields), [pinnedFields]);
	const fieldSections = useMemo(
		() => buildFieldSections(t, fieldOrder, pinnedFieldSet),
		[t, fieldOrder, pinnedFieldSet],
	);
	const isSystemRole = resolvedRole?.is_system ?? false;
	const permissionSnapshot = useMemo(
		() => buildPermissionSnapshot(resolvedRole, tableTargets),
		[resolvedRole, tableTargets],
	);

	const formConfig = useMemo(() => {
		const baseConfig = buildRoleFormConfig({
			mode,
			t,
			resolvedRole,
			submitting,
			permissionSnapshot,
			onSubmit: handleSubmit,
			onCancel: handleClose,
		});
		if (mode !== "edit" || !resolvedRole) return baseConfig;
		return {
			...baseConfig,
			deleteAction: {
				label: t("content.roleFormModal.delete.button"),
				onClick: () => setShowDeleteDialog(true),
				disabled: isDeleting || submitting || isSystemRole,
				className: "p-0!",
			},
		};
	}, [
		mode,
		t,
		resolvedRole,
		submitting,
		isDeleting,
		permissionSnapshot,
		handleSubmit,
		handleClose,
		handleSuccess,
	]);

	const autoCloseError =
		showNotFound && !isDeleting
			? {
					active: true,
					title: t("content.roleFormModal.dialog.notFound.title"),
					description: t("content.roleFormModal.dialog.notFound.description"),
				}
			: undefined;

	return (
		<Modal
			title={getDialogTitle(mode, t)}
			variant="editor"
			hasFooter={false}
			routePath={routePath}
			returnTo={returnTo}
			autoCloseError={autoCloseError}
			confirmDialog={
				showDeleteDialog && resolvedRole
					? {
							open: true,
							status: "warning",
							title: t("content.roleFormModal.delete.confirmTitle", {
								defaultValue: "Delete role?",
							}),
							description: t(
								"content.roleFormModal.delete.confirmDescription",
								{
									defaultValue:
										"This will permanently remove the role. This action cannot be undone.",
								},
							),
							confirmLabel: t("content.roleFormModal.delete.confirm"),
							cancelLabel: t("content.roleFormModal.delete.cancel", {
								defaultValue: "Cancel",
							}),
							onCancel: () => setShowDeleteDialog(false),
							onConfirm: async () => {
								if (isDeleting || isSystemRole) return;
								setIsDeleting(true);
								const result = await deleteRole(resolvedRole.id);
								if (!result.ok) {
									setDeleteError({
										title: t("content.roleFormModal.delete.errorTitle", {
											defaultValue: "Delete failed",
										}),
										description: translateRoleFormError(t, result.error),
									});
									setShowDeleteDialog(false);
									setIsDeleting(false);
									return;
								}
								handleClose();
								router.refresh();
								triggerAccountRefresh(["roles", "entityAudits"]);
								try {
									queueMicrotask(() => {
										removeRoleFromStore(resolvedRole.id);
										showSuccessToast(
											t("content.roleFormModal.feedback.delete.title", {
												defaultValue: "Role deleted",
											}),
											t("content.roleFormModal.feedback.delete.description", {
												defaultValue: "The role has been removed successfully.",
											}),
										);
									});
								} finally {
									setIsDeleting(false);
								}
							},
							onOpenChange: (open) => {
								if (!open) setShowDeleteDialog(false);
							},
						}
					: undefined
			}
			errorDialog={
				deleteError || submitError
					? {
							open: true,
							title: deleteError ? deleteError.title : t("common.error"),
							description: deleteError?.description ?? submitError ?? "",
							confirmLabel: t("common.close"),
							onConfirm: () => {
								setDeleteError(null);
								setSubmitError(null);
							},
							onOpenChange: (open) => {
								if (!open) {
									setDeleteError(null);
									setSubmitError(null);
								}
							},
						}
					: undefined
			}
		>
			<div className="flex h-full flex-col">
				<div className="px-6 py-8 md:px-10">
					<DialogTitle className="title">{getDialogTitle(mode, t)}</DialogTitle>
				</div>
				{autoCloseError ? null : (
					<div className="flex-1 overflow-auto px-6 py-6 md:px-10 flex flex-col">
						{renderDialogBody(
							isWaitingForRole,
							t,
							formConfig,
							resolvedRole,
							mode,
							tableTargets,
							actionLabels,
							fieldSections,
							(nextFields) => {
								isFieldOrderDirtyRef.current = true;
								const nextFieldKeys = nextFields.map((field) => field.key);
								setFieldOrder((currentOrder) => {
									const pinnedFieldsForReorder = new Set(pinnedFields);
									return mergeInstitutionFieldOrder([
										...currentOrder.filter((field) =>
											pinnedFieldsForReorder.has(field),
										),
										...nextFieldKeys.filter(
											(field) => !pinnedFieldsForReorder.has(field),
										),
										...currentOrder.filter(
											(field) =>
												!pinnedFieldsForReorder.has(field) &&
												!nextFieldKeys.includes(field),
										),
									]);
								});
							},
						)}
					</div>
				)}
			</div>
		</Modal>
	);
}
