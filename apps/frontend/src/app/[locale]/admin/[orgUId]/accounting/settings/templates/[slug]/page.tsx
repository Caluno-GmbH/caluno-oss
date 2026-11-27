import { EePage } from '@/edition/enterprise-page';

export default function Page(props: {
  params: Promise<{ locale: string; orgUId: string; slug: string }>;
}) {
  return <EePage ee="accounting-template-builder-page" params={props.params} />;
}
