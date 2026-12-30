import { useQuery } from '@tanstack/react-query';
import { camera } from 'ionicons/icons';
import { useState, type FormEvent } from 'react';

import { LocationPicker } from '@/components/map/location-picker';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { Icon } from '@/components/ui/icon';
import { ImageField } from '@/components/ui/image-field';
import { LocationRow } from '@/components/ui/location-row';
import { TextField } from '@/components/ui/text-field';
import type { Point } from '@/lib/location';
import { focusFirstError } from '@/lib/focus-error';
import { type Profile } from '@/lib/profile';
import { spotAttributesQuery } from '@/lib/queries';
import { knownAttributeIds } from '@/lib/spot-attributes';
import { useModalities } from '@/lib/use-modalities';
import { type Spot, type SpotInput } from '@/lib/spots';
import type { PreparedImage } from '@/lib/image';
import { imageSources, removeImage, uploadImage } from '@/lib/storage';

type Errors = { name?: string; point?: string; form?: string };

type Props = {
  userId: string;
  /** Na edição (só a moderação edita lugares), o lugar como está. */
  initial?: Spot;
  /** Novo lugar já marcado num ponto (escolhido no mapa). */
  initialPoint?: Point | null;
  submitLabel: string;
  onSubmit: (input: SpotInput) => Promise<void>;
};

export function SpotForm({ userId, initial, initialPoint = null, submitLabel, onSubmit }: Props) {
  // As ativas e as arquivadas que o lugar já tinha ao abrir (desmarcar uma delas não a tira da tela).
  const modalityOptions = useModalities().choices(initial?.modalities ?? []);
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [modalities, setModalities] = useState<Profile['modalities']>(initial?.modalities ?? []);
  // Atributos (tipo de piso, bebedouro…): todos opcionais; nas listas, dá para marcar mais de uma opção.
  const { data: attributeList } = useQuery(spotAttributesQuery());
  const [attributes, setAttributes] = useState<string[]>(initial?.attributes ?? []);
  const toggleAttribute = (id: string) =>
    setAttributes((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const lists = attributeList?.filter((attribute) => attribute.kind === 'list') ?? [];
  const flags = attributeList?.filter((attribute) => attribute.kind === 'bool') ?? [];
  const [point, setPoint] = useState<Point | null>(
    initial ? { latitude: initial.latitude, longitude: initial.longitude } : initialPoint,
  );
  const [picking, setPicking] = useState(false);
  // Foto nova (recortada, ainda não enviada) e se a guardada vai sair ao salvar.
  const [photo, setPhoto] = useState<PreparedImage | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    if (name.trim().length < 3) found.name = 'Use pelo menos 3 letras.';
    if (!point) found.point = 'Marque o lugar no mapa.';
    setErrors(found);
    if (!point || Object.keys(found).length > 0) return focusFirstError();

    setSaving(true);
    let uploaded: string | null = null;
    const oldPath = initial?.photo_path ?? null;
    try {
      // Na pasta de quem criou o lugar (a moderação edita lugares dos outros): assim a pessoa consegue apagar.
      if (photo) uploaded = await uploadImage('spot-photos', initial?.created_by ?? userId, photo);
      const photoPath = uploaded ?? (photoRemoved ? null : oldPath);
      await onSubmit({
        name: name.trim(),
        description: description.trim() || null,
        latitude: point.latitude,
        longitude: point.longitude,
        modalities,
        photo_path: photoPath,
        // Os de atributos removidos saem (se a lista ainda não chegou, fica como estava).
        attributes: attributeList ? knownAttributeIds(attributeList, attributes) : attributes,
      });
      // A foto antiga (inteira e miniatura) sai só depois de salvar: se algo falhar antes, nada se perde.
      if (oldPath && photoPath !== oldPath) await removeImage('spot-photos', oldPath);
    } catch {
      if (uploaded) await removeImage('spot-photos', uploaded);
      setErrors({ form: 'Não foi possível salvar. Tente de novo.' });
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <ImageField
        kind="place"
        noun="foto"
        title="Foto do lugar"
        stored={imageSources('spot-photos', initial?.photo_path)}
        picked={photo}
        removed={photoRemoved}
        onPick={(image) => {
          setPhoto(image);
          setPhotoRemoved(false);
        }}
        onRemove={() => {
          setPhoto(null);
          setPhotoRemoved(true);
        }}
        disabled={saving}
        placeholder={
          <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-lg bg-accent">
            <span className="flex size-14 items-center justify-center rounded-full bg-spot text-on-spot">
              <Icon icon={camera} className="size-6" />
            </span>
            <span className="text-label">Adicionar foto (opcional)</span>
          </span>
        }
      />
      <TextField
        label="Nome do lugar"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={errors.name}
        maxLength={60}
      />
      <LocationRow
        kind="spot"
        point={point}
        error={errors.point}
        disabled={saving}
        onClick={() => setPicking(true)}
      />
      <LocationPicker
        open={picking}
        initial={point}
        kind="spot"
        title="Onde fica o lugar"
        hint="Arraste o mapa até o pino ficar no lugar de patinar. Todos verão este local."
        onConfirm={(chosen) => {
          setPoint(chosen);
          setPicking(false);
          setErrors((current) => ({ ...current, point: undefined }));
        }}
        onCancel={() => setPicking(false)}
      />
      <ChoiceGroup
        label="Modalidades (opcional)"
        options={modalityOptions}
        selected={modalities}
        multiple
        onChange={(value) =>
          setModalities((current) =>
            current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
          )
        }
      />
      {lists.map((attribute) => (
        <ChoiceGroup
          key={attribute.id}
          label={`${attribute.name} (opcional)`}
          options={attribute.options.map((option) => ({ value: option.id, label: option.label }))}
          selected={attributes}
          multiple
          onChange={toggleAttribute}
        />
      ))}
      {flags.length > 0 && (
        <ChoiceGroup
          label="O lugar tem (opcional)"
          options={flags.map((attribute) => ({ value: attribute.id, label: attribute.name }))}
          selected={attributes}
          multiple
          onChange={toggleAttribute}
        />
      )}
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
