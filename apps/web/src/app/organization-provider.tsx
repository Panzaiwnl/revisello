import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth, type OrganizationSummary } from './auth-provider';

const ORG_STORAGE_KEY = 'revisello-active-org-id';

interface OrganizationContextValue {
  organizations: OrganizationSummary[];
  activeOrganization: OrganizationSummary | null;
  selectOrganization: (orgId: string) => void;
}

const OrganizationContext = createContext<OrganizationContextValue | null>(null);

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const { organizations } = useAuth();
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return window.localStorage?.getItem?.(ORG_STORAGE_KEY) ?? null;
    } catch {
      return null;
    }
  });

  const activeOrganization = useMemo(() => {
    if (organizations.length === 0) return null;
    return organizations.find((org) => org.id === selectedId) ?? organizations[0] ?? null;
  }, [organizations, selectedId]);

  useEffect(() => {
    if (activeOrganization && activeOrganization.id !== selectedId) {
      setSelectedId(activeOrganization.id);
      try {
        window.localStorage?.setItem?.(ORG_STORAGE_KEY, activeOrganization.id);
      } catch {
        // Ignore storage errors
      }
    }
  }, [activeOrganization, selectedId]);

  const selectOrganization = useCallback(
    (orgId: string) => {
      setSelectedId(orgId);
      try {
        window.localStorage?.setItem?.(ORG_STORAGE_KEY, orgId);
      } catch {
        // Ignore storage errors
      }
      void queryClient.invalidateQueries({ queryKey: ['org'] });
    },
    [queryClient],
  );

  const value = useMemo(
    () => ({
      organizations,
      activeOrganization,
      selectOrganization,
    }),
    [organizations, activeOrganization, selectOrganization],
  );

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useOrganization(): OrganizationContextValue {
  const ctx = useContext(OrganizationContext);
  if (!ctx) {
    throw new Error('useOrganization deve ser usado dentro de OrganizationProvider');
  }
  return ctx;
}
