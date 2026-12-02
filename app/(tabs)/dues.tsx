import { BilingualLabel, Screen } from '@/components/ui';
import { DuesView } from '@/features/dues/DuesView';

export default function DuesTab() {
  return (
    <Screen topInset={false}>
      <BilingualLabel i18nKey="dues.title" variant="heading" />
      <DuesView />
    </Screen>
  );
}
