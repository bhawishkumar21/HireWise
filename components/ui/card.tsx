import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** Lift on hover — for cards that are links or open something. */
  interactive?: boolean;
  as?: "div" | "article" | "section" | "figure";
};

export function Card({ className, interactive, as: Tag = "div", ...props }: CardProps) {
  return (
    <Tag
      className={cn(
        "rounded-2xl border border-line bg-surface shadow-sm",
        interactive && "transition-[box-shadow,transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-md",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-4 px-5 pt-5 sm:px-6 sm:pt-6", className)}>
      <div className="min-w-0 flex-1">
        <h2 className="text-[0.9375rem] font-semibold text-fg">{title}</h2>
        {description && <p className="mt-0.5 text-[0.8125rem] text-fg-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-5 sm:px-6", className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-4 sm:px-6", className)}
      {...props}
    />
  );
}
