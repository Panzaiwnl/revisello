import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { EnvConfig } from '../../config/env';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: SupabaseClient | null;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService<EnvConfig, true>) {
    const supabaseUrl = this.config.get('SUPABASE_URL', { infer: true });
    const serviceRoleKey = this.config.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });
    this.bucket = this.config.get('SUPABASE_STORAGE_BUCKET', { infer: true });

    this.client =
      supabaseUrl && serviceRoleKey
        ? createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  private getClient(): SupabaseClient {
    if (!this.client) {
      throw new InternalServerErrorException({
        code: 'STORAGE_NOT_CONFIGURED',
        message: 'Supabase Storage não está configurado no servidor.',
      });
    }
    return this.client;
  }

  getBucketName(): string {
    return this.bucket;
  }

  async createSignedUploadUrl(storagePath: string): Promise<{ signedUrl: string; token: string }> {
    const { data, error } = await this.getClient()
      .storage.from(this.bucket)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      this.logger.error(`Failed to create signed upload URL for ${storagePath}: ${error?.message}`);
      throw new InternalServerErrorException({
        code: 'STORAGE_PRESIGN_FAILED',
        message: 'Não foi possível gerar URL assinada de upload.',
      });
    }

    return { signedUrl: data.signedUrl, token: data.token };
  }

  async createSignedReadUrl(storagePath: string, expiresInSeconds = 900): Promise<string | null> {
    if (!this.client) {
      return null;
    }

    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(storagePath, expiresInSeconds);

    if (error || !data) {
      this.logger.warn(`Failed to create signed read URL for ${storagePath}: ${error?.message}`);
      return null;
    }

    return data.signedUrl;
  }

  async deleteObject(storagePath: string): Promise<void> {
    if (!this.client) {
      return;
    }

    const { error } = await this.client.storage.from(this.bucket).remove([storagePath]);
    if (error) {
      this.logger.warn(`Failed to remove storage object ${storagePath}: ${error.message}`);
    }
  }
}
