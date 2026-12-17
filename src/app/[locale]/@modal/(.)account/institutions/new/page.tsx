import { InstitutionFormModal } from "@/components/Institution/InstitutionFormModal";

export default function NewInstitutionModal() {
	return (
		<InstitutionFormModal mode="create" routePath="/account/institutions/new" />
	);
}
