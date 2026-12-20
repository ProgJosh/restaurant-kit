import type { ReactNode } from 'react';

// Screens without an href are not built yet
const SCREENS: { name: string; href?: string }[] = [
  { name: 'Today' }, { name: 'Orders', href: '/staff/orders' }, { name: 'Reservations', href: '/staff/reservations' }, { name: 'Menu', href: '/staff/menu' },
];

const item = 'flex min-h-[46px] items-center justify-between gap-2.5 rounded-control px-3.5 font-semibold';

export default function StaffShell({ current, counts, staff, children }: { current: string; counts: Record<string, number>; staff: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col text-base wide:flex-row">
      <aside className="flex flex-wrap gap-x-3 gap-y-1 bg-leaf px-4 py-3.5 text-capiz wide:w-[220px] wide:flex-none wide:flex-col wide:flex-nowrap wide:gap-7 wide:pb-5 wide:pt-[26px]">
        <span className="display px-3.5 text-[34px] leading-[.8] max-wide:self-center">Dulang</span>
        <nav aria-label="Staff" className="flex flex-wrap gap-1 wide:flex-col">
          {SCREENS.map(({ name, href }) => {
            const content = (
              <>
                <span>{name}</span>
                {counts[name] ? <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-yolk text-sm font-extrabold text-ink">{counts[name]}</span> : null}
              </>
            );
            return href
              ? <a key={name} href={href} aria-current={current === name ? 'page' : undefined} className={`${item} ${current === name ? 'bg-leaf-2' : ''}`}>{content}</a>
              : <span key={name} aria-disabled="true" title="Not built yet" className={`${item} opacity-50`}>{content}</span>;
          })}
        </nav>
        <p className="mt-auto break-words px-3.5 text-[15px] leading-normal max-wide:hidden">{staff}</p>
      </aside>
      <main className="min-w-0 flex-1 px-4 pb-10 pt-5 wide:px-8 wide:pb-12 wide:pt-7">{children}</main>
    </div>
  );
}
