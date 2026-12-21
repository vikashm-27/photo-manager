import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { apiFetch, type AdminUser } from "../../lib/api";

interface ProtectedRouteProps {
  children: ReactNode;
  requireRole?: "super_admin";
}

export default function ProtectedRoute({
  children,
  requireRole,
}: ProtectedRouteProps) {
  const location = useLocation();
  const [status, setStatus] = useState<"checking" | "allowed" | "unauth" | "forbidden">(
    "checking"
  );

  useEffect(() => {
    let active = true;
    apiFetch<{ user: AdminUser & { role: "admin" | "staff" | "super_admin" } }>(
      "/auth/me"
    )
      .then((res) => {
        if (!active) return;
        if (requireRole && res.user.role !== requireRole) {
          setStatus("forbidden");
        } else {
          setStatus("allowed");
        }
      })
      .catch(() => {
        if (!active) return;
        setStatus("unauth");
      });

    return () => {
      active = false;
    };
  }, [requireRole]);

  if (status === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F6] text-xs text-zinc-400">
        Verifying session...
      </div>
    );
  }

  if (status === "unauth") {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (status === "forbidden") {
    return <Navigate to="/admin" replace />;
  }

  return <>{children}</>;
}
