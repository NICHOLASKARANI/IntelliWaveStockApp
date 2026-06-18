import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Home } from "lucide-react";
import { cn } from "@/lib/utils";

interface BreadcrumbProps {
  className?: string;
}

export function Breadcrumb({ className }: BreadcrumbProps) {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  if (segments.length <= 1) return null;

  return (
    <nav className={cn("flex items-center gap-1 text-sm text-muted-foreground", className)}>
      <Link href="/dashboard" className="hover:text-foreground">
        <Home className="h-4 w-4" />
      </Link>
      {segments.slice(1).map((segment, index) => (
        <React.Fragment key={segment}>
          <ChevronRight className="h-4 w-4" />
          <Link
            href={`/${segments.slice(0, index + 2).join("/")}`}
            className="hover:text-foreground capitalize"
          >
            {segment.replace(/-/g, " ")}
          </Link>
        </React.Fragment>
      ))}
    </nav>
  );
}
