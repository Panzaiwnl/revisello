import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ClientRecord, SaveClientPayload } from './clients-api';

const clientFormSchema = z.object({
  name: z.string().min(2, 'Informe o nome do cliente (mínimo 2 caracteres).'),
  companyName: z.string().optional(),
  email: z.union([z.literal(''), z.string().email('E-mail inválido.')]).optional(),
  phone: z.string().optional(),
  segment: z.string().optional(),
  logoUrl: z.union([z.literal(''), z.string().url('Informe uma URL válida (https://...).')]).optional(),
  instagram: z.string().optional(),
  facebook: z.string().optional(),
  linkedin: z.string().optional(),
  tiktok: z.string().optional(),
  website: z.string().optional(),
  primaryColor: z.string().optional(),
  secondaryColor: z.string().optional(),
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
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: {
      primaryColor: '#4F46E5',
      secondaryColor: '#0EA5E9',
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
      primaryColor: initialClient?.brandIdentity?.primaryColor ?? '#4F46E5',
      secondaryColor: initialClient?.brandIdentity?.secondaryColor ?? '#0EA5E9',
      fonts: initialClient?.brandIdentity?.fonts ?? '',
      guidelines: initialClient?.brandIdentity?.guidelines ?? '',
      notes: initialClient?.notes ?? '',
    });
  }, [initialClient, open, reset]);

  if (!open) return null;

  const handleFormSubmit = (values: ClientFormValues) => {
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
        ...(values.primaryColor?.trim() ? { primaryColor: values.primaryColor.trim() } : {}),
        ...(values.secondaryColor?.trim() ? { secondaryColor: values.secondaryColor.trim() } : {}),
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border bg-card p-6 shadow-lg">
        <div className="flex items-center justify-between border-b pb-4">
          <div>
            <h2 className="text-lg font-semibold">
              {initialClient ? 'Editar cliente' : 'Novo cliente'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Centralize dados de contato, redes sociais e identidade visual.
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar modal">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit(handleFormSubmit)} className="mt-4 space-y-5" noValidate>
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
                placeholder="Ex: Gastronomia, Saúde, Moda"
                {...register('segment')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="client-logo">URL da Logo (opcional)</Label>
              <Input
                id="client-logo"
                placeholder="https://..."
                {...register('logoUrl')}
              />
              {errors.logoUrl && (
                <p className="text-xs text-destructive">{errors.logoUrl.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-3 border-t pt-4">
            <h3 className="text-sm font-medium">Redes sociais</h3>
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
                <Input id="client-linkedin" placeholder="https://linkedin.com/company/..." {...register('linkedin')} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-website">Website</Label>
                <Input id="client-website" placeholder="https://..." {...register('website')} />
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t pt-4">
            <h3 className="text-sm font-medium">Identidade visual</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="client-primary-color">Cor primária</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="client-primary-color"
                    type="color"
                    className="h-9 w-12 cursor-pointer p-1"
                    {...register('primaryColor')}
                  />
                  <Input placeholder="#4F46E5" {...register('primaryColor')} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-secondary-color">Cor secundária</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="client-secondary-color"
                    type="color"
                    className="h-9 w-12 cursor-pointer p-1"
                    {...register('secondaryColor')}
                  />
                  <Input placeholder="#0EA5E9" {...register('secondaryColor')} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="client-fonts">Tipografia</Label>
                <Input id="client-fonts" placeholder="Inter, Montserrat" {...register('fonts')} />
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

          <div className="space-y-1.5 border-t pt-4">
            <Label htmlFor="client-notes">Observações internas</Label>
            <textarea
              id="client-notes"
              rows={3}
              placeholder="Preferências de aprovação, horários, observações gerais..."
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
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
