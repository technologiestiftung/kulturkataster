import { GroupFormModal } from "@/components/Groups/GroupFormModal";

export default function NewGroupModal() {
	return <GroupFormModal mode="create" routePath="/account/groups/new" />;
}
