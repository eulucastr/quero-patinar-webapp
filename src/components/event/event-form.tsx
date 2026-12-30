import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { LocationPicker } from '@/components/map/location-picker';
import { Button } from '@/components/ui/button';
import { ChoiceGroup } from '@/components/ui/choice-group';
import { LocationRow } from '@/components/ui/location-row';
import { TextField } from '@/components/ui/text-field';
import { fromInputs, toDateInput, toTimeInput } from '@/lib/dates';
import type { EventInput } from '@/lib/events';
import { focusFirstError } from '@/lib/focus-error';
import { cityAt } from '@/lib/geocoding';
import type { Point } from '@/lib/location';
import { type Profile } from '@/lib/profile';
import { useModalities } from '@/lib/use-modalities';
import { groupsIAdminQuery } from '@/lib/queries';

type Props = {
  userId: string;
  /** Quem criou o evento, quando a moderação edita o de outra pessoa: os grupos oferecidos são os dessa pessoa. */
  ownerId?: string;
  initial: Partial<EventInput> & { city: string };
  submitLabel: string;
  onSubmit: (input: EventInput) => Promise<void>;
};

type Errors = Partial<Record<'title' | 'date' | 'start' | 'end' | 'point' | 'city' | 'modalities' | 'form', string>>;

const NO_GROUP = '';

export function EventForm({ userId, ownerId = userId, initial, submitLabel, onSubmit }: Props) {
  // As ativas e as arquivadas que o evento já tinha ao abrir.
  const modalityOptions = useModalities().choices(initial.modalities ?? []);
  const startsAt = initial.starts_at ? new Date(initial.starts_at) : null;
  const endsAt = initial.ends_at ? new Date(initial.ends_at) : null;
  const [title, setTitle] = useState(initial.title ?? '');
  const [date, setDate] = useState(startsAt ? toDateInput(startsAt) : '');
  const [start, setStart] = useState(startsAt ? toTimeInput(startsAt) : '');
  const [end, setEnd] = useState(endsAt ? toTimeInput(endsAt) : '');
  const [placeName, setPlaceName] = useState(initial.place_name ?? '');
  const [city, setCity] = useState(initial.city);
  const [description, setDescription] = useState(initial.description ?? '');
  const [modalities, setModalities] = useState<Profile['modalities']>(initial.modalities ?? []);
  const [groupId, setGroupId] = useState(initial.group_id ?? NO_GROUP);
  const [point, setPoint] = useState<Point | null>(
    initial.latitude !== undefined && initial.longitude !== undefined
      ? { latitude: initial.latitude, longitude: initial.longitude }
      : null,
  );
  const [picking, setPicking] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  // Só os grupos que a pessoa administra podem ser ligados ao evento (o banco também confere).
  const { data: myGroups = [] } = useQuery(groupsIAdminQuery(ownerId));

  // Um grupo vindo do link (?grupo=) que a pessoa não administra é ignorado. Na edição, mantém o grupo que já estava.
  const linkableGroup =
    groupId && (myGroups.some((group) => group.id === groupId) || (groupId === initial.group_id && !!initial.starts_at))
      ? groupId
      : null;

  async function choosePoint(chosen: Point) {
    setPoint(chosen);
    setPicking(false);
    setErrors((current) => ({ ...current, point: undefined }));
    const found = await cityAt(chosen);
    if (found) setCity(found);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found: Errors = {};
    const startDate = fromInputs(date, start);
    let endDate = end ? fromInputs(date, end) : null;
    // Término antes do início: o evento vira a meia-noite (ex.: 22:00 às 01:00).
    if (startDate && endDate && endDate <= startDate) endDate = new Date(endDate.getTime() + 86_400_000);

    if (title.trim().length < 3) found.title = 'Use pelo menos 3 letras.';
    if (!date) found.date = 'Escolha o dia.';
    if (!start) found.start = 'Escolha o horário.';
    else if (startDate && startDate <= new Date() && !initial.starts_at)
      found.start = 'O evento precisa ser no futuro.';
    if (end && !endDate) found.end = 'Horário inválido.';
    if (!point) found.point = 'Marque o ponto de encontro no mapa.';
    if (city.trim().length < 2) found.city = 'Escreva a cidade.';
    if (modalities.length === 0) found.modalities = 'Marque pelo menos uma.';
    setErrors(found);
    if (Object.keys(found).length > 0 || !startDate || !point) return focusFirstError();

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim() || null,
        starts_at: startDate.toISOString(),
        ends_at: endDate ? endDate.toISOString() : null,
        place_name: placeName.trim() || null,
        city: city.trim(),
        latitude: point.latitude,
        longitude: point.longitude,
        modalities,
        group_id: linkableGroup,
      });
    } catch {
      setErrors({ form: 'Não foi possível salvar. Tente de novo.' });
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label="Nome do evento"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
        maxLength={80}
        placeholder="ex.: Rolê noturno na orla"
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_1fr_1fr]">
        <div className="col-span-2 sm:col-span-1">
          <TextField
            label="Dia"
            type="date"
            value={date}
            min={initial.starts_at ? undefined : toDateInput(new Date())}
            onChange={(event) => setDate(event.target.value)}
            error={errors.date}
          />
        </div>
        <TextField
          label="Começa"
          type="time"
          value={start}
          onChange={(event) => setStart(event.target.value)}
          error={errors.start}
        />
        <TextField
          label="Termina (opcional)"
          type="time"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          error={errors.end}
        />
      </div>
      <LocationRow
        kind="event"
        point={point}
        error={errors.point}
        disabled={saving}
        onClick={() => setPicking(true)}
      />
      <LocationPicker
        open={picking}
        initial={point}
        kind="event"
        title="Onde é o encontro"
        hint="Arraste o mapa até o ponto de encontro. Todos verão este local, então escolha um lugar público."
        onConfirm={choosePoint}
        onCancel={() => setPicking(false)}
      />
      <TextField
        label="Ponto de encontro (opcional)"
        value={placeName}
        onChange={(event) => setPlaceName(event.target.value)}
        maxLength={100}
        placeholder="ex.: Em frente ao Monumento"
      />
      <TextField
        label="Cidade"
        value={city}
        onChange={(event) => setCity(event.target.value)}
        error={errors.city}
        maxLength={60}
      />
      <ChoiceGroup
        label="Modalidades"
        options={modalityOptions}
        selected={modalities}
        multiple
        error={errors.modalities}
        onChange={(value) =>
          setModalities((current) =>
            current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
          )
        }
      />
      {myGroups.length > 0 && (
        <div className="flex flex-col gap-1">
          <ChoiceGroup
            label="Evento de um grupo (opcional)"
            options={[
              { value: NO_GROUP, label: 'Nenhum' },
              ...myGroups.map((group) => ({
                value: group.id,
                label: group.name,
              })),
            ]}
            selected={[linkableGroup ?? NO_GROUP]}
            onChange={setGroupId}
          />
          <p className="text-label text-muted">
            {ownerId === userId
              ? 'Aparecem só os grupos que você administra.'
              : 'Aparecem só os grupos de quem criou o evento.'}
          </p>
        </div>
      )}
      <TextField
        label="Descrição (opcional)"
        multiline
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        maxLength={1000}
        placeholder="Nível, o que levar, percurso…"
      />
      {!!errors.form && (
        <p role="alert" className="text-label text-danger">
          {errors.form}
        </p>
      )}
      <Button type="submit" label={saving ? 'Salvando…' : submitLabel} variant="event" disabled={saving} />
    </form>
  );
}
