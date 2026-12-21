import * as React from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "./drawer";
import { Modal } from "./modal";
import { cn } from "@/lib/utils";

export interface MobileSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  isMobile?: boolean;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

/**
 * Kontainer adaptif: menjadi native bottom sheet (Vaul Drawer) saat mode mobile,
 * dan kembali ke Modal Dialog standar saat mode desktop.
 */
export function MobileSheet({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  isMobile = true,
  size = "md",
  className,
}: MobileSheetProps) {
  if (!isMobile) {
    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={title}
        description={description}
        footer={footer}
        size={size}
        className={className}
      >
        {children}
      </Modal>
    );
  }

  return (
    <Drawer open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent
        className={cn(
          "mx-auto flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-slate-200 bg-white p-0 shadow-2xl",
          className,
        )}
      >
        {(title || description) && (
          <DrawerHeader className="shrink-0 border-b border-slate-100 px-5 pt-3 pb-3.5 text-left">
            {title && (
              <DrawerTitle className="font-heading text-base font-bold text-slate-900">
                {title}
              </DrawerTitle>
            )}
            {description && (
              <DrawerDescription className="mt-0.5 text-xs text-slate-500">
                {description}
              </DrawerDescription>
            )}
          </DrawerHeader>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>
        {footer && (
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
