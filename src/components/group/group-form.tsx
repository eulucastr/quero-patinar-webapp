import { useState, type FormEvent } from 'react';

import { GroupLogo } from '@/components/group/group-logo';
import { LocationPicker } from '@/components/map/location-picker';
import { Button } from '@/components/ui/button';
import { ImageField } from '@/components/ui/image-field';
import { LocationRow } from '@/components/ui/location-row';
import { TextField } from '@/components/ui/text-field';
import { focusFirstError } from '@/lib/focus-error';
import { cityAt } from '@/lib/geocoding';
import { logoImage, type GroupInput } from '@/lib/groups';
import type { PreparedImage } from '@/lib/image';
import type { Point } from '@/lib/location';
import { removeImage, uploadImage } from '@/lib/storage';

type Props = {
  userId: string;
  /** Quem criou o grupo (na edição pela moderação): o logo novo vai para a pasta dessa pessoa. */
  ownerId?: string;
  initial: GroupInput;
  submitLabel: string;
  onSubmit: (input: GroupInput) => Promise<void>;
};

type Errors = { name?: string; city?: string; point?: string; form?: string };

export function GroupForm({ userId, ownerId = userId, initial, submitLabel, onSubmit }: Props) {
  const [name, setName] = useState(initial.name);
  const [city, setCity] = useState(initial.city);
  const [description, setDescription] = useState(initial.description ?? '');
  const [point, setPoint] = useState<Point | null>(
    initial.latitude !== null && initial.longitude !== null
      ? { latitude: initial.latitude, longitude: initial.longitude }
      : null,
  );
  const [picking, setPicking] = useState(false);
  // Logo novo (recortado, ainda não enviado) e se o guardado vai sair ao salvar.
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function choosePoint(chosen: Point) {
    setPoint(chosen);
    setPicking(false);
    setErrors((current) => ({ ...current, point: undefined }));
    // A cidade vem do pino, mas continua editável.
    const found = await cityAt(chosen);
    if (found) setCity(found);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (name.trim().length < 3) found.name = 'Use pelo menos 3 letras.';
    if (city.trim().length < 2) found.city = 'Escreva a cidade.';
    if (!point) found.point = 'Marque o local do grupo no mapa.';
    setErrors(found);
    if (!point || found.name || found.city) return focusFirstError();

    setSaving(true);
    let uploaded: string | null = null;
    const oldPath = initial.logo_path;
    try {
      if (image) uploaded = await uploadImage('group-logos', ownerId, image);
      const logoPath = uploaded ?? (logoRemoved ? null : oldPath);
      await onSubmit({
        name: name.trim(),
        city: city.trim(),
        description: description.trim() || null,
        logo_path: logoPath,
        latitude: point.latitude,
        longitude: point.longitude,
      });
      // O logo antigo (inteiro e miniatura) sai só depois de salvar.
      if (oldPath && logoPath !== oldPath) await removeImage('group-logos', oldPath);
    } catch (cause) {
      if (uploaded) await removeImage('group-logos', uploaded);
      if ((cause as { code?: string }).code === '23505') {
        setErrors({ name: 'Já existe um grupo com esse nome nessa cidade.' });
      } else setErrors({ form: 'Não foi possível salvar. Tente de novo.' });
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <ImageField
        kind="logo"
        noun="logo"
        title="Logo do grupo"
        stored={logoImage(initial.logo_path)}
        picked={image}
        removed={logoRemoved}
        onPick={(picked) => {
          setImage(picked);
          setLogoRemoved(false);
        }}
        onRemove={() => {
          setImage(null);
          setLogoRemoved(true);
        }}
        disabled={saving}
        placeholder={<GroupLogo image={null} size={112} />}
      />
      <TextField
        label="Nome do grupo"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        maxLength={60}
      />
      <LocationRow
        kind="group"
        point={point}
        error={errors.point}
        disabled={saving}
        onClick={() => setPicking(true)}
      />
      <LocationPicker
        open={picking}
        initial={point}
        kind="group"
        title="Onde o grupo aparece"
        hint="Arraste o mapa até um ponto de encontro público. Todos verão este local, então não marque sua casa."
        onConfirm={choosePoint}
        onCancel={() => setPicking(false)}
      />
      <TextField
        label="Cidade"
        value={city}
        onChange={(event) => setCity(event.target.value)}
        error={errors.city}
        maxLength={60}
      />
      <TextField
        label="Descrição (opcional)"
        multiline
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={500}
      />
      {!!errors.form && (
        <p role="alert" className="text-label text-danger">
          {errors.form}
        </p>
      )}
      <Button type="submit" label={saving ? 'Salvando…' : submitLabel} variant="group" disabled={saving} />
    </form>
  );
}
