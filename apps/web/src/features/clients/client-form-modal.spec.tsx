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

  it('submits the brand colors chosen in the color pickers', async () => {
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

    fireEvent.change(screen.getByLabelText('Nome do cliente *'), {
      target: { value: 'Café Aurora' },
    });
    fireEvent.change(screen.getByLabelText('Cor primária'), { target: { value: '#112233' } });
    fireEvent.change(screen.getByLabelText('Cor secundária'), { target: { value: '#445566' } });

    expect(screen.getByLabelText('Código da cor primária')).toHaveValue('#112233');
    expect(screen.getByLabelText('Código da cor secundária')).toHaveValue('#445566');

    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          brandIdentity: { primaryColor: '#112233', secondaryColor: '#445566' },
        }),
      );
    });
  });

  it('syncs typed color codes with the pickers and rejects invalid codes', async () => {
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

    fireEvent.change(screen.getByLabelText('Nome do cliente *'), {
      target: { value: 'Café Aurora' },
    });
    const primaryCode = screen.getByLabelText('Código da cor primária');
    fireEvent.change(primaryCode, { target: { value: 'azul' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));

    expect(await screen.findByText('Use um código como #B94C37.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(primaryCode, { target: { value: 'abc' } });
    expect(screen.getByLabelText('Cor primária')).toHaveValue('#aabbcc');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          brandIdentity: expect.objectContaining({ primaryColor: '#aabbcc' }),
        }),
      );
    });
  });
});
