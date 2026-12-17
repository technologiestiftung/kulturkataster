import { GroupFormModal } from "@/components/Groups/GroupFormModal";

export default function NewGroupPage() {
	return (
		<GroupFormModal
			mode="create"
			routePath="/account/groups/new"
			returnTo="/account/groups"
		/>
	);
}
