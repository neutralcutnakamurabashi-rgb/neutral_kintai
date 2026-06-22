import { cn } from "@/lib/utils";

/** 控えめなトーンのアバター色（人数増加時も hash で循環） */
const employeeAvatarPalette = [
  { bg: "bg-emerald-100/90", text: "text-emerald-800" },
  { bg: "bg-sky-100/90", text: "text-sky-800" },
  { bg: "bg-amber-100/90", text: "text-amber-900" },
  { bg: "bg-rose-100/90", text: "text-rose-800" },
  { bg: "bg-violet-100/90", text: "text-violet-800" },
  { bg: "bg-teal-100/90", text: "text-teal-800" },
  { bg: "bg-orange-100/90", text: "text-orange-900" },
  { bg: "bg-fuchsia-100/90", text: "text-fuchsia-800" },
  { bg: "bg-cyan-100/90", text: "text-cyan-800" },
  { bg: "bg-lime-100/90", text: "text-lime-900" },
  { bg: "bg-indigo-100/90", text: "text-indigo-800" },
  { bg: "bg-pink-100/90", text: "text-pink-800" },
] as const;

function hashEmployeeId(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function getEmployeeAvatarClasses(employeeId: string): string {
  const index = hashEmployeeId(employeeId) % employeeAvatarPalette.length;
  const { bg, text } = employeeAvatarPalette[index];
  return cn(bg, text);
}
