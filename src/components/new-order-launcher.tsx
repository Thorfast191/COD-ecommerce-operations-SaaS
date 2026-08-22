"use client";

import { useState } from "react";
import { NewOrderForm } from "./new-order-form";

export function NewOrderLauncher() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        + New order
      </button>
      {open && <NewOrderForm onClose={() => setOpen(false)} />}
    </>
  );
}
