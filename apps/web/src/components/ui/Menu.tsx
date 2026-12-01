import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;

export function MenuContent({
  children,
  align = 'end',
}: {
  children: ReactNode;
  align?: 'start' | 'end';
}) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        align={align}
        sideOffset={6}
        className="z-40 min-w-56 origin-[var(--radix-dropdown-menu-content-transform-origin)] animate-[pop-in_150ms_var(--ease-out-quick)] rounded-panel bg-crease p-1 shadow-[inset_0_0_0_1px_var(--color-rule-strong)]"
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export function MenuItem({
  children,
  onSelect,
  tone = 'default',
}: {
  children: ReactNode;
  onSelect?: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className={cn(
        'flex h-9 cursor-default items-center gap-2.5 rounded-control px-2.5 text-body outline-none select-none',
        'data-[highlighted]:bg-pitch',
        tone === 'danger' ? 'text-leather' : 'text-seam data-[highlighted]:text-chalk',
      )}
    >
      {children}
    </DropdownMenu.Item>
  );
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <DropdownMenu.Label className="eyebrow px-2.5 pt-2 pb-1.5">{children}</DropdownMenu.Label>;
}

export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1 h-px bg-rule" />;
}
