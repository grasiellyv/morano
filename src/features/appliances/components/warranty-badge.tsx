import type { WarrantyStatus } from "../warranty";

// Pares de fundo e texto com contraste AA.
const STYLE = {
  active: "bg-[#E0EADB] text-[#1E4424]",
  expiring: "bg-[#FEF0C7] text-[#7A2E0E]",
  expired: "bg-[#EFEDE9] text-[#3F3A47]",
};

export function WarrantyBadge({ status }: { status: WarrantyStatus }) {
  if (status.kind === "none") return null;
  return (
    <span className={`inline-flex shrink-0 items-center rounded-[8px] px-2 py-0.5 text-[11.5px] font-semibold ${STYLE[status.kind]}`}>
      {status.label}
    </span>
  );
}
