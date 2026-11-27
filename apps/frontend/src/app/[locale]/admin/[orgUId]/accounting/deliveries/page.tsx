import { EePage } from '@/edition/enterprise-page';

export default function Page(props: {
  params: Promise<{ locale: string; orgUId: string }>;
}) {
  return <EePage ee="accounting-deliveries-page" params={props.params} />;
}
