import { EePage } from '@/edition/enterprise-page';

export default function Page(props: {
  params: Promise<{ locale: string; membershipId: string; documentId: string }>;
  searchParams: Promise<{ kind?: string }>;
}) {
  return (
    <EePage
      ee="volunteer-document-preview-page"
      params={props.params}
      searchParams={props.searchParams}
    />
  );
}
