import { EePage } from '@/edition/enterprise-page';

export default function Page(props: { params: Promise<{ locale: string }> }) {
  return <EePage ee="my-documents-page" params={props.params} />;
}
