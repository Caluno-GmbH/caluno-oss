import { EePage } from '@/edition/enterprise-page';

export default function Page(props: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ kind?: string; id?: string }>;
}) {
  return (
    <EePage
      ee="complete-profile-sheet-page"
      params={props.params}
      searchParams={props.searchParams}
    />
  );
}
