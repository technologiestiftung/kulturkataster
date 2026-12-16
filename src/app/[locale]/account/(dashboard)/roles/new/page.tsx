import { RoleFormModal } from "@/components/Roles/RoleFormModal";

export default function NewRolePage() {
	return (
		<RoleFormModal
			mode="create"
			routePath="/account/roles/new"
			returnTo="/account/roles"
		/>
	);
}
