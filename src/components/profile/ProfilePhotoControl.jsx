import React from 'react';
import { UserRound } from 'lucide-react';

// The old control signed a caller-visible URI and wrote identity/log fields
// directly after upload. A readable profile does not establish object ownership.
// Preserve stored photos and use an accessible non-identifying fallback.
export default function ProfilePhotoControl() {
  return <div className="w-24 shrink-0 text-center">
    <div className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-primary-foreground/70 bg-primary-foreground/15" aria-hidden="true">
      <UserRound className="h-9 w-9" />
    </div>
    <p role="status" className="mt-1 text-[11px]">Photo access and changes paused pending verified file authorization.</p>
  </div>;
}
