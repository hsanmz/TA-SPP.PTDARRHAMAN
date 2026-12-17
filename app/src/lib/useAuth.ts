import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { me, type AuthUser } from "@/lib/auth-functions";
import { getToken, onSessionChange } from "@/lib/session";

export type Role = "admin" | "parent" | "superadmin" | null;

export function useAuth() {
  const qc = useQueryClient();
  const [token, setTokenState] = useState<string | null>(() => getToken());

  useEffect(() => {
    setTokenState(getToken());
    return onSessionChange(() => {
      const next = getToken();
      setTokenState(next);
      void qc.invalidateQueries({ queryKey: ["auth-me"] });
    });
  }, [qc]);

  const { data: user = null, isPending } = useQuery<AuthUser | null>({
    queryKey: ["auth-me", token],
    queryFn: () => me(),
    enabled: Boolean(token),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: false,
  });

  const role: Role = user?.role ?? null;
  return {
    user: token ? user : null,
    role,
    loading: Boolean(token) && isPending,
    isAdmin: user?.isAdmin ?? false,
  };
}
