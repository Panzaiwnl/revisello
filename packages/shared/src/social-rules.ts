import { ContentType, MediaAssetKind, SocialProvider } from './enums';

export interface SocialMediaInput {
  kind: MediaAssetKind;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  durationSeconds?: number | null;
}

export interface SocialContentValidationInput {
  provider: SocialProvider;
  contentType: ContentType;
  caption: string;
  media: SocialMediaInput[];
}

export interface SocialValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const ACTIVE_SOCIAL_PROVIDERS: readonly SocialProvider[] = [
  SocialProvider.INSTAGRAM,
  SocialProvider.FACEBOOK,
  SocialProvider.LINKEDIN,
] as const;

export const UPCOMING_SOCIAL_PROVIDERS: readonly SocialProvider[] = [
  SocialProvider.TIKTOK,
  SocialProvider.PINTEREST,
  SocialProvider.THREADS,
  SocialProvider.YOUTUBE,
  SocialProvider.GOOGLE_BUSINESS_PROFILE,
  SocialProvider.X,
] as const;

const MB = 1024 * 1024;

export function validateSocialContent(
  input: SocialContentValidationInput,
): SocialValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const captionLength = input.caption.trim().length;

  switch (input.provider) {
    case SocialProvider.INSTAGRAM: {
      if (captionLength > 2200) {
        errors.push('A legenda no Instagram não pode ultrapassar 2.200 caracteres.');
      }

      if (input.contentType === ContentType.TEXT) {
        errors.push('O Instagram exige ao menos uma mídia (imagem ou vídeo); posts somente texto não são suportados.');
      }

      if (input.media.length === 0) {
        errors.push('É obrigatório anexar ao menos uma imagem ou vídeo para publicar no Instagram.');
        break;
      }

      if (input.media.some((m) => m.kind === MediaAssetKind.DOCUMENT)) {
        errors.push('O Instagram não suporta upload de documentos (PDF).');
      }

      if (input.contentType === ContentType.CAROUSEL) {
        if (input.media.length < 2 || input.media.length > 10) {
          errors.push('Carrosséis no Instagram devem conter entre 2 e 10 mídias.');
        }
      } else if (input.contentType === ContentType.REELS) {
        if (input.media.length !== 1 || input.media[0]?.kind !== MediaAssetKind.VIDEO) {
          errors.push('Reels no Instagram exigem exatamente 1 arquivo de vídeo.');
        }
        const video = input.media[0];
        if (video?.durationSeconds != null && (video.durationSeconds < 3 || video.durationSeconds > 900)) {
          errors.push('Reels no Instagram devem ter duração entre 3 segundos e 15 minutos.');
        }
      } else if (input.contentType === ContentType.STORIES) {
        if (input.media.length !== 1) {
          errors.push('Stories no Instagram aceitam apenas 1 mídia por publicação.');
        }
        if (captionLength > 0) {
          warnings.push('Stories publicados via API não exibem legenda no formato de feed.');
        }
      } else if (input.media.length > 1) {
        warnings.push('Múltiplas mídias serão publicadas como carrossel no Instagram (até 10 itens).');
        if (input.media.length > 10) {
          errors.push('O limite máximo da API do Instagram é de 10 mídias por carrossel.');
        }
      }

      for (const m of input.media) {
        if (m.kind === MediaAssetKind.IMAGE) {
          if (!['image/jpeg', 'image/png'].includes(m.mimeType)) {
            errors.push(`Formato de imagem não suportado no Instagram (${m.mimeType}). Use JPEG ou PNG.`);
          }
          if (m.sizeBytes > 8 * MB) {
            errors.push('Imagens para o Instagram devem ter no máximo 8 MB.');
          }
          if (m.width && m.height) {
            const ratio = m.width / m.height;
            if (ratio < 0.8 || ratio > 1.91) {
              warnings.push('A proporção recomendada para feed do Instagram é entre 4:5 (0.8) e 1.91:1.');
            }
          }
        }
        if (m.kind === MediaAssetKind.VIDEO) {
          if (!['video/mp4', 'video/quicktime'].includes(m.mimeType)) {
            errors.push(`Formato de vídeo não suportado no Instagram (${m.mimeType}). Use MP4 ou MOV.`);
          }
          if (m.sizeBytes > 100 * MB) {
            errors.push('Vídeos para o Instagram devem ter no máximo 100 MB.');
          }
        }
      }
      break;
    }

    case SocialProvider.FACEBOOK: {
      if (captionLength > 63206) {
        errors.push('O texto no Facebook não pode ultrapassar 63.206 caracteres.');
      }
      if (captionLength === 0 && input.media.length === 0) {
        errors.push('Informe um texto ou anexe ao menos uma mídia para publicar no Facebook.');
      }
      if (input.media.some((m) => m.kind === MediaAssetKind.DOCUMENT)) {
        errors.push('A Graph API de Páginas do Facebook não suporta publicação direta de documentos PDF.');
      }
      const videos = input.media.filter((m) => m.kind === MediaAssetKind.VIDEO);
      const images = input.media.filter((m) => m.kind === MediaAssetKind.IMAGE);
      if (videos.length > 0 && images.length > 0) {
        errors.push('No Facebook, não é permitido misturar vídeos e imagens na mesma publicação via API.');
      }
      if (videos.length > 1) {
        errors.push('A API do Facebook suporta apenas 1 vídeo por publicação.');
      }
      for (const m of images) {
        if (m.sizeBytes > 10 * MB) {
          errors.push('Imagens para o Facebook devem ter no máximo 10 MB.');
        }
      }
      for (const m of videos) {
        if (m.sizeBytes > 150 * MB) {
          errors.push('Vídeos para o Facebook devem respeitar o limite configurado de 150 MB.');
        }
      }
      break;
    }

    case SocialProvider.LINKEDIN: {
      if (captionLength > 3000) {
        errors.push('O texto no LinkedIn não pode ultrapassar 3.000 caracteres.');
      }
      if (captionLength === 0 && input.media.length === 0) {
        errors.push('Informe um texto ou anexe ao menos uma mídia para publicar no LinkedIn.');
      }
      const kinds = new Set(input.media.map((m) => m.kind));
      if (kinds.size > 1) {
        errors.push('O LinkedIn não permite misturar imagens, vídeos e documentos na mesma publicação.');
      }
      const videos = input.media.filter((m) => m.kind === MediaAssetKind.VIDEO);
      const docs = input.media.filter((m) => m.kind === MediaAssetKind.DOCUMENT);
      const images = input.media.filter((m) => m.kind === MediaAssetKind.IMAGE);

      if (videos.length > 1) {
        errors.push('O LinkedIn suporta apenas 1 vídeo por publicação.');
      }
      if (docs.length > 1) {
        errors.push('O LinkedIn suporta apenas 1 documento por publicação.');
      }
      if (images.length > 20) {
        errors.push('O LinkedIn suporta no máximo 20 imagens por publicação.');
      }
      for (const m of docs) {
        if (m.sizeBytes > 100 * MB) {
          errors.push('Documentos no LinkedIn devem ter no máximo 100 MB.');
        }
      }
      for (const m of images) {
        if (m.sizeBytes > 10 * MB) {
          errors.push('Imagens no LinkedIn devem ter no máximo 10 MB.');
        }
      }
      break;
    }

    default: {
      errors.push(`A integração com o provedor ${input.provider} ainda não está disponível.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
