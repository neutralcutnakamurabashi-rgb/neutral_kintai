import { getEmployeeAvatarClasses } from "@/lib/employee-avatar";
import { cn } from "@/lib/utils";

const avatarSizes = {
  md: "size-16 text-2xl",
  lg: "size-20 text-3xl",
} as const;

export function EmployeeAvatar({
  employeeId,
  name,
  size = "md",
  className,
}: {
  employeeId: string;
  name: string;
  size?: keyof typeof avatarSizes;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold",
        avatarSizes[size],
        getEmployeeAvatarClasses(employeeId),
        className,
      )}
      aria-hidden
    >
      {name[0]}
    </div>
  );
}
