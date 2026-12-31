import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '@/App';

describe('App authentication routes', () => {
  it('redirects unauthenticated visitors to Login page and validates form fields', async () => {
    window.history.pushState({}, '', '/app/dashboard');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Entrar no Revisello' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe um e-mail válido.')).toBeInTheDocument();
  });

  it('renders Register page on /register', async () => {
    window.history.pushState({}, '', '/register');
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: 'Criar conta no Revisello' }),
    ).toBeInTheDocument();
  });

  it('renders Forgot Password page on /forgot-password', async () => {
    window.history.pushState({}, '', '/forgot-password');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Recuperar senha' })).toBeInTheDocument();
  });
});
