import EmployeePromosPage from "../../../components/site_sale_2/EmployeePromosPage";
import { parseEmployeePromoTemplateRoute } from "../../../components/site_sale_2/employeePromoScope";

export async function getServerSideProps({ params }) {
  const props = parseEmployeePromoTemplateRoute(params?.id);
  return props ? { props } : { notFound: true };
}

export default function EmployeePromoTemplatePage({ initialPromoCity, initialPromoAppointment }) {
  return (
    <EmployeePromosPage
      initialPromoCity={initialPromoCity}
      initialPromoAppointment={initialPromoAppointment}
    />
  );
}
