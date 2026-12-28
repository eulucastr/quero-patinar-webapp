import { camera } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { LocationPicker } from '@/components/map/location-picker';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { Icon } from '@/components/ui/icon';
import { ImageInput } from '@/components/ui/image-input';
import { LocationRow } from '@/components/ui/location-row';
import { TextField } from '@/components/ui/text-field';
import type { Point } from '@/lib/location';
import { focusFirstError } from '@/lib/focus-error';
import { MODALITIES, type Profile } from '@/lib/profile';
import { type Spot, type SpotInput } from '@/lib/spots';
import { imageUrl, removeImage, uploadImage } from '@/lib/storage';

type Errors = { name?: string; point?: string; modalities?: string; form?: string };

type Props = {
  userId: string;
  /** Na edição (só a moderação edita picos), o pico como está. */
  initial?: Spot;
  submitLabel: string;
  onSubmit: (input: SpotInput) => Promise<void>;
};

export function SpotForm({ userId, initial, submitLabel, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [modalities, setModalities] = useState<Profile['modalities']>(initial?.modalities ?? []);
  const [point, setPoint] = useState<Point | null>(
    initial ? { latitude: initial.latitude, longitude: initial.longitude } : null,
  );
  const [picking, setPicking] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; preview: string } | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (name.trim().length < 3) found.name = 'Use pelo menos 3 letras.';
    if (!point) found.point = 'Marque o pico no mapa.';
    if (modalities.length === 0) found.modalities = 'Marque pelo menos uma.';
    setErrors(found);
    if (!point || Object.keys(found).length > 0) return focusFirstError();

    setSaving(true);
    let uploaded: string | null = null;
    try {
      if (photo) uploaded = await uploadImage('spot-photos', userId, photo.blob);
      await onSubmit({
        name: name.trim(),
        description: description.trim() || null,
        latitude: point.latitude,
        longitude: point.longitude,
        modalities,
        photo_path: uploaded ?? initial?.photo_path ?? null,
      });
      // A foto antiga sai só depois de salvar (se não for da pasta de quem edita, o arquivo fica sem uso).
      if (uploaded && initial?.photo_path) await removeImage('spot-photos', initial.photo_path);
    } catch {
      if (uploaded) await removeImage('spot-photos', uploaded);
      setErrors({ form: 'Não foi possível salvar. Tente de novo.' });
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <ImageInput onPicked={setPhoto}>
        {(open) => (
          <button
            type="button"
            aria-label={photo || initial?.photo_path ? 'Trocar foto' : 'Adicionar foto (opcional)'}
            onClick={open}
            disabled={saving}
            className="relative flex aspect-4/3 w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg bg-accent">
            {photo || initial?.photo_path ? (
              <img
                src={photo?.preview ?? imageUrl('spot-photos', initial!.photo_path)!}
                alt=""
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <>
                <span className="flex size-14 items-center justify-center rounded-full bg-spot text-on-spot">
                  <Icon icon={camera} className="size-6" />
                </span>
                <span className="text-label">Adicionar foto (opcional)</span>
              </>
            )}
          </button>
        )}
      </ImageInput>
      <TextField
        label="Nome do pico"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        maxLength={60}
      />
      <LocationRow
        kind="spot"
        marked={!!point}
        error={errors.point}
        disabled={saving}
        onClick={() => setPicking(true)}
      />
      <LocationPicker
        open={picking}
        initial={point}
        kind="spot"
        title="Onde fica o pico"
        hint="Arraste o mapa até o pino ficar no lugar de patinar. Todos verão este local."
        onConfirm={(chosen) => {
          setPoint(chosen);
          setPicking(false);
          setErrors((current) => ({ ...current, point: undefined }));
        }}
        onCancel={() => setPicking(false)}
      />
      <ChoiceGroup
        label="Modalidades"
        options={MODALITIES}
        selected={modalities}
        multiple
        error={errors.modalities}
        onChange={(value) =>
          setModalities((current) =>
            current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
          )
        }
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
      <Button type="submit" label={saving ? 'Salvando…' : submitLabel} variant="spot" disabled={saving} />
    </form>
  );
}
