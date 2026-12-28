import { people } from 'ionicons/icons';

import { Icon } from '@/components/ui/icon';

export function GroupLogo({ uri, size = 56 }: { uri: string | null; size?: number }) {
  if (uri) {
    return (
      <img
        src={uri}
        alt="Logo do grupo"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full bg-group text-on-group"
      style={{ width: size, height: size }}>
      <Icon icon={people} className="size-1/2" />
    </span>
  );
}
