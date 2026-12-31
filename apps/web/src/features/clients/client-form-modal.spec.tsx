import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ClientFormModal } from './client-form-modal';

describe('ClientFormModal', () => {
  it('validates required name and submits structured payload', async () => {
    const onSubmit = vi.fn();
    render(
      <ClientFormModal
        open={true}
        isSaving={false}
        errorMessage={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));
    expect(
      await screen.findByText('Informe o nome do cliente (mínimo 2 caracteres).'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Nome do cliente *'), {
      target: { value: 'Café Aurora' },
    });
    fireEvent.change(screen.getByLabelText('Instagram'), {
      target: { value: '@cafeaurora' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Café Aurora',
          socialLinks: expect.objectContaining({ instagram: '@cafeaurora' }),
        }),
      );
    });
  });
});
