import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';

describe('public legal pages', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_PRIVACY_EMAIL', 'privacidade@example.com');
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['/privacy', 'Política de Privacidade'],
    ['/data-deletion', 'Exclusão de dados'],
  ])('renders %s without signing in', async (path, title) => {
    window.history.pushState({}, '', path);
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'privacidade@example.com' })[0]).toHaveAttribute(
      'href',
      'mailto:privacidade@example.com',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('names the company and says when the contact e-mail is still missing', async () => {
    vi.stubEnv('VITE_PRIVACY_EMAIL', '');
    window.history.pushState({}, '', '/privacy');
    render(<App />);

    expect(await screen.findByRole('status')).toHaveTextContent('será informado');
    expect(screen.getByText('Pnz Enterprise')).toBeInTheDocument();
  });
});
