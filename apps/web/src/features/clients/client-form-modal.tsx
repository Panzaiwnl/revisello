import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ClientRecord, SaveClientPayload } from './clients-api';

const DEFAULT_PRIMARY_COLOR = '#B94C37';
const DEFAULT_SECONDARY_COLOR = '#71836A';

/** Returns the color as `#rrggbb`, or null when the text is not a hex color. */
function normalizeHexColor(value: string | undefined): string | null {
  const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value?.trim() ?? '')?.[1];
  if (!hex) return null;
  return `#${hex.length === 3 ? hex.replace(/./g, '$&$&') : hex}`;
}

const brandColorSchema = z
  .string()
  .optional()
  .refine((value) => !value?.trim() || normalizeHexColor(value) !== null, {
    message: 'Use um código como #B94C37.',
  });

const clientFormSchema = z.object({
  name: z.string().min(2, 'Informe o nome do cliente (mínimo 2 caracteres).'),
  companyName: z.string().optional(),
  email: z.union([z.literal(''), z.string().email('E-mail inválido.')]).optional(),
  phone: z.string().optional(),
  segment: z.string().optional(),
  logoUrl: z
    .union([z.literal(''), z.string().url('Informe uma URL válida (https://...).')])
    .optional(),
  instagram: z.string().optional(),
  facebook: z.string().optional(),
  linkedin: z.string().optional(),
  tiktok: z.string().optional(),
  website: z.string().optional(),
  primaryColor: brandColorSchema,
  secondaryColor: brandColorSchema,
  fonts: z.string().optional(),
  guidelines: z.string().optional(),
  notes: z.string().optional(),
});

type ClientFormValues = z.infer<typeof clientFormSchema>;

export function ClientFormModal({
  open,
  initialClient,
  isSaving,
  errorMessage,
  onClose,
  onSubmit,
}: {
  open: boolean;
  initialClient?: ClientRecord | null;
  isSaving: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: SaveClientPayload) => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      primaryColor: DEFAULT_PRIMARY_COLOR,
      secondaryColor: DEFAULT_SECONDARY_COLOR,
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: initialClient?.name ?? '',
      companyName: initialClient?.companyName ?? '',
      email: initialClient?.email ?? '',
      phone: initialClient?.phone ?? '',
      segment: initialClient?.segment ?? '',
      logoUrl: initialClient?.logoUrl ?? '',
      instagram: initialClient?.socialLinks?.instagram ?? '',
      facebook: initialClient?.socialLinks?.facebook ?? '',
      linkedin: initialClient?.socialLinks?.linkedin ?? '',
      tiktok: initialClient?.socialLinks?.tiktok ?? '',
      website: initialClient?.socialLinks?.website ?? '',
      primaryColor: initialClient?.brandIdentity?.primaryColor ?? DEFAULT_PRIMARY_COLOR,
      secondaryColor: initialClient?.brandIdentity?.secondaryColor ?? DEFAULT_SECONDARY_COLOR,
      fonts: initialClient?.brandIdentity?.fonts ?? '',
      guidelines: initialClient?.brandIdentity?.guidelines ?? '',
      notes: initialClient?.notes ?? '',
    });
  }, [initialClient, open, reset]);

  if (!open) return null;

  const handleFormSubmit = (values: ClientFormValues) => {
    const primaryColor = normalizeHexColor(values.primaryColor);
    const secondaryColor = normalizeHexColor(values.secondaryColor);
    const payload: SaveClientPayload = {
      name: values.name.trim(),
      ...(values.companyName?.trim() ? { companyName: values.companyName.trim() } : {}),
      ...(values.email?.trim() ? { email: values.email.trim() } : {}),
      ...(values.phone?.trim() ? { phone: values.phone.trim() } : {}),
      ...(values.segment?.trim() ? { segment: values.segment.trim() } : {}),
      ...(values.logoUrl?.trim() ? { logoUrl: values.logoUrl.trim() } : {}),
      socialLinks: {
        ...(values.instagram?.trim() ? { instagram: values.instagram.trim() } : {}),
        ...(values.facebook?.trim() ? { facebook: values.facebook.trim() } : {}),
        ...(values.linkedin?.trim() ? { linkedin: values.linkedin.trim() } : {}),
        ...(values.tiktok?.trim() ? { tiktok: values.tiktok.trim() } : {}),
        ...(values.website?.trim() ? { website: values.website.trim() } : {}),
      },
      brandIdentity: {
        ...(primaryColor ? { primaryColor } : {}),
        ...(secondaryColor ? { secondaryColor } : {}),
        ...(values.fonts?.trim() ? { fonts: values.fonts.trim() } : {}),
        ...(values.guidelines?.trim() ? { guidelines: values.guidelines.trim() } : {}),
      },
      ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
    };

    onSubmit(payload);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={initialClient ? 'Editar cliente' : 'Novo cliente'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/35 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-6 shadow-editorial-md">
        <div className="flex items-start justify-between border-b border-border pb-4">
          <div className="space-y-1">
            <p className="editorial-eyebrow text-primary">Portfólio</p>
            <h2 className="font-display text-xl font-semibold text-foreground">
              {initialClient ? 'Editar cliente' : 'Novo cliente'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Dados de contato, redes sociais e identidade visual da marca.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar modal">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-destructive/35 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit(handleFormSubmit)} className="mt-5 space-y-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="client-name">Nome do cliente *</Label>
              <Input id="client-name" placeholder="Ex: Café Aurora" {...register('name')} />
              {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-company">Nome da empresa</Label>
              <Input
                id="client-company"
                placeholder="Ex: Café Aurora Ltda"
                {...register('companyName')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-email">E-mail</Label>
              <Input
                id="client-email"
                type="email"
                placeholder="contato@cliente.com.br"
                {...register('email')}
              />
              {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-phone">Telefone / WhatsApp</Label>
              <Input id="client-phone" placeholder="(11) 99999-8888" {...register('phone')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-segment">Segmento de atuação</Label>
              <Input
                id="client-segment"
                placeholder="Ex: Gastronomia, Arquitetura, Moda"
                {...register('segment')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-logo">URL da Logo (opcional)</Label>
              <Input id="client-logo" placeholder="https://..." {...register('logoUrl')} />
              {errors.logoUrl && (
                <p className="text-xs text-destructive">{errors.logoUrl.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-5">
            <h3 className="editorial-eyebrow text-foreground">Redes sociais</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="client-instagram">Instagram</Label>
                <Input id="client-instagram" placeholder="@usuario" {...register('instagram')} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-tiktok">TikTok</Label>
                <Input id="client-tiktok" placeholder="@usuario" {...register('tiktok')} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-linkedin">LinkedIn</Label>
                <Input
                  id="client-linkedin"
                  placeholder="https://linkedin.com/company/..."
                  {...register('linkedin')}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-website">Website</Label>
                <Input id="client-website" placeholder="https://..." {...register('website')} />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-border pt-5">
            <h3 className="editorial-eyebrow text-foreground">Identidade visual</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="client-primary-color">Cor primária</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="client-primary-color"
                    type="color"
                    className="h-10 w-12 shrink-0 cursor-pointer p-1"
                    value={normalizeHexColor(watch('primaryColor')) ?? DEFAULT_PRIMARY_COLOR}
                    onChange={(event) =>
                      setValue('primaryColor', event.target.value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  />
                  <Input
                    aria-label="Código da cor primária"
                    placeholder={DEFAULT_PRIMARY_COLOR}
                    {...register('primaryColor')}
                  />
                </div>
                {errors.primaryColor && (
                  <p className="text-xs text-destructive">{errors.primaryColor.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-secondary-color">Cor secundária</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="client-secondary-color"
                    type="color"
                    className="h-10 w-12 shrink-0 cursor-pointer p-1"
                    value={normalizeHexColor(watch('secondaryColor')) ?? DEFAULT_SECONDARY_COLOR}
                    onChange={(event) =>
                      setValue('secondaryColor', event.target.value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  />
                  <Input
                    aria-label="Código da cor secundária"
                    placeholder={DEFAULT_SECONDARY_COLOR}
                    {...register('secondaryColor')}
                  />
                </div>
                {errors.secondaryColor && (
                  <p className="text-xs text-destructive">{errors.secondaryColor.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-fonts">Tipografia</Label>
                <Input
                  id="client-fonts"
                  placeholder="Space Grotesk, DM Sans"
                  {...register('fonts')}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="client-guidelines">Diretrizes da marca</Label>
              <Input
                id="client-guidelines"
                placeholder="Tom de voz, referências visuais..."
                {...register('guidelines')}
              />
            </div>
          </div>

          <div className="space-y-1.5 border-t border-border pt-5">
            <Label htmlFor="client-notes">Observações internas</Label>
            <textarea
              id="client-notes"
              rows={3}
              placeholder="Preferências de aprovação, horários, observações gerais..."
              className="flex w-full rounded-md border border-input bg-card px-3.5 py-2 text-sm text-foreground shadow-editorial-xs placeholder:text-muted-foreground/80 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/25"
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? 'Salvando...' : initialClient ? 'Salvar alterações' : 'Cadastrar cliente'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
